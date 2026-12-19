// Fixture integrity (DECISION #23; SEATING_SOLVER_SPEC.md §9.1).
// 1) The committed JSON equals a fresh regeneration (no drift, no hand edits).
// 2) The fixture really encodes the official problem: counts are re-derived here from the
//    JSON with their own small helpers, not read from the generator's meta.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  LATE_RSVP_PATH,
  OFFICIAL_PATH,
  buildLateRsvp,
  buildOfficial400,
  loadLateRsvp,
  loadOfficial400,
  serializeFixture,
  serializeLateRsvp,
} from '../fixtures/generate.js';
import type { Guest } from '../src/types.js';

const norm = (s: string) => s.replace(/\r\n/g, '\n');
const warm = (g: Guest) => g.needsWarmth === true || g.role === 'GRANDPARENT' || (g.age ?? 0) >= 70;
const units = (g: Guest) => (g.wheelchair ? 2 : 1);

describe('fixtures: committed files match the generator', () => {
  it('official-400.json is byte-identical to a fresh regeneration', () => {
    expect(norm(readFileSync(OFFICIAL_PATH, 'utf8'))).toBe(serializeFixture(buildOfficial400()));
  });
  it('late-rsvp.json is byte-identical to a fresh regeneration', () => {
    expect(norm(readFileSync(LATE_RSVP_PATH, 'utf8'))).toBe(serializeLateRsvp(buildLateRsvp(buildOfficial400())));
  });
});

describe('fixtures: OFFICIAL-400 encodes the official problem (§9.1)', () => {
  const f = loadOfficial400();
  const confirmed = f.guests.filter((g) => g.rsvp === 'CONFIRMED');
  const byId = new Map(f.guests.map((g) => [g.guestId, g]));

  it('venue: 42 tables × 10 = 420 units; 8 WARM / 26 STANDARD / 8 DRAUGHT; 10 accessible (2/6/2) × 2 slots', () => {
    expect(f.tables.length).toBe(42);
    expect(f.tables.every((t) => t.seatUnits === 10)).toBe(true);
    const zone = (z: string) => f.tables.filter((t) => t.zone === z);
    expect([zone('WARM').length, zone('STANDARD').length, zone('DRAUGHT').length]).toEqual([8, 26, 8]);
    const acc = f.tables.filter((t) => t.accessible);
    expect(acc.length).toBe(10);
    expect(['WARM', 'STANDARD', 'DRAUGHT'].map((z) => acc.filter((t) => t.zone === z).length)).toEqual([2, 6, 2]);
    expect(acc.every((t) => t.wheelchairSlots === 2)).toBe(true);
    expect(f.tables.filter((t) => !t.accessible).every((t) => t.wheelchairSlots === 0)).toBe(true);
    expect(new Set(f.tables.map((t) => t.tableId)).size).toBe(42);
  });

  it('guests: 400 confirmed with unique ids; non-confirmed are extra', () => {
    expect(confirmed.length).toBe(400);
    expect(new Set(f.guests.map((g) => g.guestId)).size).toBe(f.guests.length);
    expect(f.guests.filter((g) => g.rsvp === 'PENDING').length).toBe(8);
    expect(f.guests.filter((g) => g.rsvp === 'DECLINED').length).toBe(4);
  });

  it('~150 confirmed households of size 1–8 plus exactly one of 12', () => {
    const sizes = new Map<string, number>();
    for (const g of confirmed) sizes.set(g.householdId, (sizes.get(g.householdId) ?? 0) + 1);
    const all = [...sizes.values()];
    expect(all.length).toBeGreaterThanOrEqual(135);
    expect(all.length).toBeLessThanOrEqual(165);
    expect(all.filter((s) => s === 12).length).toBe(1);
    expect(all.filter((s) => s !== 12).every((s) => s >= 1 && s <= 8)).toBe(true);
  });

  it('96 needs-warmth guests for 80 warm units (real contention)', () => {
    expect(confirmed.filter(warm).length).toBe(96);
    expect(f.tables.filter((t) => t.zone === 'WARM').reduce((n, t) => n + t.seatUnits, 0)).toBe(80);
  });

  it('6 wheelchair users, 3 of whom need warmth; 8 mobility-limited non-wheelchair', () => {
    const wc = confirmed.filter((g) => g.wheelchair);
    expect(wc.length).toBe(6);
    expect(wc.filter(warm).length).toBe(3);
    expect(confirmed.filter((g) => g.mobilityLimited && !g.wheelchair).length).toBe(8);
  });

  it('units needed = 406 of 420', () => {
    expect(confirmed.reduce((n, g) => n + units(g), 0)).toBe(406);
  });

  it('the two uncles: Ramesh 72 (needs warmth) and Suresh 68, different households, incompatible', () => {
    const r = byId.get(f.meta.key.uncleRameshId as string) as Guest;
    const s = byId.get(f.meta.key.uncleSureshId as string) as Guest;
    expect(r.name.startsWith('Ramesh')).toBe(true);
    expect(s.name.startsWith('Suresh')).toBe(true);
    expect([r.age, warm(r), s.age, warm(s)]).toEqual([72, true, 68, false]);
    expect(r.householdId).not.toBe(s.householdId);
    expect(r.incompatibleWith).toContain(s.guestId);
  });

  it('a household containing an incompatible pair exists (forced split)', () => {
    const hid = f.meta.key.splitHouseholdId as string;
    const members = confirmed.filter((g) => g.householdId === hid);
    const ids = new Set(members.map((g) => g.guestId));
    expect(members.some((g) => g.incompatibleWith.some((o) => ids.has(o)))).toBe(true);
  });

  it('feasibility sanity (P2, P3 numbers): wheelchair users <= 20 slots; warmth households fit non-draught units', () => {
    const wc = confirmed.filter((g) => g.wheelchair).length;
    expect(wc).toBeLessThanOrEqual(20);
    const warmHouseholds = new Set(confirmed.filter(warm).map((g) => g.householdId));
    const warmHhUnits = confirmed.filter((g) => warmHouseholds.has(g.householdId)).reduce((n, g) => n + units(g), 0);
    const nonDraught = f.tables.filter((t) => t.zone !== 'DRAUGHT').reduce((n, t) => n + t.seatUnits, 0);
    console.log(`[fixture] warmth households use ${warmHhUnits} units; non-draught units = ${nonDraught}`);
    expect(warmHhUnits).toBeLessThanOrEqual(nonDraught);
  });

  it('every incompatibleWith id refers to a real guest', () => {
    for (const g of f.guests) for (const o of g.incompatibleWith) expect(byId.has(o)).toBe(true);
  });
});

describe('fixtures: LATE-RSVP Mehta household (§9.1)', () => {
  const f = loadOfficial400();
  const late = loadLateRsvp();
  it('5 guests, one household, ids new; Dadaji 82 wheelchair + Dadi 78 need warmth; 6 units', () => {
    expect(late.guests.length).toBe(5);
    expect(new Set(late.guests.map((g) => g.householdId)).size).toBe(1);
    const existing = new Set(f.guests.map((g) => g.guestId));
    expect(late.guests.every((g) => !existing.has(g.guestId))).toBe(true);
    expect(late.guests.filter(warm).map((g) => g.age)).toEqual([82, 78]);
    expect(late.guests.filter((g) => g.wheelchair).map((g) => g.age)).toEqual([82]);
    expect(late.guests.reduce((n, g) => n + units(g), 0)).toBe(6);
  });
});
