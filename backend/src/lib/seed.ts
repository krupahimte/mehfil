// Seeding: OFFICIAL-400 into one wedding, plus memberships (used by scripts/seed.ts and the tests).
// Re-seeding a wedding first deletes its venue tables, guests and plans, so the demo can be reset to a known state.

import { BatchWriteCommand } from '@aws-sdk/lib-dynamodb';
import { docClient, queryAll } from './db.js';
import type { Guest, VenueTable } from './seating.js';
import { TABLE_KEYS, type TableNames, tableNames } from './tables.js';

type Item = Record<string, unknown>;

async function batchWrite(table: string, requests: Item[]): Promise<void> {
  for (let i = 0; i < requests.length; i += 25) {
    let pending: Item[] | undefined = requests.slice(i, i + 25);
    for (let attempt = 0; pending && pending.length > 0; attempt++) {
      if (attempt > 8) throw new Error(`BatchWrite to ${table}: items still unprocessed after ${attempt} attempts`);
      if (attempt > 0) await new Promise((r) => setTimeout(r, 50 * 2 ** attempt));
      const r = await docClient().send(new BatchWriteCommand({ RequestItems: { [table]: pending } }));
      pending = r.UnprocessedItems?.[table] as Item[] | undefined;
    }
  }
}

async function deletePartition(key: keyof TableNames, weddingId: string): Promise<number> {
  const name = tableNames()[key];
  const [pk, sk] = TABLE_KEYS[key];
  const items = await queryAll<Item>({ TableName: name, KeyConditionExpression: '#pk = :w', ExpressionAttributeNames: { '#pk': pk, '#sk': sk }, ExpressionAttributeValues: { ':w': weddingId }, ProjectionExpression: '#pk, #sk' });
  await batchWrite(name, items.map((it) => ({ DeleteRequest: { Key: { [pk]: it[pk], [sk]: it[sk] } } })));
  return items.length;
}

export interface SeedWeddingInput {
  weddingId: string;
  tables: readonly VenueTable[];
  guests: readonly Guest[];
  /** userSub → role */
  members: Readonly<Record<string, string>>;
  /** Display name stored on each membership item (#50). */
  weddingName?: string;
}

export async function seedWedding(input: SeedWeddingInput): Promise<{ deleted: number; tables: number; guests: number; members: number }> {
  const names = tableNames();
  let deleted = 0;
  for (const key of ['venueTables', 'guests', 'seatingPlans'] as const) deleted += await deletePartition(key, input.weddingId);
  const put = (x: object) => ({ PutRequest: { Item: { weddingId: input.weddingId, ...x } } });
  await batchWrite(names.venueTables, input.tables.map(put));
  await batchWrite(names.guests, input.guests.map(put));
  await batchWrite(names.memberships, Object.entries(input.members).map(([userSub, role]) => ({ PutRequest: { Item: { userSub, weddingId: input.weddingId, role, ...(input.weddingName ? { weddingName: input.weddingName } : {}) } } })));
  return { deleted, tables: input.tables.length, guests: input.guests.length, members: Object.keys(input.members).length };
}
