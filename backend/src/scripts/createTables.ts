// npm run db:init: create the four tables in DynamoDB Local (LOCAL ONLY; in AWS, CDK owns the tables).
// Clients read env lazily, so setting the default endpoint here (before any call) is enough.
import { rawClient } from '../lib/db.js';
import { createTables } from '../lib/tables.js';

process.env.DYNAMODB_ENDPOINT ??= 'http://localhost:8000';

console.log(`DynamoDB endpoint: ${process.env.DYNAMODB_ENDPOINT}`);
const r = await createTables(rawClient());
console.log(`created: ${r.created.join(', ') || '(none)'}`);
console.log(`already existed: ${r.existing.join(', ') || '(none)'}`);
