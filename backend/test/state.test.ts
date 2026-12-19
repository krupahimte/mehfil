// POST /seating/state (#45): one read that loads the Seating screen, behind the same membership check.
import { beforeAll, describe, expect, it } from 'vitest';
import { loadLateRsvp } from '../../shared/seating/fixtures/generate.js';
import { call, OUTSIDER, OWNER, plans, seed, solveAndApprove } from './helpers.js';

const W = 'W-STATE';
const late = loadLateRsvp();

describe('POST /seating/state', () => {
  beforeAll(async () => {
    await seed(W);
  });

  it('no caller → 401; an outsider → 403, with no wedding data in the body', async () => {
    expect((await call('state', undefined, { weddingId: W })).status).toBe(401);
    const r = await call('state', OUTSIDER, { weddingId: W });
    expect(r.status).toBe(403);
    expect(r.body).toEqual({ error: { code: 'FORBIDDEN', message: 'You are not a member of this wedding' } });
  });

  it('freshly seeded → tables and every guest (pending and declined too), no plans', async () => {
    const r = await call('state', OWNER, { weddingId: W });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ weddingId: W, role: 'OWNER', approved: null, draft: null, versions: [] });
    expect(r.body.tables).toHaveLength(42);
    expect(r.body.tables.map((t: { tableId: string }) => t.tableId)).toEqual([...r.body.tables.map((t: { tableId: string }) => t.tableId)].sort());
    expect(r.body.guests).toHaveLength(412);
    const byRsvp = (s: string) => r.body.guests.filter((g: { rsvp: string }) => g.rsvp === s).length;
    expect([byRsvp('CONFIRMED'), byRsvp('PENDING'), byRsvp('DECLINED')]).toEqual([400, 8, 4]);
    expect(r.body.tables[0]).not.toHaveProperty('weddingId');
  });

  it('after a solve → that DRAFT is returned in full; after approval → approved set, draft gone', async () => {
    const s = await call('solve', OWNER, { weddingId: W });
    const r1 = await call('state', OWNER, { weddingId: W });
    expect(r1.body.approved).toBeNull();
    expect(r1.body.draft).toMatchObject({ planVersion: s.body.planVersion, status: 'DRAFT', source: 'SOLVE' });
    expect(Object.keys(r1.body.draft.assignment)).toHaveLength(400);

    const a = await call('validate', OWNER, { weddingId: W, planVersion: s.body.planVersion, assignment: s.body.result.assignment, approve: true });
    const r2 = await call('state', OWNER, { weddingId: W });
    expect(r2.body.approved).toMatchObject({ planVersion: a.body.planVersion, status: 'APPROVED' });
    expect(r2.body.draft).toBeNull();
    // The version list is light: no assignments in it.
    expect(r2.body.versions).toEqual([
      expect.objectContaining({ planVersion: s.body.planVersion, status: 'DRAFT', source: 'SOLVE' }),
      expect.objectContaining({ planVersion: a.body.planVersion, status: 'APPROVED', source: 'APPROVE' }),
    ]);
    for (const v of r2.body.versions) expect(v).not.toHaveProperty('assignment');
  });

  it('a late-RSVP draft shows its pending guestChanges; the stored guest list does not include them until approval', async () => {
    const r0 = await call('rsvp-late', OWNER, { weddingId: W, upsert: late.guests });
    expect(r0.status).toBe(201);
    const r = await call('state', OWNER, { weddingId: W });
    expect(r.body.draft).toMatchObject({ planVersion: r0.body.planVersion, source: 'RSVP_LATE' });
    expect(r.body.draft.guestChanges.upsert).toHaveLength(5);
    expect(r.body.draft.diff.length).toBe(r.body.draft.movement.moved);
    expect(r.body.guests).toHaveLength(412);
  });

  it('a draft older than the approved plan is not offered (it stays in versions)', async () => {
    const before = await call('state', OWNER, { weddingId: W });
    const old = before.body.draft.planVersion as string; // the late-RSVP draft from the previous test
    await solveAndApprove(W); // a newer solve + approval supersedes it
    const r = await call('state', OWNER, { weddingId: W });
    expect(r.body.draft).toBeNull();
    expect(r.body.versions.map((v: { planVersion: string }) => v.planVersion)).toContain(old);
    expect((await plans(W)).length).toBe(r.body.versions.length);
  });
});
