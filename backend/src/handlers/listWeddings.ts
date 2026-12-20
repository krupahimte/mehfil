// POST /seating/weddings  {}   (DECISION #63, gap "find it again"): the weddings the caller is a member of, so a
// family can get back to theirs without keeping the /w/W-… link. One Query on the memberships table's own key
// (userSub), so it can only ever return the caller's own memberships. POST like every other route (one shape, #46).

import { queryAll } from '../lib/db.js';
import { apiHandler } from '../lib/handler.js';
import { callerSub, json } from '../lib/http.js';
import { tableNames } from '../lib/tables.js';

export interface WeddingSummary {
  weddingId: string;
  weddingName: string | null;
  role: string;
}

export const handler = apiHandler('listWeddings', async (event) => {
  const userSub = callerSub(event);
  const items = await queryAll<Record<string, unknown>>({
    TableName: tableNames().memberships,
    KeyConditionExpression: 'userSub = :u',
    ExpressionAttributeValues: { ':u': userSub },
    ConsistentRead: true,
  });
  const weddings: WeddingSummary[] = items
    .map((i) => ({ weddingId: String(i.weddingId), weddingName: typeof i.weddingName === 'string' ? i.weddingName : null, role: String(i.role ?? 'MEMBER') }))
    .sort((a, b) => (a.weddingName ?? '').localeCompare(b.weddingName ?? '') || a.weddingId.localeCompare(b.weddingId));
  return json(200, { weddings });
});
