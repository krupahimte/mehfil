// Wedding data access and immutable plan versions (DECISION #38).
// Every solve / rsvp-late / approve writes a NEW seating_plans item with the next zero-padded version.
// The write is conditional (attribute_not_exists), so two writers racing for one version get 409, never a lost write.

import { ConditionalCheckFailedException, TransactionCanceledException } from '@aws-sdk/client-dynamodb';
import { GetCommand, PutCommand, QueryCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { docClient, queryAll } from './db.js';
import type { GuestChanges } from './guests.js';
import { HttpError } from './http.js';
import type { Assignment, Guest, Move, SoftBreakdown, VenueTable } from './seating.js';
import { tableNames } from './tables.js';

export type PlanStatus = 'DRAFT' | 'APPROVED';
/** CREATE: the empty APPROVED v000001 a new wedding starts with (#50), so rsvp-late can add its first households. */
export type PlanSource = 'SOLVE' | 'RSVP_LATE' | 'APPROVE' | 'CREATE';

export interface PlanItem {
  weddingId: string;
  planVersion: string;
  status: PlanStatus;
  source: PlanSource;
  assignment: Assignment;
  /** Independent validator's score of this assignment (not the solver's self-report). */
  softScore: number;
  breakdown: SoftBreakdown;
  createdBy: string;
  createdAt: string;
  /** SOLVE / RSVP_LATE: the APPROVED version current when it was made (null if none). APPROVE: the plan that was approved. */
  basedOnVersion: string | null;
  diff?: Move[];
  movement?: { moved: number; movedByFullSolve: number | null };
  /** RSVP_LATE drafts only (#40): written to `guests` when this draft is approved. */
  guestChanges?: GuestChanges;
  approvedBy?: string;
  approvedAt?: string;
}

export const VERSION_WIDTH = 6;
export const padVersion = (n: number): string => String(n).padStart(VERSION_WIDTH, '0');
export const nextVersion = (latest: PlanItem | undefined): string => padVersion(latest ? Number(latest.planVersion) + 1 : 1);

function strip<T>(item: Record<string, unknown>): T {
  const { weddingId: _w, ...rest } = item;
  return rest as T;
}

export async function loadWedding(weddingId: string): Promise<{ tables: VenueTable[]; guests: Guest[] }> {
  const names = tableNames();
  const [tables, guests] = await Promise.all([
    queryAll<Record<string, unknown>>({ TableName: names.venueTables, KeyConditionExpression: 'weddingId = :w', ExpressionAttributeValues: { ':w': weddingId }, ConsistentRead: true }),
    queryAll<Record<string, unknown>>({ TableName: names.guests, KeyConditionExpression: 'weddingId = :w', ExpressionAttributeValues: { ':w': weddingId }, ConsistentRead: true }),
  ]);
  return { tables: tables.map((t) => strip<VenueTable>(t)), guests: guests.map((g) => strip<Guest>(g)) };
}

export async function getPlan(weddingId: string, planVersion: string): Promise<PlanItem | undefined> {
  const r = await docClient().send(new GetCommand({ TableName: tableNames().seatingPlans, Key: { weddingId, planVersion }, ConsistentRead: true }));
  return r.Item as PlanItem | undefined;
}

export async function latestPlan(weddingId: string): Promise<PlanItem | undefined> {
  const r = await docClient().send(
    new QueryCommand({ TableName: tableNames().seatingPlans, KeyConditionExpression: 'weddingId = :w', ExpressionAttributeValues: { ':w': weddingId }, ScanIndexForward: false, Limit: 1, ConsistentRead: true }),
  );
  return r.Items?.[0] as PlanItem | undefined;
}

/** The current plan = the newest APPROVED version. Pages newest-first (Limit applies before the filter, so keep paging). */
export async function latestApproved(weddingId: string): Promise<PlanItem | undefined> {
  let start: Record<string, unknown> | undefined;
  do {
    const r = await docClient().send(
      new QueryCommand({
        TableName: tableNames().seatingPlans,
        KeyConditionExpression: 'weddingId = :w',
        FilterExpression: '#s = :approved',
        ExpressionAttributeNames: { '#s': 'status' },
        ExpressionAttributeValues: { ':w': weddingId, ':approved': 'APPROVED' },
        ScanIndexForward: false,
        ConsistentRead: true,
        ExclusiveStartKey: start,
      }),
    );
    if (r.Items && r.Items.length > 0) return r.Items[0] as PlanItem;
    start = r.LastEvaluatedKey;
  } while (start);
  return undefined;
}

const versionConflict = (v: string) =>
  new HttpError(409, 'VERSION_CONFLICT', `Plan version ${v} was written by another request first; reload and try again`);

/** Write a new plan version; never overwrites (#38). */
export async function putPlan(item: PlanItem): Promise<void> {
  try {
    await docClient().send(new PutCommand({ TableName: tableNames().seatingPlans, Item: item, ConditionExpression: 'attribute_not_exists(planVersion)' }));
  } catch (e) {
    if (e instanceof ConditionalCheckFailedException) throw versionConflict(item.planVersion);
    throw e;
  }
}

/** Approval (#38 + #40): the new APPROVED plan and its guest changes land together or not at all. */
export async function putApprovedPlan(item: PlanItem, guestUpserts: readonly Guest[]): Promise<void> {
  const names = tableNames();
  try {
    await docClient().send(
      new TransactWriteCommand({
        TransactItems: [
          { Put: { TableName: names.seatingPlans, Item: item, ConditionExpression: 'attribute_not_exists(planVersion)' } },
          ...guestUpserts.map((g) => ({ Put: { TableName: names.guests, Item: { weddingId: item.weddingId, ...g } } })),
        ],
      }),
    );
  } catch (e) {
    if (e instanceof TransactionCanceledException && e.CancellationReasons?.[0]?.Code === 'ConditionalCheckFailed') throw versionConflict(item.planVersion);
    throw e;
  }
}

/** Every version of a wedding, oldest first, without the big fields (for the History list and the newest draft). */
export async function listVersions(weddingId: string): Promise<Pick<PlanItem, 'planVersion' | 'status' | 'source' | 'createdAt' | 'createdBy' | 'basedOnVersion'>[]> {
  return queryAll({
    TableName: tableNames().seatingPlans,
    KeyConditionExpression: 'weddingId = :w',
    ExpressionAttributeNames: { '#s': 'status', '#src': 'source' },
    ExpressionAttributeValues: { ':w': weddingId },
    ProjectionExpression: 'planVersion, #s, #src, createdAt, createdBy, basedOnVersion',
    ConsistentRead: true,
  });
}

export interface WeddingSnapshot {
  latest: PlanItem | undefined;
  approved: PlanItem | undefined;
  tables: VenueTable[];
  guests: Guest[];
}

/**
 * Read in a fixed ORDER: newest version first, then the approved plan and the wedding data.
 * Versions are dense (every write is exactly latest + 1, conditionally), so any write that lands after the first read
 * makes our own put of nextVersion(latest) fail with 409. Every check made on this snapshot (staleness, the guest list
 * a re-solve used) is therefore still true at the moment we write. Reading `latest` later (as the first version did)
 * left a gap where two approvals of the same draft could both succeed; the race test caught it.
 */
export async function readSnapshot(weddingId: string): Promise<WeddingSnapshot> {
  const latest = await latestPlan(weddingId);
  const [approved, { tables, guests }] = await Promise.all([latestApproved(weddingId), loadWedding(weddingId)]);
  return { latest, approved, tables, guests };
}
