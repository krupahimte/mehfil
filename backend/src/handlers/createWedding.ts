// POST /seating/wedding  { name? }   (DECISION #50.1: "Start a new wedding")
// Creates an empty wedding owned by the caller: membership (OWNER) + the standard 42-table hall + an empty APPROVED
// v000001, in ONE transaction. The empty approved plan is what lets rsvp-late add the first households unchanged (#40).
//
// This is the only route that does not go through the membership check, because the caller cannot be a member of a
// wedding that does not exist yet. It is still isolated: it only ever creates a NEW wedding under a fresh random id,
// with the caller as its only member, and every condition is attribute_not_exists, so it can never touch existing data.

import { randomBytes } from 'node:crypto';
import { TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { docClient } from '../lib/db.js';
import { apiHandler } from '../lib/handler.js';
import { HttpError, callerSub, json, parseBody } from '../lib/http.js';
import { type PlanItem, padVersion } from '../lib/plans.js';
import { validate } from '../lib/seating.js';
import { tableNames } from '../lib/tables.js';
import { HALL_TABLES } from '../lib/venue.js';

export const NAME_MAX = 80;
export const DEFAULT_NAME = 'Our wedding';

function parseName(raw: unknown): string {
  if (raw === undefined || raw === null) return DEFAULT_NAME;
  if (typeof raw !== 'string') throw new HttpError(400, 'BAD_REQUEST', '"name" must be a string');
  const name = raw.trim().replace(/\s+/g, ' ');
  if (name.length === 0) return DEFAULT_NAME;
  if (name.length > NAME_MAX) throw new HttpError(400, 'BAD_REQUEST', `"name" must be at most ${NAME_MAX} characters`);
  return name;
}

export const handler = apiHandler('createWedding', async (event) => {
  const userSub = callerSub(event);
  const weddingName = parseName(parseBody(event).name);
  const weddingId = `W-${randomBytes(8).toString('hex').toUpperCase()}`;
  const now = new Date().toISOString();
  const tables = HALL_TABLES.map((t) => ({ ...t }));

  // The empty plan is scored by the same validator as every other plan, so the stored numbers are never made up.
  const check = validate({ tables, guests: [] }, {});
  const plan: PlanItem = {
    weddingId,
    planVersion: padVersion(1),
    status: 'APPROVED',
    source: 'CREATE',
    assignment: {},
    softScore: check.softScore,
    breakdown: check.breakdown,
    createdBy: userSub,
    createdAt: now,
    basedOnVersion: null,
    approvedBy: userSub,
    approvedAt: now,
  };

  const names = tableNames();
  await docClient().send(
    new TransactWriteCommand({
      TransactItems: [
        { Put: { TableName: names.memberships, Item: { userSub, weddingId, role: 'OWNER', weddingName }, ConditionExpression: 'attribute_not_exists(weddingId)' } },
        { Put: { TableName: names.seatingPlans, Item: plan, ConditionExpression: 'attribute_not_exists(planVersion)' } },
        ...tables.map((t) => ({ Put: { TableName: names.venueTables, Item: { weddingId, ...t }, ConditionExpression: 'attribute_not_exists(tableId)' } })),
      ],
    }),
  );

  return json(201, { weddingId, weddingName, role: 'OWNER', planVersion: plan.planVersion, tables: tables.length });
});
