// Family isolation (DECISION #11, #21.10): every handler checks memberships before any read or write.
import { beforeAll, describe, expect, it } from 'vitest';
import { call, OUTSIDER, OWNER, plans, seed, storedGuests } from './helpers.js';

const W = 'W-MEMBER';
const routes = ['solve', 'validate', 'rsvp-late'] as const;
const bodies = {
  solve: { weddingId: W },
  validate: { weddingId: W, assignment: { G0001: 'T01' } },
  'rsvp-late': { weddingId: W, decline: ['G0001'] },
};

beforeAll(async () => {
  await seed(W);
});

describe('membership check on every handler', () => {
  it.each(routes)('%s: no caller identity → 401', async (route) => {
    const r = await call(route, undefined, bodies[route]);
    expect(r.status).toBe(401);
    expect(r.body.error.code).toBe('UNAUTHENTICATED');
  });

  it.each(routes)('%s: missing weddingId → 400', async (route) => {
    const r = await call(route, OWNER, {});
    expect(r.status).toBe(400);
  });

  it.each(routes)('%s: a signed-in user from ANOTHER wedding → 403, nothing written', async (route) => {
    const r = await call(route, OUTSIDER, bodies[route]);
    console.log(`[403] ${route} as ${OUTSIDER} on ${W} → HTTP ${r.status} ${JSON.stringify(r.body)}`);
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe('FORBIDDEN');
    expect(await plans(W)).toHaveLength(0);
    expect(await storedGuests(W)).toHaveLength(412);
  });

  it('a wedding that does not exist gets the same 403 (no existence leak)', async () => {
    const r = await call('solve', OWNER, { weddingId: 'W-DOES-NOT-EXIST' });
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe('FORBIDDEN');
  });

  it('the member of the wedding is allowed (the 403s are not a blanket refusal)', async () => {
    const r = await call('solve', OWNER, bodies.solve);
    expect(r.status).toBe(201);
    expect(await plans(W)).toHaveLength(1);
  });
});
