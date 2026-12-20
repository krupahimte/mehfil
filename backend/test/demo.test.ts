// POST /seating/demo (DECISION #65 G1): the demo wedding for anyone, read-only, and nothing else.
import { beforeAll, describe, expect, it } from 'vitest';
import { DEMO_WEDDING_ID } from '../src/handlers/demo.js';
import { HALL_TABLES, solvedDemoPlan } from '../src/lib/venue.js';
import { putPlan } from '../src/lib/plans.js';
import { loadOfficial400 } from '../../shared/seating/fixtures/generate.js';
import { validate } from '../src/lib/seating.js';
import { call, seed } from './helpers.js';

describe('POST /seating/demo', () => {
  const f = loadOfficial400();
  beforeAll(async () => {
    await seed(DEMO_WEDDING_ID, f);
    await putPlan(solvedDemoPlan(DEMO_WEDDING_ID, 'seed', new Date().toISOString(), f.tables, f.guests));
  });

  it('needs no sign-in and returns the seated demo wedding as a VIEWER', async () => {
    const r = await call('demo', undefined, {});
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ weddingId: DEMO_WEDDING_ID, weddingName: 'The Patil wedding', role: 'VIEWER', draft: null });
    expect(r.body.tables).toHaveLength(42);
    expect(Object.keys(r.body.approved.assignment)).toHaveLength(400);
  });

  it('shows the approved plan only, never a draft in progress', async () => {
    const s = await call('solve', 'owner-sub', { weddingId: DEMO_WEDDING_ID });
    expect(s.status).toBe(201);
    const r = await call('demo', undefined, {});
    expect(r.body.draft).toBeNull();
    expect(r.body.approved.planVersion).toBe('000001');
  });

  it('ignores any weddingId it is sent: it can only ever show the demo', async () => {
    const r = await call('demo', undefined, { weddingId: `${DEMO_WEDDING_ID}-OTHER` });
    expect(r.body.weddingId).toBe(DEMO_WEDDING_ID);
  });

  it('the seeded demo plan: the real solver, every confirmed guest seated, 0 rules broken by the independent validator', () => {
    const p = solvedDemoPlan('W-X', 'seed', '2026-12-20T00:00:00Z', f.tables, f.guests);
    expect(p).toMatchObject({ planVersion: '000001', status: 'APPROVED', source: 'SOLVE' });
    expect(validate({ tables: f.tables, guests: f.guests }, p.assignment).hardViolations).toEqual([]);
    expect(() => solvedDemoPlan('W-X', 'seed', 'now', HALL_TABLES.slice(0, 5), f.guests)).toThrow(/could not be seated/);
  });
});
