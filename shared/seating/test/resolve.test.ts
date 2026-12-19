// Phase A6: late-RSVP re-solve tests (SEATING_SOLVER_SPEC.md §6, §9.2 T11–T15).
// Start: the OFFICIAL-400 plan from a full solve, treated as the approved plan.
// Every result is judged by the independent validator with `previous` set (so S5 is scored).
import { describe, expect, it } from 'vitest';
import { solve } from '../src/index.js';
import { resolve } from '../src/resolve.js';
import { validate } from '../src/validator.js';
import type { Assignment, Guest, SolveRequest, SolveResult } from '../src/types.js';
import { loadLateRsvp, loadOfficial400 } from '../fixtures/generate.js';

const f = loadOfficial400();
const late = loadLateRsvp();
const approved = solve({ tables: f.tables, guests: f.guests }).assignment as Assignment;
const tableById = new Map(f.tables.map((t) => [t.tableId, t]));
const needsWarmth = (g: Guest) => g.needsWarmth === true || g.role === 'GRANDPARENT' || (g.age ?? 0) >= 70;
const units = (g: Guest) => (g.wheelchair ? 2 : 1);

/** Existing guests (in `approved`) whose table changed. */
function movedExisting(r: SolveResult, guests: Guest[]): string[] {
  return guests
    .filter((g) => g.rsvp === 'CONFIRMED' && approved[g.guestId] !== undefined && r.assignment![g.guestId] !== approved[g.guestId])
    .map((g) => g.guestId);
}

function check(req: SolveRequest, r: SolveResult) {
  expect(r.status).toBe('OK');
  const v = validate(req, r.assignment!);
  expect(v.hardViolations).toEqual([]);
  expect(r.softScore).toBeCloseTo(v.softScore, 9);
  for (const k of ['S1', 'S2', 'S3', 'S5', 'S6'] as const) expect(r.breakdown[k]).toBeCloseTo(v.breakdown[k], 9);
  return v;
}

/**
 * Independent minimality check for a late household (DECISION #34). For every accessible
 * non-draught table, try clearing every set of whole household groups seated there, put the
 * late household at that table, and re-seat each evicted group at some other table with room
 * (backtracking with this test's own simple checks; the final plan is confirmed by the
 * validator). Returns the cheapest move cost (S5 weights) and guest count found, and the
 * fewest guests that would have to leave ANY such table if re-seating were free (lower bound).
 * This mirrors the re-solve's move class (clear one table, re-seat directly into free space);
 * longer cascades are not enumerated.
 */
function minEjection(guests: Guest[], lateGuests: Guest[]) {
  const confirmed = guests.filter((g) => g.rsvp === 'CONFIRMED');
  const lateIds = new Set(lateGuests.map((g) => g.guestId));
  const weightOf = (g: Guest) => 6 * (needsWarmth(g) || g.wheelchair ? 2 : 1);
  const inc = new Map<string, Set<string>>(confirmed.map((g) => [g.guestId, new Set<string>()]));
  for (const g of confirmed) for (const o of g.incompatibleWith) if (inc.has(o)) { inc.get(g.guestId)!.add(o); inc.get(o)!.add(g.guestId); }
  const lateUnits = lateGuests.reduce((n, g) => n + units(g), 0);
  const lateWheel = lateGuests.filter((g) => g.wheelchair).length;
  const lateWarm = lateGuests.some(needsWarmth);

  let minCost = Infinity;
  let minGuests = Infinity;
  let minTable = '';
  let lowerBoundGuests = Infinity;

  for (const t of f.tables) {
    // Target tables: accessible and away from the draught (the Mehtas include a wheelchair user who needs warmth).
    if (!t.accessible || (lateWarm && t.zone === 'DRAUGHT') || (lateWheel > 0 && t.wheelchairSlots === 0)) continue;
    const here = confirmed.filter((g) => !lateIds.has(g.guestId) && approved[g.guestId] === t.tableId);
    const groups = [...new Set(here.map((g) => g.householdId))].sort().map((h) => here.filter((g) => g.householdId === h));
    for (let mask = 0; mask < 1 << groups.length; mask++) {
      const out = groups.filter((_, i) => mask & (1 << i));
      const outIds = new Set(out.flat().map((g) => g.guestId));
      const stay = here.filter((g) => !outIds.has(g.guestId));
      if (stay.reduce((n, g) => n + units(g), 0) + lateUnits > t.seatUnits) continue;
      if (stay.filter((g) => g.wheelchair).length + lateWheel > t.wheelchairSlots) continue;
      if (lateGuests.some((l) => stay.some((g) => inc.get(l.guestId)?.has(g.guestId)))) continue;
      const nGuests = outIds.size;
      const cost = out.flat().reduce((n, g) => n + weightOf(g), 0);
      lowerBoundGuests = Math.min(lowerBoundGuests, nGuests);
      if (cost >= minCost) continue;

      // Try to re-seat each evicted group at another table with room (backtracking).
      const asg: Assignment = { ...approved };
      for (const g of out.flat()) delete asg[g.guestId];
      for (const l of lateGuests) asg[l.guestId] = t.tableId;
      const used = new Map<string, number>();
      const wheel = new Map<string, number>();
      for (const g of confirmed) {
        const tid = asg[g.guestId];
        if (!tid) continue;
        used.set(tid, (used.get(tid) ?? 0) + units(g));
        if (g.wheelchair) wheel.set(tid, (wheel.get(tid) ?? 0) + 1);
      }
      const place = (i: number): boolean => {
        if (i === out.length) return true;
        const grp = out[i]!;
        const u = grp.reduce((n, g) => n + units(g), 0);
        const w = grp.filter((g) => g.wheelchair).length;
        const warmGrp = grp.some(needsWarmth);
        for (const t2 of f.tables) {
          if (t2.tableId === t.tableId) continue;
          if ((used.get(t2.tableId) ?? 0) + u > t2.seatUnits) continue;
          if (w > 0 && (!t2.accessible || (wheel.get(t2.tableId) ?? 0) + w > t2.wheelchairSlots)) continue;
          if (warmGrp && t2.zone === 'DRAUGHT') continue;
          if (grp.some((g) => [...inc.get(g.guestId)!].some((o) => asg[o] === t2.tableId))) continue;
          for (const g of grp) asg[g.guestId] = t2.tableId;
          used.set(t2.tableId, (used.get(t2.tableId) ?? 0) + u);
          wheel.set(t2.tableId, (wheel.get(t2.tableId) ?? 0) + w);
          if (place(i + 1)) return true;
          for (const g of grp) delete asg[g.guestId];
          used.set(t2.tableId, used.get(t2.tableId)! - u);
          wheel.set(t2.tableId, wheel.get(t2.tableId)! - w);
        }
        return false;
      };
      if (!place(0)) continue;
      const v = validate({ tables: f.tables, guests, previous: approved }, asg);
      if (v.hardViolations.length > 0) continue;
      minCost = cost;
      minGuests = nGuests;
      minTable = t.tableId;
    }
  }
  return { minCost, minGuests, minTable, lowerBoundGuests };
}

function freeUnits(asg: Assignment, guests: Guest[]) {
  const used = new Map<string, number>();
  for (const g of guests) if (g.rsvp === 'CONFIRMED' && asg[g.guestId]) used.set(asg[g.guestId]!, (used.get(asg[g.guestId]!) ?? 0) + units(g));
  return new Map(f.tables.map((t) => [t.tableId, t.seatUnits - (used.get(t.tableId) ?? 0)]));
}

describe('re-solve sanity', () => {
  it('no changes: 0 moves, identical plan', () => {
    const req = { tables: f.tables, guests: f.guests, previous: approved };
    const r = solve(req);
    check(req, r);
    expect(r.diff).toEqual([]);
    expect(r.assignment).toEqual(approved);
  });
  it('deterministic: same re-solve twice gives byte-identical output', () => {
    const req = { tables: f.tables, guests: [...f.guests, ...late.guests], previous: approved };
    expect(JSON.stringify(resolve(req))).toBe(JSON.stringify(resolve(req)));
  });
});

describe('T11 late RSVP, easy (household of 4, free seats exist)', () => {
  it('0 existing guests moved', () => {
    const free = freeUnits(approved, f.guests);
    const gap = Math.max(...free.values());
    console.log(`[T11] largest free gap in the approved plan: ${gap} units; total free: ${[...free.values()].reduce((a, b) => a + b, 0)}`);
    expect(gap, 'premise: some table has 4 free units').toBeGreaterThanOrEqual(4);
    const four: Guest[] = [1, 2, 3, 4].map((i) => ({
      guestId: `G09${i}0`,
      name: `Late Guest ${i}`,
      householdId: 'H-LATE4',
      side: 'GROOM',
      age: 30 + i,
      wheelchair: false,
      mobilityLimited: false,
      incompatibleWith: [],
      rsvp: 'CONFIRMED',
    }));
    const guests = [...f.guests, ...four];
    const req = { tables: f.tables, guests, previous: approved };
    const r = solve(req);
    check(req, r);
    expect(movedExisting(r, guests)).toEqual([]);
    expect(new Set(four.map((g) => r.assignment![g.guestId])).size).toBe(1);
  });
});

describe('T12 late RSVP, official (Mehta family)', () => {
  const guests = [...f.guests, ...late.guests];
  const req = { tables: f.tables, guests, previous: approved };
  const r = solve(req);

  it('hard rules hold; Mehtas together at an accessible non-draught table', () => {
    check(req, r);
    const tbl = new Set(late.guests.map((g) => r.assignment![g.guestId]));
    expect(tbl.size).toBe(1);
    const t = tableById.get([...tbl][0]!)!;
    expect(t.accessible).toBe(true);
    expect(t.zone).not.toBe('DRAUGHT');
    console.log(`[T12] Mehtas at ${t.label} (${t.zone}, accessible)`);
  });

  it('every move has a reason; none moved purely for warmth; metric reported', () => {
    const moved = movedExisting(r, guests);
    const diffIds = (r.diff ?? []).map((d) => d.guestId).sort();
    expect(diffIds).toEqual(moved.slice().sort());
    for (const d of r.diff ?? []) {
      expect(d.reason.length).toBeGreaterThan(0);
      expect(d.reason).not.toMatch(/warm/i); // repair reasons name the rule that forced the move, never warmth
    }
    console.log(
      `[T12] moved ${moved.length} existing guests; a full re-solve from scratch would have moved ${r.movement?.movedByFullSolve}. ` +
        `Diff: ${(r.diff ?? []).map((d) => `${d.guestId} ${d.from}→${d.to} (${d.reason})`).join('; ')} · ${r.stats.ms} ms`,
    );
  });

  it('move cost is no higher than the cheapest option found by an independent enumeration (DECISION #34)', () => {
    const min = minEjection(guests, late.guests);
    const v = validate(req, r.assignment!);
    console.log(
      `[T12] enumeration: cheapest valid option moves ${min.minGuests} guests (move cost ${min.minCost}, ${min.minTable}); ` +
        `lower bound ignoring re-seating = ${min.lowerBoundGuests} guests (so "≤ 4" is impossible); ` +
        `solver: ${movedExisting(r, guests).length} guests, move cost ${v.breakdown.S5}`,
    );
    expect(min.minCost).toBeLessThan(Infinity);
    expect(v.breakdown.S5).toBeLessThanOrEqual(min.minCost + 1e-9);
  });

  it('existing guests not in the diff are exactly where the approved plan had them', () => {
    const inDiff = new Set((r.diff ?? []).map((d) => d.guestId));
    for (const g of f.guests) {
      if (g.rsvp !== 'CONFIRMED' || inDiff.has(g.guestId)) continue;
      expect(r.assignment![g.guestId]).toBe(approved[g.guestId]);
    }
  });
});

describe('T13 late decline', () => {
  it('nobody else moves; freed seats reflected', () => {
    // Decline a whole household of 3+ that sits at one table.
    const sizes = new Map<string, Guest[]>();
    for (const g of f.guests) if (g.rsvp === 'CONFIRMED') sizes.set(g.householdId, [...(sizes.get(g.householdId) ?? []), g]);
    const [hid, members] = [...sizes.entries()].find(([, ms]) => ms.length >= 3 && new Set(ms.map((g) => approved[g.guestId])).size === 1)!;
    const tid = approved[members[0]!.guestId]!;
    const guests = f.guests.map((g) => (g.householdId === hid ? { ...g, rsvp: 'DECLINED' as const } : g));
    const req = { tables: f.tables, guests, previous: approved };
    const r = solve(req);
    check(req, r);
    expect(r.diff).toEqual([]);
    for (const g of members) expect(r.assignment![g.guestId]).toBeUndefined();
    const before = freeUnits(approved, f.guests).get(tid)!;
    const after = freeUnits(r.assignment!, guests).get(tid)!;
    expect(after - before).toBe(members.reduce((n, g) => n + units(g), 0));
    console.log(`[T13] household ${hid} (${members.length}) declined; ${tableById.get(tid)!.label} free units ${before} → ${after}; 0 moves`);
  });
});

describe('T14 late new incompatibility at the same table', () => {
  it('exactly one block moves (the smaller one), with an H3 reason', () => {
    // Two guests from different households at the same table, no pins.
    const confirmed = f.guests.filter((g) => g.rsvp === 'CONFIRMED');
    let a: Guest | undefined;
    let b: Guest | undefined;
    outer: for (const x of confirmed) {
      for (const y of confirmed) {
        if (x.guestId < y.guestId && x.householdId !== y.householdId && approved[x.guestId] === approved[y.guestId]) {
          a = x;
          b = y;
          break outer;
        }
      }
    }
    expect(a && b).toBeTruthy();
    const guests = f.guests.map((g) => (g.guestId === a!.guestId ? { ...g, incompatibleWith: [...g.incompatibleWith, b!.guestId] } : g));
    const req = { tables: f.tables, guests, previous: approved };
    const r = solve(req);
    check(req, r);

    const moved = movedExisting(r, guests);
    const movedHouseholds = new Set(moved.map((id) => guests.find((g) => g.guestId === id)!.householdId));
    expect(movedHouseholds.size).toBe(1);
    const tid = approved[a!.guestId]!;
    const groupOf = (h: string) => confirmed.filter((g) => g.householdId === h && approved[g.guestId] === tid);
    const cost = (gs: Guest[]) => gs.reduce((n, g) => n + 6 * (needsWarmth(g) || g.wheelchair ? 2 : 1), 0);
    const ga = groupOf(a!.householdId);
    const gb = groupOf(b!.householdId);
    const [ca, cb] = [cost(ga), cost(gb)];
    // Expected loser by the documented rule: lower move cost, then fewer units, then higher householdId.
    const ua = ga.reduce((n, g) => n + units(g), 0);
    const ub = gb.reduce((n, g) => n + units(g), 0);
    const expectedLoser = ca !== cb ? (ca < cb ? a! : b!) : ua !== ub ? (ua < ub ? a! : b!) : a!.householdId > b!.householdId ? a! : b!;
    expect([...movedHouseholds][0]).toBe(expectedLoser.householdId);
    expect(moved.length).toBe(groupOf(expectedLoser.householdId).length);
    for (const d of r.diff ?? []) expect(d.reason).toContain('H3');
    console.log(`[T14] ${a!.name} ⟂ ${b!.name} at ${tableById.get(tid)!.label}: moved ${moved.length} guest(s) of ${expectedLoser.householdId} (move cost ${Math.min(ca, cb)} vs ${Math.max(ca, cb)}); reason: ${r.diff?.[0]?.reason}`);
  });
});

describe('T15 performance (re-solve)', () => {
  it('Mehta re-solve < 1 s (measured)', () => {
    const req = { tables: f.tables, guests: [...f.guests, ...late.guests], previous: approved };
    const times = [0, 1, 2].map(() => solve(req).stats.ms);
    console.log(`[T15] Mehta re-solve times (ms, includes the full-solve comparison metric): ${times.join(', ')}`);
    expect(Math.max(...times)).toBeLessThan(1000);
  });
});
