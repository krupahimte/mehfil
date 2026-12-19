import { invoke, type RouteName } from '../src/harness.js';
import { queryAll } from '../src/lib/db.js';
import type { PlanItem } from '../src/lib/plans.js';
import { seedWedding } from '../src/lib/seed.js';
import type { Guest } from '../src/lib/seating.js';
import { tableNames } from '../src/lib/tables.js';
import { type Fixture, loadOfficial400 } from '../../shared/seating/fixtures/generate.js';

export const OWNER = 'owner-sub';
export const OUTSIDER = 'outsider-sub';

/** Seed a wedding with a fixture; OWNER is its member. OUTSIDER is a member only of `${weddingId}-OTHER`. */
export async function seed(weddingId: string, fixture: Fixture = loadOfficial400()): Promise<Fixture> {
  await seedWedding({ weddingId, tables: fixture.tables, guests: fixture.guests, members: { [OWNER]: 'OWNER' } });
  await seedWedding({ weddingId: `${weddingId}-OTHER`, tables: [], guests: [], members: { [OUTSIDER]: 'OWNER' } });
  return fixture;
}

export interface Call {
  status: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any;
}

export async function call(route: RouteName, sub: string | undefined, body: unknown): Promise<Call> {
  const r = await invoke(route, sub, body);
  return { status: r.statusCode ?? 0, body: r.body ? JSON.parse(r.body) : null };
}

export async function plans(weddingId: string): Promise<PlanItem[]> {
  return queryAll<PlanItem>({ TableName: tableNames().seatingPlans, KeyConditionExpression: 'weddingId = :w', ExpressionAttributeValues: { ':w': weddingId }, ConsistentRead: true });
}

export async function storedGuests(weddingId: string): Promise<Guest[]> {
  return queryAll<Guest>({ TableName: tableNames().guests, KeyConditionExpression: 'weddingId = :w', ExpressionAttributeValues: { ':w': weddingId }, ConsistentRead: true });
}

/** Solve, then approve that draft as-is. Returns the APPROVED version. */
export async function solveAndApprove(weddingId: string): Promise<string> {
  const s = await call('solve', OWNER, { weddingId });
  if (s.status !== 201) throw new Error(`solve failed: ${s.status} ${JSON.stringify(s.body)}`);
  const a = await call('validate', OWNER, { weddingId, planVersion: s.body.planVersion, assignment: s.body.result.assignment, approve: true });
  if (a.status !== 201) throw new Error(`approve failed: ${a.status} ${JSON.stringify(a.body)}`);
  return a.body.planVersion as string;
}
