// POST /seating/rsvp-late (#40): a DRAFT carrying guestChanges; guests are written only on approval.
import { beforeAll, describe, expect, it } from 'vitest';
import { validate } from '../src/lib/seating.js';
import { loadLateRsvp, loadOfficial400 } from '../../shared/seating/fixtures/generate.js';
import { loadWedding } from '../src/lib/plans.js';
import { call, OWNER, plans, seed, solveAndApprove, storedGuests } from './helpers.js';

const W = 'W-RSVP';
const f = loadOfficial400();
const late = loadLateRsvp();
let approved: string;
let draft: { planVersion: string; assignment: Record<string, string> };

describe('POST /seating/rsvp-late', () => {
  beforeAll(async () => {
    await seed(W);
  });

  it('before any plan is approved → 409 NO_APPROVED_PLAN', async () => {
    const r = await call('rsvp-late', OWNER, { weddingId: W, upsert: late.guests });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('NO_APPROVED_PLAN');
  });

  it('Mehta household → 201 DRAFT with guestChanges; the guests table is NOT changed yet', async () => {
    approved = await solveAndApprove(W);
    const r = await call('rsvp-late', OWNER, { weddingId: W, upsert: late.guests });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ status: 'DRAFT', basedOnVersion: approved });
    expect(r.body.guestChanges.upsert).toHaveLength(5);
    expect(r.body.validation.hardViolations).toEqual([]);
    draft = { planVersion: r.body.planVersion, assignment: r.body.result.assignment };

    const res = r.body.result;
    console.log(`[rsvp-late] HTTP 201 draft v${draft.planVersion} on approved v${approved}; moved ${res.movement.moved} existing guests (a full solve would move ${res.movement.movedByFullSolve}); S5 ${r.body.validation.breakdown.S5}`);
    for (const m of res.diff) console.log(`   ${m.guestId} ${m.from} → ${m.to}: ${m.reason}`);
    expect(res.diff.length).toBe(res.movement.moved);
    for (const m of res.diff) expect(m.reason.length).toBeGreaterThan(0);

    // Mehtas together at one accessible, non-draught table.
    const mehtaTables = new Set(late.guests.map((g) => draft.assignment[g.guestId]));
    expect(mehtaTables.size).toBe(1);
    const t = f.tables.find((x) => x.tableId === [...mehtaTables][0])!;
    expect(t.accessible).toBe(true);
    expect(t.zone).not.toBe('DRAUGHT');

    expect(await storedGuests(W)).toHaveLength(412); // #40: nothing written to guests yet
  });

  it('Reject = do nothing: stored guests and the approved plan still agree', async () => {
    const { tables, guests } = await loadWedding(W);
    const current = (await plans(W)).filter((p) => p.status === 'APPROVED').at(-1)!;
    expect(current.planVersion).toBe(approved);
    expect(validate({ tables, guests }, current.assignment).hardViolations).toEqual([]);
  });

  it('approving the draft writes the 5 guests AND the APPROVED plan together; stored data still agrees', async () => {
    const r = await call('validate', OWNER, { weddingId: W, planVersion: draft.planVersion, assignment: draft.assignment, approve: true });
    console.log(`[approve late RSVP] HTTP ${r.status} ${JSON.stringify({ approved: r.body.approved, planVersion: r.body.planVersion, basedOnVersion: r.body.basedOnVersion, guestChangesApplied: r.body.guestChangesApplied })}`);
    expect(r.status).toBe(201);
    expect(r.body.guestChangesApplied).toBe(5);
    const { tables, guests } = await loadWedding(W);
    expect(guests).toHaveLength(417);
    const current = (await plans(W)).filter((p) => p.status === 'APPROVED').at(-1)!;
    expect(current.planVersion).toBe(r.body.planVersion);
    expect(current.movement).toEqual(expect.objectContaining({ moved: expect.any(Number) }));
    expect(validate({ tables, guests }, current.assignment).hardViolations).toEqual([]);
  });

  it('a late decline → DRAFT where nobody else moves (T13 through the API)', async () => {
    const someone = f.guests.find((g) => g.rsvp === 'CONFIRMED' && g.guestId !== f.meta.key.uncleRameshId)!;
    const r = await call('rsvp-late', OWNER, { weddingId: W, decline: [someone.guestId] });
    expect(r.status).toBe(201);
    expect(r.body.result.diff).toEqual([]);
    expect(r.body.result.assignment[someone.guestId]).toBeUndefined();
    expect(r.body.guestChanges.upsert[0]).toMatchObject({ guestId: someone.guestId, rsvp: 'DECLINED' });
  });

  it('bad input → 400 (unknown decline id, malformed guest, nothing to change)', async () => {
    expect((await call('rsvp-late', OWNER, { weddingId: W, decline: ['G9999'] })).status).toBe(400);
    expect((await call('rsvp-late', OWNER, { weddingId: W, upsert: [{ guestId: 'G9001', name: 'X' }] })).status).toBe(400);
    expect((await call('rsvp-late', OWNER, { weddingId: W })).status).toBe(400);
  });
});
