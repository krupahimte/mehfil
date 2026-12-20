// POST /seating/wedding  { name?, tableCount?, seatsPerTable? }   (DECISION #50.1: "Start a new wedding"; #57 hall size)
// Creates an empty wedding owned by the caller: its hall (Medium = the demo's 42 tables when no size is given), then
// membership (OWNER) + an empty APPROVED v000001 in ONE transaction. The empty approved plan is what lets rsvp-late add
// the first households unchanged (#40).
//
// Why two writes (#57 5A): a transaction holds at most 100 items, and a 100-table hall + membership + plan is 102. The
// tables go first, in batches, under a fresh random id; the wedding exists for anyone only once its membership does.
// If the transaction then fails, the table rows are left under an id nothing points to (unreadable, not cleaned up).
//
// This is the only route that does not go through the membership check, because the caller cannot be a member of a
// wedding that does not exist yet. It is still isolated: it only ever creates a NEW wedding under a fresh random id,
// with the caller as its only member, and every condition is attribute_not_exists, so it can never touch existing data.

import { randomBytes } from 'node:crypto';
import { TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { batchWrite, docClient } from '../lib/db.js';
import { apiHandler } from '../lib/handler.js';
import { HttpError, callerSub, json, parseBody } from '../lib/http.js';
import { tableNames } from '../lib/tables.js';
import { DEFAULT_HALL, emptyHallPlan, HALL_LIMITS, type HallSize, hallTables } from '../lib/venue.js';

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

/** Both or neither; whole numbers inside HALL_LIMITS. Neither = Medium (the demo hall). */
export function parseHall(body: Record<string, unknown>): HallSize {
  const { tableCount, seatsPerTable } = body;
  if (tableCount === undefined && seatsPerTable === undefined) return { ...DEFAULT_HALL };
  if (tableCount === undefined || seatsPerTable === undefined) throw new HttpError(400, 'BAD_REQUEST', 'Give both "tableCount" and "seatsPerTable", or neither');
  for (const [key, value] of [['tableCount', tableCount], ['seatsPerTable', seatsPerTable]] as const) {
    const { min, max } = HALL_LIMITS[key];
    if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) throw new HttpError(400, 'BAD_REQUEST', `"${key}" must be a whole number from ${min} to ${max}`);
  }
  return { tableCount: tableCount as number, seatsPerTable: seatsPerTable as number };
}

export const handler = apiHandler('createWedding', async (event) => {
  const userSub = callerSub(event);
  const body = parseBody(event);
  const weddingName = parseName(body.name);
  const hall = parseHall(body);
  const weddingId = `W-${randomBytes(8).toString('hex').toUpperCase()}`;
  const now = new Date().toISOString();
  const tables = hallTables(hall);

  const plan = emptyHallPlan(weddingId, userSub, now, tables);

  const names = tableNames();
  await batchWrite(names.venueTables, tables.map((t) => ({ PutRequest: { Item: { weddingId, ...t } } })));
  await docClient().send(
    new TransactWriteCommand({
      TransactItems: [
        { Put: { TableName: names.memberships, Item: { userSub, weddingId, role: 'OWNER', weddingName }, ConditionExpression: 'attribute_not_exists(weddingId)' } },
        { Put: { TableName: names.seatingPlans, Item: plan, ConditionExpression: 'attribute_not_exists(planVersion)' } },
      ],
    }),
  );

  return json(201, { weddingId, weddingName, role: 'OWNER', planVersion: plan.planVersion, tables: tables.length, seatsPerTable: hall.seatsPerTable });
});
