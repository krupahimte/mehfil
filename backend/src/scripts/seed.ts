// npm run seed [-- --wedding W-DEMO --owner local-demo-user --outsider local-outsider]
// Loads OFFICIAL-400 as "The Patil wedding" (#50: the default demo state, HANDOVER sections 6 and 12) (the committed fixture, DECISION #23) into the demo wedding, resetting it first.
// The outsider is a member of a different, empty wedding only: it exists for the cross-wedding 403 test (#21.10).
// LOCAL ONLY for now: defaults to DynamoDB Local. Seeding real AWS (with real Cognito subs) is a Phase D step.
import { parseArgs } from 'node:util';

process.env.DYNAMODB_ENDPOINT ??= 'http://localhost:8000';

const { values } = parseArgs({
  options: {
    wedding: { type: 'string', default: 'W-DEMO' },
    name: { type: 'string', default: 'The Patil wedding' },
    owner: { type: 'string', default: 'local-demo-user' },
    outsider: { type: 'string', default: 'local-outsider' },
    'outsider-wedding': { type: 'string', default: 'W-OUTSIDER' },
  },
});

const { loadOfficial400 } = await import('../../../shared/seating/fixtures/generate.js');
const { seedWedding } = await import('../lib/seed.js');

const f = loadOfficial400();
console.log(`DynamoDB endpoint: ${process.env.DYNAMODB_ENDPOINT}`);
const demo = await seedWedding({ weddingId: values.wedding, tables: f.tables, guests: f.guests, members: { [values.owner]: 'OWNER' }, weddingName: values.name });
console.log(`${values.wedding} (${values.name}): deleted ${demo.deleted} old items; wrote ${demo.tables} tables, ${demo.guests} guests (${f.guests.filter((g) => g.rsvp === 'CONFIRMED').length} confirmed); member ${values.owner} (OWNER)`);
const other = await seedWedding({ weddingId: values['outsider-wedding'], tables: [], guests: [], members: { [values.outsider]: 'OWNER' } });
console.log(`${values['outsider-wedding']}: deleted ${other.deleted} old items; member ${values.outsider} (OWNER), no data. ${values.outsider} is NOT a member of ${values.wedding}.`);
