import { beforeAll, describe, expect, it } from 'vitest';
import { seedWedding } from '../src/lib/seed.js';
import { validate } from '../src/lib/seating.js';
import { loadOfficial400, withWheelchairOverflow } from '../../shared/seating/fixtures/generate.js';
import { call, OWNER, plans, seed } from './helpers.js';

const W = 'W-SOLVE';

describe('POST /seating/solve', () => {
  beforeAll(async () => {
    await seed(W);
  });

  it('OFFICIAL-400 → 201, DRAFT v000001, stored plan re-checked clean by the independent validator', async () => {
    const r = await call('solve', OWNER, { weddingId: W });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ planVersion: '000001', status: 'DRAFT', basedOnVersion: null });
    expect(r.body.result.status).toBe('OK');
    expect(r.body.validation.hardViolations).toEqual([]);

    const [stored] = await plans(W);
    expect(stored).toMatchObject({ planVersion: '000001', status: 'DRAFT', source: 'SOLVE', createdBy: OWNER, basedOnVersion: null });
    const f = loadOfficial400();
    const recheck = validate({ tables: f.tables, guests: f.guests }, stored!.assignment);
    expect(recheck.hardViolations).toEqual([]);
    expect(Object.keys(stored!.assignment)).toHaveLength(400);
    expect(stored!.softScore).toBe(recheck.softScore);
    console.log(`[solve] HTTP 201 v${stored!.planVersion}; ${Object.keys(stored!.assignment).length} seated; softScore ${stored!.softScore}; breakdown ${JSON.stringify(stored!.breakdown)}; solver ${r.body.result.stats.ms} ms, ${r.body.result.stats.evaluations} evaluations`);
  });

  it('a second solve writes v000002 (immutable versions) with an identical assignment (deterministic)', async () => {
    const r = await call('solve', OWNER, { weddingId: W });
    expect(r.status).toBe(201);
    expect(r.body.planVersion).toBe('000002');
    const all = await plans(W);
    expect(all.map((p) => p.planVersion)).toEqual(['000001', '000002']);
    expect(JSON.stringify(all[1]!.assignment)).toBe(JSON.stringify(all[0]!.assignment));
  });

  it('infeasible wedding (25 wheelchair users, 20 slots) → 422 with P2 and both numbers; nothing stored', async () => {
    await seed('W-SOLVE-INF', withWheelchairOverflow(loadOfficial400()));
    const r = await call('solve', OWNER, { weddingId: 'W-SOLVE-INF' });
    console.log(`[solve infeasible] HTTP ${r.status} ${JSON.stringify(r.body.error)}`);
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe('INFEASIBLE');
    const p2 = r.body.error.details.find((d: { check: string }) => d.check === 'P2');
    expect(p2).toMatchObject({ needed: 25, available: 20 });
    expect(await plans('W-SOLVE-INF')).toHaveLength(0);
  });

  it('a wedding with no venue tables → 409 NOT_SEEDED', async () => {
    await seedWedding({ weddingId: 'W-SOLVE-EMPTY', tables: [], guests: [], members: { [OWNER]: 'OWNER' } });
    const r = await call('solve', OWNER, { weddingId: 'W-SOLVE-EMPTY' });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('NOT_SEEDED');
  });
});
