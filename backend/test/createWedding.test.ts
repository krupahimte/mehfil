// POST /seating/wedding (#50): "Start a new wedding" → an empty wedding the caller owns; the family then builds the
// guest list household by household through rsvp-late, approving each batch.
import { describe, expect, it } from 'vitest';
import type { Guest } from '../src/lib/seating.js';
import { validate } from '../src/lib/seating.js';
import { loadWedding } from '../src/lib/plans.js';
import { call, OUTSIDER, OWNER, plans, storedGuests } from './helpers.js';

const guest = (over: Partial<Guest> & Pick<Guest, 'guestId' | 'name' | 'householdId'>): Guest => ({
  side: 'BRIDE',
  wheelchair: false,
  mobilityLimited: false,
  incompatibleWith: [],
  rsvp: 'CONFIRMED',
  ...over,
});

// Two households in one submission, with ids made in the browser (#50.2). The Joshi uncle and the Rao uncle feud:
// the feud points at a guest added in the same submission.
const joshis: Guest[] = [
  guest({ guestId: 'G-j1a9', name: 'Kamla Joshi', householdId: 'H-j01', age: 79, role: 'GRANDPARENT', wheelchair: true }),
  guest({ guestId: 'G-j2b8', name: 'Anil Joshi', householdId: 'H-j01', age: 52, incompatibleWith: ['G-r1c7'] }),
  guest({ guestId: 'G-j3c7', name: 'Meera Joshi', householdId: 'H-j01', age: 49 }),
];
const raos: Guest[] = [
  guest({ guestId: 'G-r1c7', name: 'Prakash Rao', householdId: 'H-r01', side: 'GROOM', age: 55, incompatibleWith: ['G-j2b8'] }),
  guest({ guestId: 'G-r2d6', name: 'Lata Rao', householdId: 'H-r01', side: 'GROOM', age: 53, mobilityLimited: true }),
];

describe('POST /seating/wedding', () => {
  it('no caller → 401; bad name → 400; nothing written', async () => {
    expect((await call('wedding', undefined, { name: 'x' })).status).toBe(401);
    for (const name of [42, 'x'.repeat(81)]) {
      const r = await call('wedding', OWNER, { name });
      expect(r.status).toBe(400);
      expect(r.body.error.code).toBe('BAD_REQUEST');
    }
  });

  it('creates an empty wedding: caller is OWNER, the 42-table hall, an empty APPROVED v000001', async () => {
    const r = await call('wedding', OWNER, { name: '  Asha   &  Rohan ' });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ weddingName: 'Asha & Rohan', role: 'OWNER', planVersion: '000001', tables: 42 });
    expect(r.body.weddingId).toMatch(/^W-[0-9A-F]{16}$/);

    const s = await call('state', OWNER, { weddingId: r.body.weddingId });
    expect(s.status).toBe(200);
    expect(s.body).toMatchObject({ weddingName: 'Asha & Rohan', role: 'OWNER', guests: [], draft: null });
    expect(s.body.tables).toHaveLength(42);
    expect(s.body.approved).toMatchObject({ planVersion: '000001', status: 'APPROVED', source: 'CREATE', assignment: {}, basedOnVersion: null });
    expect(s.body.approved.approvedBy).toBe(OWNER);
  });

  it('no name → "Our wedding"; every call makes a NEW wedding; an outsider cannot read it', async () => {
    const a = await call('wedding', OWNER, {});
    const b = await call('wedding', OWNER, { name: '   ' });
    expect([a.body.weddingName, b.body.weddingName]).toEqual(['Our wedding', 'Our wedding']);
    expect(a.body.weddingId).not.toBe(b.body.weddingId);
    expect((await call('state', OUTSIDER, { weddingId: a.body.weddingId })).status).toBe(403);
  });

  it('two households in one submission → draft; approve → guests stored, seated, every rule met', async () => {
    const W = (await call('wedding', OWNER, { name: 'Household test' })).body.weddingId as string;

    const d = await call('rsvp-late', OWNER, { weddingId: W, upsert: [...joshis, ...raos] });
    expect(d.status).toBe(201);
    expect(d.body).toMatchObject({ status: 'DRAFT', basedOnVersion: '000001' });
    expect(d.body.validation.hardViolations).toEqual([]);
    expect(await storedGuests(W)).toHaveLength(0); // nothing stored before approval (#40)
    const asg = d.body.result.assignment as Record<string, string>;
    console.log(`[new wedding] ${W}: draft v${d.body.planVersion} seats ${Object.keys(asg).length} guests: ${JSON.stringify(asg)}`);

    // Households together, the feuding uncles apart.
    expect(new Set(joshis.map((g) => asg[g.guestId])).size).toBe(1);
    expect(new Set(raos.map((g) => asg[g.guestId])).size).toBe(1);
    expect(asg['G-j2b8']).not.toBe(asg['G-r1c7']);

    const a = await call('validate', OWNER, { weddingId: W, planVersion: d.body.planVersion, assignment: asg, approve: true });
    expect(a.status).toBe(201);
    expect(a.body.guestChangesApplied).toBe(5);

    const { tables, guests } = await loadWedding(W);
    expect(guests).toHaveLength(5);
    expect(validate({ tables, guests }, asg).hardViolations).toEqual([]);
    expect((await plans(W)).map((p) => `${p.planVersion}:${p.status}:${p.source}`)).toEqual(['000001:APPROVED:CREATE', '000002:DRAFT:RSVP_LATE', '000003:APPROVED:APPROVE']);
  });

  it('hall size (#57): a 100-table hall of 16 (past the 100-item transaction limit) is created whole', async () => {
    const r = await call('wedding', OWNER, { name: 'Grand hall', tableCount: 100, seatsPerTable: 16 });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ tables: 100, seatsPerTable: 16 });
    const s = await call('state', OWNER, { weddingId: r.body.weddingId });
    expect(s.status).toBe(200);
    expect(s.body.tables).toHaveLength(100);
    expect(s.body.tables.every((t: { seatUnits: number }) => t.seatUnits === 16)).toBe(true);
    expect(s.body.tables.find((t: { label: string }) => t.label === 'Table 1')).toMatchObject({ zone: 'WARM', accessible: true });
    expect(s.body.approved).toMatchObject({ planVersion: '000001', status: 'APPROVED' });
  });

  it('hall size (#57): households are seated in a generated hall (Small, 30/10), every rule met', async () => {
    const W = (await call('wedding', OWNER, { tableCount: 30, seatsPerTable: 10 })).body.weddingId as string;
    expect((await call('state', OWNER, { weddingId: W })).body.tables).toHaveLength(30);
    const d = await call('rsvp-late', OWNER, { weddingId: W, upsert: [...joshis, ...raos] });
    expect(d.status).toBe(201);
    expect(d.body.validation.hardViolations).toEqual([]);
    const a = await call('validate', OWNER, { weddingId: W, planVersion: d.body.planVersion, assignment: d.body.result.assignment, approve: true });
    expect(a.status).toBe(201);
  });

  it('hall size (#57): only one of the two, or out of range, or not a whole number → 400', async () => {
    const bad = [
      { tableCount: 42 },
      { seatsPerTable: 10 },
      { tableCount: 9, seatsPerTable: 10 },
      { tableCount: 101, seatsPerTable: 10 },
      { tableCount: 42, seatsPerTable: 5 },
      { tableCount: 42, seatsPerTable: 17 },
      { tableCount: 42.5, seatsPerTable: 10 },
      { tableCount: '42', seatsPerTable: 10 },
    ];
    for (const body of bad) {
      const r = await call('wedding', OWNER, body);
      expect(r.status, JSON.stringify(body)).toBe(400);
      expect(r.body.error.code).toBe('BAD_REQUEST');
    }
  });

  it('the next household is added to the approved plan without moving anyone already seated', async () => {
    const W = (await call('wedding', OWNER, {})).body.weddingId as string;
    const d1 = await call('rsvp-late', OWNER, { weddingId: W, upsert: joshis });
    const a1 = await call('validate', OWNER, { weddingId: W, planVersion: d1.body.planVersion, assignment: d1.body.result.assignment, approve: true });
    expect(a1.status).toBe(201);

    const d2 = await call('rsvp-late', OWNER, { weddingId: W, upsert: raos.map((g) => ({ ...g, incompatibleWith: [] })) });
    expect(d2.status).toBe(201);
    expect(d2.body.result.movement.moved).toBe(0);
    for (const g of joshis) expect(d2.body.result.assignment[g.guestId]).toBe(d1.body.result.assignment[g.guestId]);
  });
});
