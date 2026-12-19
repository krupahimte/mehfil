// DynamoDB table names and key schemas (SEATING_SOLVER_SPEC §1.4, DECISION #10, #37).
// Names come from env so CDK can inject real names (Phase D) and tests can use a per-run prefix.

import { CreateTableCommand, ResourceInUseException, type DynamoDBClient } from '@aws-sdk/client-dynamodb';

export interface TableNames {
  venueTables: string;
  guests: string;
  seatingPlans: string;
  memberships: string;
}

export function tableNames(): TableNames {
  const prefix = process.env.TABLE_PREFIX ?? 'mehfil-';
  return {
    venueTables: process.env.TABLE_VENUE_TABLES ?? `${prefix}venue_tables`,
    guests: process.env.TABLE_GUESTS ?? `${prefix}guests`,
    seatingPlans: process.env.TABLE_SEATING_PLANS ?? `${prefix}seating_plans`,
    memberships: process.env.TABLE_MEMBERSHIPS ?? `${prefix}memberships`,
  };
}

/** [partition key, sort key] per table; every key attribute is a string. */
export const TABLE_KEYS: Readonly<Record<keyof TableNames, readonly [string, string]>> = {
  venueTables: ['weddingId', 'tableId'],
  guests: ['weddingId', 'guestId'],
  seatingPlans: ['weddingId', 'planVersion'], // zero-padded, so string order = version order (#38)
  memberships: ['userSub', 'weddingId'],
};

/** Create any missing tables (on-demand billing). LOCAL USE ONLY: in AWS, CDK owns the tables (Phase D). */
export async function createTables(client: DynamoDBClient): Promise<{ created: string[]; existing: string[] }> {
  const names = tableNames();
  const created: string[] = [];
  const existing: string[] = [];
  for (const key of Object.keys(TABLE_KEYS) as (keyof TableNames)[]) {
    const [pk, sk] = TABLE_KEYS[key];
    try {
      await client.send(
        new CreateTableCommand({
          TableName: names[key],
          BillingMode: 'PAY_PER_REQUEST',
          AttributeDefinitions: [
            { AttributeName: pk, AttributeType: 'S' },
            { AttributeName: sk, AttributeType: 'S' },
          ],
          KeySchema: [
            { AttributeName: pk, KeyType: 'HASH' },
            { AttributeName: sk, KeyType: 'RANGE' },
          ],
        }),
      );
      created.push(names[key]);
    } catch (e) {
      if (e instanceof ResourceInUseException) existing.push(names[key]);
      else throw e;
    }
  }
  return { created, existing };
}
