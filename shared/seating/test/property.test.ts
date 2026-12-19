// T16: property tests on tiny seeded venues (SEATING_SOLVER_SPEC.md §9.2).
// For seeds 1–50: brute-force every household → table assignment (households always fit one
// table in these fixtures, so this is complete), then check:
//   - solver OK ⇒ validator reports 0 hard violations
//   - brute force finds a feasible plan ⇒ solver does not return INFEASIBLE (misses; target 0)
//   - optimality gap = solver soft score − brute-force optimum (reported; never negative)
// The brute force has its own pruning and scoring code; its optimum is cross-checked with the
// validator, so all three implementations must agree.
import { describe, expect, it } from 'vitest';
import { solve } from '../src/index.js';
import { validate } from '../src/validator.js';
import type { Assignment, Guest, VenueTable } from '../src/types.js';
import { buildTinyFixture } from '../fixtures/generate.js';

interface Brute {
  feasible: boolean;
  best: number;
  bestAssignment?: Assignment;
  leaves: number;
}

function bruteForce(tables: VenueTable[], guests: Guest[]): Brute {
  const warm = (g: Guest) => g.needsWarmth === true || g.role === 'GRANDPARENT' || (g.age ?? 0) >= 70;
  const units = (g: Guest) => (g.wheelchair ? 2 : 1);
  const hh = [...new Set(guests.map((g) => g.householdId))].sort().map((h) => guests.filter((g) => g.householdId === h));
  const pairs: [string, string][] = [];
  for (const g of guests) for (const o of g.incompatibleWith) pairs.push([g.guestId, o]);
  const pairSet = new Set(pairs.flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]));

  const used = new Array<number>(tables.length).fill(0);
  const wheel = new Array<number>(tables.length).fill(0);
  const at = new Map<string, number>();
  let best = Infinity;
  let bestAssignment: Assignment | undefined;
  let leaves = 0;

  const score = (): number => {
    let s = 0;
    for (const g of guests) {
      const t = tables[at.get(g.guestId)!]!;
      if (warm(g) && t.zone !== 'WARM') {
        const age = g.age ?? 0;
        s += 10 * (g.warmthPriority ?? 1 + 0.02 * Math.max(0, age - 70) + (g.mobilityLimited ? 0.3 : 0) + (g.wheelchair ? 0.3 : 0));
      }
      if (g.mobilityLimited && !g.wheelchair && !t.accessible) s += 4;
    }
    const seen = new Set<string>();
    for (const [a, b] of pairs) {
      const k = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const A = tables[at.get(a)!]!;
      const B = tables[at.get(b)!]!;
      if (A !== B && Math.hypot(A.x - B.x, A.y - B.y) <= 1.5) s += 3;
    }
    return s;
  };

  const rec = (i: number) => {
    if (i === hh.length) {
      leaves++;
      const s = score();
      if (s < best - 1e-9) {
        best = s;
        bestAssignment = Object.fromEntries(guests.map((g) => [g.guestId, tables[at.get(g.guestId)!]!.tableId]));
      }
      return;
    }
    const members = hh[i]!;
    const u = members.reduce((n, g) => n + units(g), 0);
    const w = members.filter((g) => g.wheelchair).length;
    const needsWarm = members.some(warm);
    for (let t = 0; t < tables.length; t++) {
      const T = tables[t]!;
      if (used[t]! + u > T.seatUnits) continue;
      if (w > 0 && (!T.accessible || wheel[t]! + w > T.wheelchairSlots)) continue;
      if (needsWarm && T.zone === 'DRAUGHT') continue;
      if (members.some((g) => [...at.entries()].some(([o, ot]) => ot === t && pairSet.has(`${g.guestId}|${o}`)))) continue;
      used[t] = used[t]! + u;
      wheel[t] = wheel[t]! + w;
      for (const g of members) at.set(g.guestId, t);
      rec(i + 1);
      used[t] = used[t]! - u;
      wheel[t] = wheel[t]! - w;
      for (const g of members) at.delete(g.guestId);
    }
  };
  rec(0);
  return { feasible: best < Infinity, best, ...(bestAssignment ? { bestAssignment } : {}), leaves };
}

describe('T16 property tests, seeds 1–50 (brute-forced)', () => {
  it('solver OK ⇒ validator clean; brute feasible ⇒ solver OK; optimality gap reported', () => {
    let feasibleSeeds = 0;
    let infeasibleSeeds = 0;
    let misses = 0;
    let exact = 0;
    const gaps: number[] = [];
    const missSeeds: number[] = [];

    for (let seed = 1; seed <= 50; seed++) {
      const fx = buildTinyFixture(seed);
      const req = { tables: fx.tables, guests: fx.guests };
      const r = solve(req);
      const bf = bruteForce(fx.tables, fx.guests);

      if (r.status === 'OK') {
        const v = validate(req, r.assignment!);
        expect(v.hardViolations, `seed ${seed}`).toEqual([]);
        expect(r.softScore, `seed ${seed}: solver beat brute force, so brute force is wrong`).toBeGreaterThanOrEqual(bf.best - 1e-9);
      }
      if (bf.feasible) {
        feasibleSeeds++;
        // Cross-check the brute force's own scoring with the validator.
        const vb = validate(req, bf.bestAssignment!);
        expect(vb.hardViolations, `seed ${seed}: brute-force optimum must be valid`).toEqual([]);
        expect(vb.softScore, `seed ${seed}: brute-force score must match validator`).toBeCloseTo(bf.best, 9);
        if (r.status !== 'OK') {
          misses++;
          missSeeds.push(seed);
        } else {
          const gap = r.softScore - bf.best;
          gaps.push(gap);
          if (gap <= 1e-9) exact++;
        }
      } else {
        infeasibleSeeds++;
        expect(r.status, `seed ${seed}: brute force found no plan, so the solver must not claim one`).toBe('INFEASIBLE');
      }
    }

    const mean = gaps.reduce((a, b) => a + b, 0) / (gaps.length || 1);
    console.log(
      `[T16] seeds=50 feasible=${feasibleSeeds} infeasible=${infeasibleSeeds} misses=${misses}${missSeeds.length ? ` (seeds ${missSeeds.join(',')})` : ''} ` +
        `· optimal on ${exact}/${gaps.length} · gap mean=${mean.toFixed(2)} max=${Math.max(0, ...gaps).toFixed(2)}`,
    );
    expect(misses).toBe(0);
  });
});
