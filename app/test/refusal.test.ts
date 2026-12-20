// DECISION #59: the snap-back toast's sentences. Every case runs the real validator on the plan after the move (as the
// page does) and checks the sentence built from its violations. The solver is used only to get the real demo plan.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { solve } from '../../shared/seating/src/index.js';
import { infeasibleLines, refusalLines } from '../src/lib/refusal';
import { type Assignment, type Guest, validate, type VenueTable } from '../src/lib/seating';
import { moveHousehold } from '../src/lib/working';

const table = (n: number, seatUnits: number, over: Partial<VenueTable> = {}): VenueTable => ({
  tableId: `T${String(n).padStart(2, '0')}`,
  label: `Table ${n}`,
  seatUnits,
  zone: 'STANDARD',
  accessible: false,
  wheelchairSlots: 0,
  x: n * 3,
  y: 0,
  ...over,
});
const guest = (id: string, name: string, householdId: string, over: Partial<Guest> = {}): Guest => ({
  guestId: id,
  name,
  householdId,
  side: 'BRIDE',
  age: 40,
  wheelchair: false,
  mobilityLimited: false,
  incompatibleWith: [],
  rsvp: 'CONFIRMED',
  ...over,
});

/** Drag `guestId`'s household to `to`, exactly as SeatingPage.onDragEnd does, and return the toast lines. */
function drag(tables: VenueTable[], guests: Guest[], before: Assignment, guestId: string, to: string) {
  const householdId = guests.find((g) => g.guestId === guestId)!.householdId;
  const existing = validate({ tables, guests }, before).hardViolations;
  const next = moveHousehold(before, guests, householdId, to);
  const violations = validate({ tables, guests }, next).hardViolations;
  return { violations, lines: refusalLines({ tables, guests, before, violations, existing, draggedGuestId: guestId, householdId, to }) };
}

describe('snap-back toast sentences', () => {
  it('the real demo: Ramesh Verma onto Suresh Verma’s table names both and the rule, then the full table', () => {
    const f = JSON.parse(readFileSync(new URL('../../shared/seating/fixtures/official-400.json', import.meta.url), 'utf8')) as { tables: VenueTable[]; guests: Guest[] };
    const plan = solve({ tables: f.tables, guests: f.guests }).assignment!;
    const ramesh = f.guests.find((g) => g.name === 'Ramesh Verma')!;
    const suresh = f.guests.find((g) => g.name === 'Suresh Verma')!;
    const to = plan[suresh.guestId]!;
    const label = f.tables.find((t) => t.tableId === to)!.label;
    const size = f.guests.filter((g) => g.householdId === ramesh.householdId && g.rsvp === 'CONFIRMED').length;
    const { violations, lines } = drag(f.tables, f.guests, plan, ramesh.guestId, to);
    expect(violations.some((v) => v.rule === 'H3')).toBe(true);
    const who = size === 1 ? 'Ramesh Verma' : "Ramesh Verma's household";
    expect(lines[0]).toBe(`Can't seat ${who} at ${label}: Ramesh Verma and Suresh Verma sit at different tables, as the family asked (keep-apart rule).`);
    console.log(`[toast] ${lines.join(' | ')}`);
  });

  it('capacity: seats free vs seats the household needs (a wheelchair counts as 2)', () => {
    const tables = [table(1, 6), table(2, 6)];
    const guests = [
      guest('G1', 'Anil Joshi', 'H1'),
      guest('G2', 'Kamla Joshi', 'H1', { wheelchair: true }),
      ...[3, 4, 5, 6, 7].map((i) => guest(`G${i}`, `Guest ${i} Rao`, `H${i}`)),
    ];
    const tables2 = [tables[0]!, { ...tables[1]!, accessible: true, wheelchairSlots: 2 }];
    const before = { G1: 'T02', G2: 'T02', G3: 'T01', G4: 'T01', G5: 'T01', G6: 'T01', G7: 'T01' };
    const { lines } = drag([{ ...tables2[0]!, accessible: true, wheelchairSlots: 2 }, tables2[1]!], guests, before, 'G1', 'T01');
    expect(lines).toEqual(["Can't seat Anil Joshi's household at Table 1: Table 1 has 1 seat free and the Joshi household needs 3 (capacity rule)."]);
  });

  it('a full table, one guest alone: "Can\'t seat <name>" and "is full"', () => {
    const tables = [table(1, 2), table(2, 2)];
    const guests = [guest('G1', 'Asha Rao', 'H1'), guest('G2', 'Ravi Khan', 'H2'), guest('G3', 'Meera Khan', 'H2')];
    const { lines } = drag(tables, guests, { G1: 'T01', G2: 'T02', G3: 'T02' }, 'G1', 'T02');
    expect(lines).toEqual(["Can't seat Asha Rao at Table 2: Table 2 is full and Asha Rao needs 1 (capacity rule)."]);
  });

  it('step-free: a wheelchair user to a table without step-free access', () => {
    const tables = [table(1, 10, { accessible: true, wheelchairSlots: 2 }), table(2, 10)];
    const guests = [guest('G1', 'Harish Mehta', 'H1', { wheelchair: true })];
    const { lines } = drag(tables, guests, { G1: 'T01' }, 'G1', 'T02');
    expect(lines).toEqual(["Can't seat Harish Mehta at Table 2: Harish Mehta uses a wheelchair and Table 2 isn't step-free (step-free rule)."]);
  });

  it('step-free: the wheelchair places are taken', () => {
    const tables = [table(1, 10, { accessible: true, wheelchairSlots: 1 }), table(2, 10, { accessible: true, wheelchairSlots: 1 })];
    const guests = [guest('G1', 'Harish Mehta', 'H1', { wheelchair: true }), guest('G2', 'Lata Rao', 'H2', { wheelchair: true })];
    const { lines } = drag(tables, guests, { G1: 'T01', G2: 'T02' }, 'G1', 'T02');
    expect(lines).toEqual(["Can't seat Harish Mehta at Table 2: Table 2 has 1 wheelchair place and it is taken (step-free rule)."]);
  });

  it('pinned: the family pinned a guest to another table', () => {
    const tables = [table(1, 10), table(2, 10)];
    const guests = [guest('G1', 'Asha Rao', 'H1', { pinnedTableId: 'T01' })];
    const { lines } = drag(tables, guests, { G1: 'T01' }, 'G1', 'T02');
    expect(lines).toEqual(["Can't seat Asha Rao at Table 2: Asha Rao is pinned to Table 1 by the family (pinned-seat rule)."]);
  });

  it('draught: everyone in the household who needs warmth is named in one sentence', () => {
    const tables = [table(1, 10, { zone: 'WARM' }), table(2, 10, { zone: 'DRAUGHT' })];
    const guests = [guest('G1', 'Kamla Mehta', 'H1', { age: 78 }), guest('G2', 'Harish Mehta', 'H1', { age: 82 }), guest('G3', 'Ravi Mehta', 'H1')];
    const { lines } = drag(tables, guests, { G1: 'T01', G2: 'T01', G3: 'T01' }, 'G3', 'T02');
    expect(lines).toEqual(["Can't seat Ravi Mehta's household at Table 2: Kamla Mehta and Harish Mehta need warmth and Table 2 is by the draughty entrance (draught rule)."]);
  });

  it('four reasons (keep-apart, capacity, step-free, draught): two in full, then "And 2 more reasons."', () => {
    const tables = [table(1, 10, { zone: 'WARM', accessible: true, wheelchairSlots: 2 }), table(2, 2, { zone: 'DRAUGHT' })];
    const guests = [
      guest('G1', 'Kamla Mehta', 'H1', { age: 80, wheelchair: true, incompatibleWith: ['G9'] }),
      guest('G2', 'Ravi Mehta', 'H1'),
      guest('G9', 'Suresh Verma', 'H9', { incompatibleWith: ['G1'] }),
    ];
    const { violations, lines } = drag(tables, guests, { G1: 'T01', G2: 'T01', G9: 'T02' }, 'G2', 'T02');
    expect(new Set(violations.map((v) => v.rule))).toEqual(new Set(['H1', 'H2', 'H3', 'H7']));
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe("Can't seat Ravi Mehta's household at Table 2: Kamla Mehta and Suresh Verma sit at different tables, as the family asked (keep-apart rule).");
    expect(lines[1]).toBe('Table 2 has 1 seat free and the Mehta household needs 3 (capacity rule).');
    expect(lines[2]).toBe('And 2 more reasons.');
  });

  it('"can’t be seated" messages name households by surname, not by id (#63)', () => {
    const known = [{ guestId: 'G1', name: 'Meera Bose', householdId: 'H-6k97eefd', side: 'BRIDE' as const, wheelchair: false, mobilityLimited: false, incompatibleWith: [], rsvp: 'CONFIRMED' as const }];
    expect(infeasibleLines([{ message: 'Pin rejected: household H-6k97eefd is pinned to non-accessible Table 20 but includes a wheelchair user (H2)' }, { message: 'Household H-other needs 12 seats' }], known)).toEqual([
      'Pin rejected: the Bose household is pinned to non-accessible Table 20 but includes a wheelchair user (H2)',
      'Household H-other needs 12 seats',
    ]);
  });
});
