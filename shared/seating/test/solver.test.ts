// Phase A4/A5: full-solve tests (SEATING_SOLVER_SPEC.md §9.2), judged by the independent validator.
// Each case runs on the fixture the spec assigns it (DECISION #21.5).
import { describe, expect, it } from 'vitest';
import { solve } from '../src/index.js';
import { solveFull } from '../src/solver.js';
import { validate } from '../src/validator.js';
import type { Assignment, Guest, SolveRequest, SolveResult, VenueTable } from '../src/types.js';
import { loadOfficial400, withWarmthOverflow, withWheelchairOverflow } from '../fixtures/generate.js';

const f = loadOfficial400();
const REQ: SolveRequest = { tables: f.tables, guests: f.guests };
const tableById = new Map(f.tables.map((t) => [t.tableId, t]));
const guestById = new Map(f.guests.map((g) => [g.guestId, g]));
const confirmed = f.guests.filter((g) => g.rsvp === 'CONFIRMED');
// Test-local derivation (independent of solver and validator code).
const needsWarmth = (g: Guest) => g.needsWarmth === true || g.role === 'GRANDPARENT' || (g.age ?? 0) >= 70;

// One solve shared by the read-only OFFICIAL-400 cases.
const official: SolveResult = solve(REQ);
const asg = official.assignment as Assignment;

describe('T1 OFFICIAL-400 solve', () => {
  it('status OK, 0 hard violations (validator), all 400 confirmed seated exactly once', () => {
    expect(official.status).toBe('OK');
    const v = validate(REQ, asg);
    expect(v.hardViolations).toEqual([]);
    expect(Object.keys(asg).sort()).toEqual(confirmed.map((g) => g.guestId).sort());
    console.log(
      `[T1] OK · softScore=${official.softScore.toFixed(1)} · breakdown=${JSON.stringify(official.breakdown)} · ` +
        `evaluations=${official.stats.evaluations} (${official.stats.stoppedBy}) · ${official.stats.ms} ms`,
    );
  });
  it('local search converged (locally optimal claim holds, DECISION #33)', () => {
    expect(official.stats.stoppedBy).toBe('CONVERGED');
  });
});

describe('A5 soft-score breakdown', () => {
  it("solver's own breakdown and total equal the validator's independent scoring", () => {
    const v = validate(REQ, asg);
    for (const k of ['S1', 'S2', 'S3', 'S5', 'S6'] as const) expect(official.breakdown[k]).toBeCloseTo(v.breakdown[k], 9);
    expect(official.softScore).toBeCloseTo(v.softScore, 9);
  });
  it('contention numbers match the plan', () => {
    const warmUnits = f.tables.filter((t) => t.zone === 'WARM').reduce((n, t) => n + t.seatUnits, 0);
    const warm = confirmed.filter(needsWarmth);
    const notWarm = warm.filter((g) => tableById.get(asg[g.guestId]!)!.zone !== 'WARM');
    expect(official.contention.warmUnits).toBe(warmUnits);
    expect(official.contention.warmthDemand).toBe(warm.length);
    expect(official.contention.overflow.map((x) => x.guestId).sort()).toEqual(notWarm.map((g) => g.guestId).sort());
  });
});

describe('T2 warm-table contention', () => {
  it('0 needs-warmth guests at DRAUGHT tables; warm-allocation ratio reported', () => {
    const warm = confirmed.filter(needsWarmth);
    expect(warm.filter((g) => tableById.get(asg[g.guestId]!)!.zone === 'DRAUGHT')).toEqual([]);
    const atWarm = warm.filter((g) => tableById.get(asg[g.guestId]!)!.zone === 'WARM').length;
    const warmSeatsUsed = confirmed
      .filter((g) => tableById.get(asg[g.guestId]!)!.zone === 'WARM')
      .reduce((n, g) => n + (g.wheelchair ? 2 : 1), 0);
    console.log(`[T2] ${atWarm}/${warm.length} needs-warmth guests at warm tables; ${warmSeatsUsed}/${official.contention.warmUnits} warm seat units used; ${warm.length - atWarm} overflow`);
  });

  it("every overflow guest's reason code is confirmed independently through the validator", () => {
    // Group = the guest's household members seated at the same table (= a solver block).
    const groupOf = (gid: string, a: Assignment) => {
      const g = guestById.get(gid)!;
      return confirmed.filter((x) => x.householdId === g.householdId && a[x.guestId] === a[gid]).map((x) => x.guestId);
    };
    const base = validate(REQ, asg);
    const warmTables = f.tables.filter((t) => t.zone === 'WARM').map((t) => t.tableId);
    const counts: Record<string, number> = {};

    for (const o of official.contention.overflow) {
      const grp = groupOf(o.guestId, asg);
      const from = asg[o.guestId]!;
      let moveFeasible = false;
      let swapFeasible = false;
      let swapHelpsWarmth = false;
      let anyImproves = false;
      for (const w of warmTables) {
        const moved = { ...asg };
        for (const id of grp) moved[id] = w;
        const vm = validate(REQ, moved);
        if (vm.hardViolations.length === 0) {
          moveFeasible = true;
          if (vm.softScore < base.softScore - 1e-9) anyImproves = true;
        }
        // Swap with each household group at w.
        const groupsAtW = new Map<string, string[]>();
        for (const x of confirmed) if (asg[x.guestId] === w) groupsAtW.set(x.householdId, [...(groupsAtW.get(x.householdId) ?? []), x.guestId]);
        for (const other of groupsAtW.values()) {
          const swapped = { ...asg };
          for (const id of grp) swapped[id] = w;
          for (const id of other) swapped[id] = from;
          const vs = validate(REQ, swapped);
          if (vs.hardViolations.length > 0) continue;
          swapFeasible = true;
          if (vs.breakdown.S1 < base.breakdown.S1 - 1e-9) swapHelpsWarmth = true;
          if (vs.softScore < base.softScore - 1e-9) anyImproves = true;
        }
      }
      const pinned = grp.some((id) => guestById.get(id)!.pinnedTableId !== undefined);
      const expected = pinned ? 'PINNED' : moveFeasible || swapHelpsWarmth ? 'TRADE_OFF' : swapFeasible ? 'OUTRANKED' : 'NO_ROOM';
      expect(o.reasonCode, `${o.name}: ${o.reason}`).toBe(expected);
      expect(anyImproves, `${o.name}: a single move/swap would lower the soft score (not locally optimal)`).toBe(false);
      expect(o.reason).toContain('away from the draught');
      counts[expected] = (counts[expected] ?? 0) + 1;
    }
    console.log(`[T2] overflow reasons: ${JSON.stringify(counts)}`);
  });
});

describe('T3 the two uncles', () => {
  it('Ramesh and Suresh at different, non-neighbouring tables', () => {
    const r = asg[f.meta.key.uncleRameshId!]!;
    const s = asg[f.meta.key.uncleSureshId!]!;
    expect(r).not.toBe(s);
    const A = tableById.get(r)!;
    const B = tableById.get(s)!;
    const d = Math.hypot(A.x - B.x, A.y - B.y);
    console.log(`[T3] Ramesh at ${A.label} (${A.zone}), Suresh at ${B.label} (${B.zone}), distance ${d.toFixed(2)}`);
    expect(d).toBeGreaterThan(1.5);
  });
});

describe('T4 wheelchairs', () => {
  it('all 6 at accessible tables, within slots, counted as 2 units', () => {
    const wc = confirmed.filter((g) => g.wheelchair);
    expect(wc.length).toBe(6);
    for (const g of wc) expect(tableById.get(asg[g.guestId]!)!.accessible).toBe(true);
    for (const t of f.tables) {
      const here = confirmed.filter((g) => asg[g.guestId] === t.tableId);
      expect(here.filter((g) => g.wheelchair).length).toBeLessThanOrEqual(t.wheelchairSlots);
      expect(here.reduce((n, g) => n + (g.wheelchair ? 2 : 1), 0)).toBeLessThanOrEqual(t.seatUnits);
    }
  });
});

describe('T5 wheelchair overflow (25 users, 20 slots)', () => {
  it('INFEASIBLE with P2 and both numbers; no assignment', () => {
    const v = withWheelchairOverflow(f, 25);
    const r = solve({ tables: v.tables, guests: v.guests });
    expect(r.status).toBe('INFEASIBLE');
    expect(r.assignment).toBeUndefined();
    const p2 = r.infeasibility?.find((x) => x.check === 'P2');
    expect(p2).toMatchObject({ needed: 25, available: 20 });
    console.log(`[T5] ${r.infeasibility?.map((x) => `${x.check}: ${x.message}`).join(' | ')}`);
  });
});

describe('T6 warmth overflow', () => {
  it('INFEASIBLE with P3 and numbers', () => {
    const v = withWarmthOverflow(f);
    const r = solve({ tables: v.tables, guests: v.guests });
    expect(r.status).toBe('INFEASIBLE');
    expect(r.assignment).toBeUndefined();
    const p3 = r.infeasibility?.find((x) => x.check === 'P3');
    expect(p3?.needed).toBeGreaterThan(p3?.available ?? Infinity);
    expect(p3?.available).toBe(340);
    console.log(`[T6] ${p3?.message}`);
  });
});

describe('T7 household integrity', () => {
  it('every household that fits one table and has no internal pair sits at one table', () => {
    const hh = new Map<string, Guest[]>();
    for (const g of confirmed) hh.set(g.householdId, [...(hh.get(g.householdId) ?? []), g]);
    let checked = 0;
    for (const members of hh.values()) {
      const units = members.reduce((n, g) => n + (g.wheelchair ? 2 : 1), 0);
      const ids = new Set(members.map((g) => g.guestId));
      const internal = members.some((g) => g.incompatibleWith.some((o) => ids.has(o)) || f.guests.some((x) => ids.has(x.guestId) && x.incompatibleWith.includes(g.guestId)));
      if (units > 10 || internal) continue;
      checked++;
      expect(new Set(members.map((g) => asg[g.guestId])).size).toBe(1);
    }
    console.log(`[T7] ${checked} households checked, all together`);
  });
});

describe('T8 oversize household and household with an incompatible pair', () => {
  it('each split into exactly 2 tables (the minimum), S6 applied, flagged as P6 warnings', () => {
    for (const hid of [f.meta.key.oversizeHouseholdId!, f.meta.key.splitHouseholdId!]) {
      const span = new Set(confirmed.filter((g) => g.householdId === hid).map((g) => asg[g.guestId])).size;
      expect(span, hid).toBe(2);
      expect(official.warnings.some((w) => w.check === 'P6' && w.householdId === hid)).toBe(true);
    }
    expect(official.breakdown.S6).toBeGreaterThanOrEqual(2 * 8);
  });
});

describe('T9 pins', () => {
  it('honours a valid pin (Uncle Ramesh pinned to T03; his household goes with him)', () => {
    const rid = f.meta.key.uncleRameshId!;
    const guests = f.guests.map((g) => (g.guestId === rid ? { ...g, pinnedTableId: 'T03' } : g));
    const req = { tables: f.tables, guests };
    const r = solve(req);
    expect(r.status).toBe('OK');
    expect(r.assignment![rid]).toBe('T03');
    expect(validate(req, r.assignment!).hardViolations).toEqual([]);
  });
  it('rejects conflicting pins (both uncles pinned to T03) at input with P5', () => {
    const ids = [f.meta.key.uncleRameshId!, f.meta.key.uncleSureshId!];
    const guests = f.guests.map((g) => (ids.includes(g.guestId) ? { ...g, pinnedTableId: 'T03' } : g));
    const r = solve({ tables: f.tables, guests });
    expect(r.status).toBe('INFEASIBLE');
    expect(r.assignment).toBeUndefined();
    const p5 = r.infeasibility?.find((x) => x.check === 'P5');
    expect(p5?.message).toMatch(/Ramesh .* pinned to T03 where Suresh .* is pinned/);
    console.log(`[T9] ${p5?.message}`);
  });
});

describe('T10 determinism', () => {
  it('same input 3× gives byte-identical output (deterministic core; stats.ms is measured outside it)', () => {
    const a = JSON.stringify(solveFull(REQ));
    const b = JSON.stringify(solveFull(REQ));
    const c = JSON.stringify(solveFull(REQ));
    expect(b).toBe(a);
    expect(c).toBe(a);
  });
  it('shuffled input order gives identical output', () => {
    const rot = <T,>(xs: T[], k: number) => [...xs.slice(k), ...xs.slice(0, k)];
    const shuffled: SolveRequest = {
      tables: rot(f.tables.slice().reverse(), 17) as VenueTable[],
      guests: rot(f.guests.slice().reverse(), 123).map((g) => ({ ...g, incompatibleWith: g.incompatibleWith.slice().reverse() })),
    };
    expect(JSON.stringify(solveFull(shuffled))).toBe(JSON.stringify(solveFull(REQ)));
  });
});

describe('T15 performance', () => {
  it('OFFICIAL-400 solve < 2 s (measured)', () => {
    const times: number[] = [];
    for (let i = 0; i < 3; i++) times.push(solve(REQ).stats.ms);
    console.log(`[T15] OFFICIAL-400 solve times (ms): ${times.join(', ')}`);
    expect(Math.max(...times)).toBeLessThan(2000);
  });
});
