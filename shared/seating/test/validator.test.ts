// Phase A3: unit tests for the independent validator (SEATING_SOLVER_SPEC.md §2, §3, §7).
// One passing and one failing case per hard rule, exact soft-rule values, derivation edges.
import { describe, expect, it } from 'vitest';
import { validate } from '../src/validator.js';
import type { Assignment, Guest, SolveRequest, VenueTable } from '../src/types.js';
import { loadOfficial400 } from '../fixtures/generate.js';

// Tiny venue. Distances: T1–T2 = 1 (neighbours), T2–T3 = 2, T1–T3 = 3, T1–T4 = 2.
const TABLES: VenueTable[] = [
  { tableId: 'T1', label: 'Table 1', seatUnits: 4, zone: 'WARM', accessible: true, wheelchairSlots: 1, x: 0, y: 0 },
  { tableId: 'T2', label: 'Table 2', seatUnits: 4, zone: 'STANDARD', accessible: false, wheelchairSlots: 0, x: 1, y: 0 },
  { tableId: 'T3', label: 'Table 3', seatUnits: 4, zone: 'DRAUGHT', accessible: true, wheelchairSlots: 2, x: 3, y: 0 },
  { tableId: 'T4', label: 'Table 4', seatUnits: 6, zone: 'STANDARD', accessible: false, wheelchairSlots: 0, x: 0, y: 2 },
];

let n = 0;
function guest(over: Partial<Guest> = {}): Guest {
  n++;
  const id = over.guestId ?? `G${String(n).padStart(3, '0')}`;
  return {
    guestId: id,
    name: `Guest ${id}`,
    householdId: over.householdId ?? `H-${id}`,
    side: 'BRIDE',
    age: 30,
    wheelchair: false,
    mobilityLimited: false,
    incompatibleWith: [],
    rsvp: 'CONFIRMED',
    ...over,
  };
}

function req(guests: Guest[], extra: Partial<SolveRequest> = {}): SolveRequest {
  return { tables: TABLES, guests, ...extra };
}

const rules = (r: ReturnType<typeof validate>) => r.hardViolations.map((v) => v.rule);

describe('validator: clean plan', () => {
  it('reports no violations and zero soft score for a plan that satisfies everything', () => {
    const a = guest({ guestId: 'A', age: 80 }); // needs warmth -> WARM
    const b = guest({ guestId: 'B' });
    const r = validate(req([a, b]), { A: 'T1', B: 'T4' });
    expect(r.hardViolations).toEqual([]);
    expect(r.softScore).toBe(0);
  });
});

describe('H1 capacity', () => {
  it('passes at exactly capacity', () => {
    const gs = [1, 2, 3, 4].map((i) => guest({ guestId: `C${i}` }));
    const asg = Object.fromEntries(gs.map((g) => [g.guestId, 'T2']));
    expect(rules(validate(req(gs), asg))).not.toContain('H1');
  });
  it('fails one guest over capacity', () => {
    const gs = [1, 2, 3, 4, 5].map((i) => guest({ guestId: `C${i}` }));
    const asg = Object.fromEntries(gs.map((g) => [g.guestId, 'T2']));
    const r = validate(req(gs), asg);
    expect(rules(r)).toEqual(['H1']);
    expect(r.hardViolations[0]?.message).toContain('uses 5 seat units but has 4');
  });
  it('counts a wheelchair user as 2 units', () => {
    const w = guest({ guestId: 'W', wheelchair: true });
    const others = [1, 2, 3].map((i) => guest({ guestId: `O${i}` }));
    const asg: Assignment = { W: 'T3', O1: 'T3', O2: 'T3', O3: 'T3' }; // 2 + 3 = 5 > 4
    expect(rules(validate(req([w, ...others]), asg))).toEqual(['H1']);
    const asgOk: Assignment = { W: 'T3', O1: 'T3', O2: 'T3', O3: 'T2' }; // 2 + 2 = 4
    expect(rules(validate(req([w, ...others]), asgOk))).toEqual([]);
  });
  it('respects a WHEELCHAIR_UNITS config override', () => {
    const w = guest({ guestId: 'W', wheelchair: true });
    const others = [1, 2, 3].map((i) => guest({ guestId: `O${i}` }));
    const asg: Assignment = { W: 'T3', O1: 'T3', O2: 'T3', O3: 'T3' };
    expect(rules(validate(req([w, ...others], { config: { WHEELCHAIR_UNITS: 1 } }), asg))).toEqual([]);
  });
});

describe('H2 wheelchair access', () => {
  it('fails a wheelchair user at a non-accessible table', () => {
    const w = guest({ guestId: 'W', wheelchair: true });
    expect(rules(validate(req([w]), { W: 'T2' }))).toEqual(['H2']);
  });
  it('fails more wheelchair users than slots', () => {
    const w1 = guest({ guestId: 'W1', wheelchair: true });
    const w2 = guest({ guestId: 'W2', wheelchair: true });
    const r = validate(req([w1, w2]), { W1: 'T1', W2: 'T1' }); // T1 has 1 slot
    expect(rules(r)).toEqual(['H2']);
    expect(r.hardViolations[0]?.message).toContain('2 wheelchair users but 1 wheelchair slots');
  });
  it('passes within slots at an accessible table', () => {
    const w1 = guest({ guestId: 'W1', wheelchair: true });
    const w2 = guest({ guestId: 'W2', wheelchair: true });
    expect(rules(validate(req([w1, w2]), { W1: 'T3', W2: 'T3' }))).toEqual([]);
  });
});

describe('H3 incompatible guests apart', () => {
  it('fails an incompatible pair at the same table', () => {
    const a = guest({ guestId: 'A', name: 'Uncle Ramesh', incompatibleWith: ['B'] });
    const b = guest({ guestId: 'B', name: 'Uncle Suresh', incompatibleWith: ['A'] });
    const r = validate(req([a, b]), { A: 'T4', B: 'T4' });
    expect(rules(r)).toEqual(['H3']);
    expect(r.hardViolations[0]?.message).toBe("H3 Incompatible guests apart: Uncle Ramesh and Uncle Suresh can't share a table (Table 4)");
  });
  it('treats a one-sided incompatibility as symmetric', () => {
    const a = guest({ guestId: 'A' });
    const b = guest({ guestId: 'B', incompatibleWith: ['A'] });
    expect(rules(validate(req([a, b]), { A: 'T4', B: 'T4' }))).toEqual(['H3']);
  });
  it('passes when the pair sits at different tables', () => {
    const a = guest({ guestId: 'A', incompatibleWith: ['B'] });
    const b = guest({ guestId: 'B' });
    expect(rules(validate(req([a, b]), { A: 'T4', B: 'T3' }))).toEqual([]);
  });
  it('ignores incompatibilities with unknown or unseated guests', () => {
    const a = guest({ guestId: 'A', incompatibleWith: ['B', 'NOPE'] });
    const b = guest({ guestId: 'B', rsvp: 'PENDING' });
    expect(rules(validate(req([a, b]), { A: 'T4' }))).toEqual([]);
  });
});

describe('H4 households together', () => {
  it('fails a household that fits one table but is split', () => {
    const a = guest({ guestId: 'A', householdId: 'H1' });
    const b = guest({ guestId: 'B', householdId: 'H1' });
    const r = validate(req([a, b]), { A: 'T4', B: 'T2' });
    expect(rules(r)).toEqual(['H4']);
  });
  it('passes a household together', () => {
    const a = guest({ guestId: 'A', householdId: 'H1' });
    const b = guest({ guestId: 'B', householdId: 'H1' });
    expect(rules(validate(req([a, b]), { A: 'T4', B: 'T4' }))).toEqual([]);
  });
  it('allows an oversize household (7 > largest table 6) to split into the fewest tables (2)', () => {
    const hh = [1, 2, 3, 4, 5, 6, 7].map((i) => guest({ guestId: `X${i}`, householdId: 'BIG' }));
    const two: Assignment = { X1: 'T4', X2: 'T4', X3: 'T4', X4: 'T4', X5: 'T4', X6: 'T2', X7: 'T2' };
    expect(rules(validate(req(hh), two))).toEqual([]);
    const three: Assignment = { X1: 'T4', X2: 'T4', X3: 'T4', X4: 'T4', X5: 'T2', X6: 'T2', X7: 'T1' };
    const r = validate(req(hh), three);
    expect(rules(r)).toEqual(['H4']);
    expect(r.hardViolations[0]?.message).toContain('uses 3 tables; the fewest possible is 2');
  });
  it('a household with an internal incompatible pair: together breaks H3, split in 2 passes, split in 3 breaks H4', () => {
    const a = guest({ guestId: 'A', householdId: 'J', incompatibleWith: ['B'] });
    const b = guest({ guestId: 'B', householdId: 'J' });
    const c = guest({ guestId: 'C', householdId: 'J' });
    expect(rules(validate(req([a, b, c]), { A: 'T4', B: 'T4', C: 'T4' }))).toEqual(['H3']);
    expect(rules(validate(req([a, b, c]), { A: 'T4', B: 'T2', C: 'T4' }))).toEqual([]);
    expect(rules(validate(req([a, b, c]), { A: 'T4', B: 'T2', C: 'T1' }))).toEqual(['H4']);
  });
});

describe('H5 everyone seated once', () => {
  it('fails a confirmed guest who is not seated', () => {
    const a = guest({ guestId: 'A' });
    expect(rules(validate(req([a]), {}))).toEqual(['H5']);
  });
  it('fails a PENDING or DECLINED guest who is seated', () => {
    const p = guest({ guestId: 'P', rsvp: 'PENDING' });
    const d = guest({ guestId: 'D', rsvp: 'DECLINED' });
    expect(rules(validate(req([p, d]), { P: 'T4', D: 'T4' }))).toEqual(['H5', 'H5']);
  });
  it('fails an unknown table or unknown guest in the assignment', () => {
    const a = guest({ guestId: 'A' });
    expect(rules(validate(req([a]), { A: 'T99' }))).toEqual(['H5']);
    expect(rules(validate(req([a]), { A: 'T4', GHOST: 'T4' }))).toEqual(['H5']);
  });
  it('fails a guest listed twice in the input', () => {
    const a = guest({ guestId: 'A' });
    expect(rules(validate(req([a, { ...a }]), { A: 'T4' }))).toEqual(['H5']);
  });
  it('flags all 400 confirmed OFFICIAL-400 guests when nothing is seated', () => {
    const f = loadOfficial400();
    const r = validate({ tables: f.tables, guests: f.guests }, {});
    expect(r.hardViolations.length).toBe(400);
    expect(new Set(rules(r))).toEqual(new Set(['H5']));
  });
});

describe('H6 pins respected', () => {
  it('passes a guest at their pinned table', () => {
    const a = guest({ guestId: 'A', pinnedTableId: 'T4' });
    expect(rules(validate(req([a]), { A: 'T4' }))).toEqual([]);
  });
  it('fails a guest seated away from their pin', () => {
    const a = guest({ guestId: 'A', pinnedTableId: 'T4' });
    expect(rules(validate(req([a]), { A: 'T2' }))).toEqual(['H6']);
  });
  it('fails a pin to an unknown table', () => {
    const a = guest({ guestId: 'A', pinnedTableId: 'T99' });
    expect(rules(validate(req([a]), { A: 'T2' }))).toEqual(['H6']);
  });
});

describe('H7 away from the draught (and needsWarmth derivation §1.2)', () => {
  it('fails age 70 at a DRAUGHT table (boundary is >= 70)', () => {
    expect(rules(validate(req([guest({ guestId: 'A', age: 70 })]), { A: 'T3' }))).toEqual(['H7']);
  });
  it('passes age 69 (not grandparent, no flag) at a DRAUGHT table', () => {
    expect(rules(validate(req([guest({ guestId: 'A', age: 69 })]), { A: 'T3' }))).toEqual([]);
  });
  it('fails a grandparent under 70 at a DRAUGHT table', () => {
    expect(rules(validate(req([guest({ guestId: 'A', age: 65, role: 'GRANDPARENT' })]), { A: 'T3' }))).toEqual(['H7']);
  });
  it('fails an explicit needsWarmth flag at a DRAUGHT table', () => {
    expect(rules(validate(req([guest({ guestId: 'A', age: 40, needsWarmth: true })]), { A: 'T3' }))).toEqual(['H7']);
  });
  it('respects a WARMTH_AGE config override', () => {
    const a = guest({ guestId: 'A', age: 72 });
    expect(rules(validate(req([a], { config: { WARMTH_AGE: 75 } }), { A: 'T3' }))).toEqual([]);
  });
});

describe('soft rules (§3), exact values', () => {
  it('S1: W_WARM × priority for a needs-warmth guest not at WARM', () => {
    // age 80, mobility-limited: priority = 1 + 0.02·10 + 0.3 = 1.5 -> 15
    const a = guest({ guestId: 'A', age: 80, mobilityLimited: true });
    expect(validate(req([a]), { A: 'T4' }).breakdown.S1).toBeCloseTo(15, 10);
    expect(validate(req([a]), { A: 'T1' }).breakdown.S1).toBe(0);
  });
  it('S1: warmthPriority overrides the formula', () => {
    const a = guest({ guestId: 'A', age: 90, warmthPriority: 2 });
    expect(validate(req([a]), { A: 'T4' }).breakdown.S1).toBeCloseTo(20, 10);
  });
  it('S1: wheelchair adds 0.3 to priority', () => {
    const a = guest({ guestId: 'A', age: 70, wheelchair: true });
    expect(validate(req([a]), { A: 'T3' }).breakdown.S1).toBeCloseTo(13, 10); // H7 also fires; S1 still counted
  });
  it('S2: incompatible pair at neighbouring tables costs W_NEIGHBOUR; far apart costs 0', () => {
    const a = guest({ guestId: 'A', incompatibleWith: ['B'] });
    const b = guest({ guestId: 'B' });
    expect(validate(req([a, b]), { A: 'T1', B: 'T2' }).breakdown.S2).toBe(3); // distance 1
    expect(validate(req([a, b]), { A: 'T1', B: 'T3' }).breakdown.S2).toBe(0); // distance 3
    expect(validate(req([a, b]), { A: 'T1', B: 'T4' }).breakdown.S2).toBe(0); // distance 2
  });
  it('S3: mobility-limited (not wheelchair) at a non-accessible table costs W_ACCESS', () => {
    const a = guest({ guestId: 'A', mobilityLimited: true });
    expect(validate(req([a]), { A: 'T2' }).breakdown.S3).toBe(4);
    expect(validate(req([a]), { A: 'T1' }).breakdown.S3).toBe(0);
  });
  it('S5: W_MOVE per moved guest, doubled for needs-warmth or wheelchair; 0 without previous', () => {
    const a = guest({ guestId: 'A' });
    const e = guest({ guestId: 'E', age: 75 });
    const w = guest({ guestId: 'W', wheelchair: true });
    const fresh = guest({ guestId: 'F' });
    const previous: Assignment = { A: 'T2', E: 'T4', W: 'T1' };
    const asg: Assignment = { A: 'T4', E: 'T1', W: 'T3', F: 'T4' };
    expect(validate(req([a, e, w, fresh], { previous }), asg).breakdown.S5).toBe(6 + 12 + 12);
    expect(validate(req([a, e, w, fresh]), asg).breakdown.S5).toBe(0);
  });
  it('S6: W_SPLIT per extra table a household spans', () => {
    const hh = [1, 2, 3, 4, 5, 6, 7].map((i) => guest({ guestId: `X${i}`, householdId: 'BIG' }));
    const two: Assignment = { X1: 'T4', X2: 'T4', X3: 'T4', X4: 'T4', X5: 'T4', X6: 'T2', X7: 'T2' };
    expect(validate(req(hh), two).breakdown.S6).toBe(8);
  });
  it('softScore is the sum of the breakdown', () => {
    const a = guest({ guestId: 'A', age: 80, mobilityLimited: true, incompatibleWith: ['B'] });
    const b = guest({ guestId: 'B' });
    const r = validate(req([a, b]), { A: 'T2', B: 'T1' });
    const sum = r.breakdown.S1 + r.breakdown.S2 + r.breakdown.S3 + r.breakdown.S5 + r.breakdown.S6;
    expect(r.softScore).toBeCloseTo(sum, 10);
    expect(r.softScore).toBeCloseTo(15 + 3 + 4, 10);
  });
});

describe('determinism', () => {
  it('gives identical output for shuffled input order', () => {
    const gs = [
      guest({ guestId: 'A', incompatibleWith: ['B'] }),
      guest({ guestId: 'B' }),
      guest({ guestId: 'C', wheelchair: true }),
      guest({ guestId: 'D', age: 75 }),
      guest({ guestId: 'E' }),
    ];
    // T2: A(1) + B(1) + C(wheelchair, 2) + E(1) = 5 > 4 -> H1; C at non-accessible -> H2; A+B -> H3; D draught -> H7
    const asg: Assignment = { A: 'T2', B: 'T2', C: 'T2', D: 'T3', E: 'T2' };
    const r1 = validate(req(gs), asg);
    const r2 = validate({ tables: TABLES.slice().reverse(), guests: gs.slice().reverse() }, asg);
    expect(JSON.stringify(r2)).toBe(JSON.stringify(r1));
    expect(rules(r1).sort()).toEqual(['H1', 'H2', 'H3', 'H7']);
  });
});
