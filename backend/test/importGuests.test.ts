// POST /seating/import (DECISION #64): a whole pasted guest list in one call, then a normal solve.
import { describe, expect, it } from 'vitest';
import type { Guest } from '../src/lib/seating.js';
import { call, OUTSIDER, OWNER, seed, solveAndApprove, storedGuests } from './helpers.js';

const guest = (i: number, extra: Partial<Guest> = {}): Guest => ({
  guestId: `IMP${String(i).padStart(4, '0')}`,
  name: `Imported Guest ${i}`,
  householdId: `IMPH${Math.floor(i / 4)}`,
  side: i % 2 ? 'GROOM' : 'BRIDE',
  wheelchair: false,
  mobilityLimited: false,
  incompatibleWith: [],
  rsvp: 'CONFIRMED',
  ...extra,
});

/** A new, empty wedding owned by OWNER (42 tables of 10). */
async function newWedding(): Promise<string> {
  const r = await call('wedding', OWNER, { name: 'Import test' });
  expect(r.status).toBe(201);
  return r.body.weddingId as string;
}

describe('POST /seating/import', () => {
  it('no caller → 401; an outsider → 403, nothing stored', async () => {
    const w = await newWedding();
    expect((await call('import', undefined, { weddingId: w, guests: [guest(1)] })).status).toBe(401);
    expect((await call('import', OUTSIDER, { weddingId: w, guests: [guest(1)] })).status).toBe(403);
    expect(await storedGuests(w)).toEqual([]);
  });

  it('120 guests in one call (more than rsvp-late allows): all stored, then solve seats every confirmed one and approval passes', async () => {
    const w = await newWedding();
    const list = Array.from({ length: 120 }, (_, i) => guest(i, i === 119 ? { rsvp: 'PENDING' } : i === 3 ? { incompatibleWith: ['IMP0004'] } : {}));
    const r = await call('import', OWNER, { weddingId: w, guests: list });
    expect(r.status).toBe(201);
    expect(r.body).toEqual({ imported: 120, confirmed: 119, pending: 1, declined: 0, households: 30 });
    expect(await storedGuests(w)).toHaveLength(120);

    // The empty approved plan now leaves 119 confirmed guests unseated: a draft must seat them.
    const s = await call('solve', OWNER, { weddingId: w });
    expect(s.status).toBe(201);
    expect(Object.keys(s.body.result.assignment)).toHaveLength(119);
    expect(s.body.validation.hardViolations).toEqual([]);
    const a = await call('validate', OWNER, { weddingId: w, planVersion: s.body.planVersion, assignment: s.body.result.assignment, approve: true });
    expect(a.status).toBe(201);
  });

  it('a draft made before an import can no longer be approved: the new guests are not seated in it (H5)', async () => {
    const w = await newWedding();
    expect((await call('import', OWNER, { weddingId: w, guests: [guest(1), guest(2)] })).status).toBe(201);
    const before = await call('solve', OWNER, { weddingId: w });
    expect((await call('import', OWNER, { weddingId: w, guests: [guest(10), guest(11)] })).status).toBe(201);
    const a = await call('validate', OWNER, { weddingId: w, planVersion: before.body.planVersion, assignment: before.body.result.assignment, approve: true });
    expect(a.status).toBe(422);
    expect(JSON.stringify(a.body)).toContain('confirmed but not seated');
  });

  it('only new guests: an id already stored → 409 naming them; nothing from that request is written', async () => {
    const w = 'W-IMPORT-SEEDED';
    const f = await seed(w);
    await solveAndApprove(w);
    const clash = { ...f.guests[0]!, name: 'Overwritten' };
    const r = await call('import', OWNER, { weddingId: w, guests: [guest(1), clash] });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('ALREADY_PRESENT');
    expect(r.body.error.message).toBe('Already guests at this wedding: Overwritten');
    const stored = await storedGuests(w);
    expect(stored.find((g) => g.guestId === f.guests[0]!.guestId)?.name).toBe(f.guests[0]!.name);
    expect(stored.some((g) => g.guestId === 'IMP0001')).toBe(false);
  });

  it('bad input is refused before anything is written', async () => {
    const w = await newWedding();
    const cases: [unknown, RegExp][] = [
      [[], /non-empty list/],
      [[guest(1), guest(1)], /appears twice/],
      [[guest(1, { incompatibleWith: ['NOBODY'] })], /unknown guest NOBODY/],
      [[guest(1, { incompatibleWith: ['IMP0001'] })], /themselves/],
      [[{ ...guest(1), side: 'NEITHER' }], /"side" must be one of/],
      [Array.from({ length: 1001 }, (_, i) => guest(i)), /At most 1000/],
    ];
    for (const [guests, msg] of cases) {
      const r = await call('import', OWNER, { weddingId: w, guests });
      expect(r.status).toBe(400);
      expect(r.body.error.message).toMatch(msg);
    }
    expect(await storedGuests(w)).toEqual([]);
  });
});
