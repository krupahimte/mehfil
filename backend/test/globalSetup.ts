// Runs once before all test files: DynamoDB Local must be reachable, or the run FAILS (never skips, DECISION #39).
import { DeleteTableCommand, ListTablesCommand } from '@aws-sdk/client-dynamodb';
import { rawClient } from '../src/lib/db.js';
import { createTables, tableNames } from '../src/lib/tables.js';

export async function setup(): Promise<void> {
  const endpoint = process.env.DYNAMODB_ENDPOINT;
  try {
    await rawClient().send(new ListTablesCommand({}));
  } catch (e) {
    throw new Error(
      `DynamoDB Local is not reachable at ${endpoint}. Start Docker, then run "npm run db:up". ` +
        `Underlying error: ${e instanceof Error ? e.message : String(e)}`,
    );
  }
  const r = await createTables(rawClient());
  console.log(`[globalSetup] ${endpoint}: created ${r.created.length} tables with prefix "${process.env.TABLE_PREFIX}"`);
}

export async function teardown(): Promise<void> {
  for (const name of Object.values(tableNames())) {
    await rawClient().send(new DeleteTableCommand({ TableName: name })).catch(() => undefined);
  }
}
