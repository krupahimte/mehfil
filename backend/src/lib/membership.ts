// Family-level isolation (DECISION #11): the caller must be a member of the wedding before any read or write.

import { GetCommand } from '@aws-sdk/lib-dynamodb';
import { docClient } from './db.js';
import { HttpError } from './http.js';
import { tableNames } from './tables.js';

/** Returns the caller's role. Throws 403 when (sub, weddingId) has no membership: the same answer for "not yours" and "doesn't exist". */
export async function requireMembership(userSub: string, weddingId: string): Promise<string> {
  const r = await docClient().send(
    new GetCommand({ TableName: tableNames().memberships, Key: { userSub, weddingId }, ConsistentRead: true }),
  );
  if (!r.Item) {
    console.warn(JSON.stringify({ level: 'warn', event: 'membership_denied', userSub, weddingId }));
    throw new HttpError(403, 'FORBIDDEN', 'You are not a member of this wedding');
  }
  return String(r.Item.role ?? 'MEMBER');
}
