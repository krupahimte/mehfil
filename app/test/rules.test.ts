// DECISION #55: the full-sentence rule checklist must tell the truth about the plan on screen. Pass/fail comes from the
// real validator; these tests check that the names, table labels and counts in the sentences match the assignment.
// The solver is imported here (Node only) to get a real plan for OFFICIAL-400; it never reaches the browser bundle
// (test/bundle.test.ts).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { solve } from '../../shared/seating/src/index.js';
import { checklist, MAX_NAMED, MAX_SPLIT_NAMED, type RuleLine, tradeoffs, warmFacts } from '../src/lib/rules';
import { validate, type Assignment, type Guest, type HardRuleId, type VenueTable } from '../src/lib/seating';

const fixture = JSON.parse(readFileSync(new URL('../../shared/seating/fixtures/official-400.json', import.meta.url), 'utf8')) as { tables: VenueTable[]; guests: Guest[] };

const line = (rules: RuleLine[], id: HardRuleId) => rules.find((r) => r.id === id)!;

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

const run = (tables: VenueTable[], guests: Guest[], assignment: Assignment) => {
  const v = validate({ tables, guests }, assignment);
  return { v, rules: checklist(tables, guests, assignment, v.hardViolations) };
};

describe('checklist on the real OFFICIAL-400 plan', () => {
  const result = solve({ tables: fixture.tables, guests: fixture.guests });
  const assignment = result.assignment!;
  const { v, rules } = run(fixture.tables, fixture.guests, assignment);
  const labelOf = new Map(fixture.tables.map((t) => [t.tableId, t.label]));
  const tableOf = (name: string) => labelOf.get(assignment[fixture.guests.find((g) => g.name === name)!.guestId]!)!;

  it('every rule is met, and only the validator says so', () => {
    expect(result.status).toBe('OK');
    expect(v.hardViolations).toEqual([]);
    expect(rules.map((r) => r.ok)).toEqual([true, true, true, true, true, true, true]);
  });

  it('names all 5 keep-apart pairs with their real, different tables', () => {
    const h3 = line(rules, 'H3');
    expect(h3.sentence).toBe('Kept at different tables, as the family asked:');
    expect(h3.items).toHaveLength(5);
    const ramesh = h3.items.find((i) => i.includes('Ramesh Verma'))!;
    expect(ramesh).toContain(`Ramesh Verma (${tableOf('Ramesh Verma')})`);
    expect(ramesh).toContain(`Suresh Verma (${tableOf('Suresh Verma')})`);
    expect(tableOf('Ramesh Verma')).not.toBe(tableOf('Suresh Verma'));
    expect(h3.tag).toBe('keep-apart rule');
  });

  it('names the 6 wheelchair users at their tables, and counts the rest', () => {
    const h2 = line(rules, 'H2');
    expect(h2.sentence).toBe('All 6 wheelchair users sit at step-free tables:');
    const wheel = fixture.guests.filter((g) => g.rsvp === 'CONFIRMED' && g.wheelchair);
    expect(h2.items).toEqual(wheel.map((g) => `${g.name} (${labelOf.get(assignment[g.guestId]!)})`));
    expect(line(rules, 'H5').sentence).toBe('All 400 confirmed guests have exactly one seat.');
    expect(line(rules, 'H6').sentence).toBe('No family has pinned a guest to a table.');
    expect(line(rules, 'H6').items).toEqual([]);
  });

  it('says why each split household is split, from the data', () => {
    const items = line(rules, 'H4').items;
    expect(line(rules, 'H4').sentence).toMatch(/^\d+ households sit at one table\. Split across the fewest tables possible:$/);
    const joshi = items.find((i) => i.includes('Joshi'));
    expect(joshi).toMatch(/to keep (Anil Joshi and Vinod Joshi|Vinod Joshi and Anil Joshi) apart$/);
    expect(items.some((i) => i.endsWith('too big for one table'))).toBe(true);
    expect(items.every((i) => !i.endsWith(' tables'))).toBe(true);
  });

  it('H1 counts the tables actually in use', () => {
    const used = new Set(Object.values(assignment)).size;
    expect(line(rules, 'H1').sentence).toBe(`Every table has enough chairs: ${used} tables in use, none over capacity.`);
  });
});

describe('trade-off card sentences (DECISION #58)', () => {
  it('on the real OFFICIAL-400 plan: the warmth trade-off and the two split households, with reasons', () => {
    const assignment = solve({ tables: fixture.tables, guests: fixture.guests }).assignment!;
    const t = tradeoffs(fixture.tables, fixture.guests, assignment);
    const facts = warmFacts(fixture.tables, fixture.guests, assignment);
    expect(facts.overflow.length).toBeGreaterThan(0);
    expect(t.warm).toBe(`${facts.overflow.length} of the 96 guests who need warmth sit at standard tables, all away from the entrance: there are only 80 warm seats.`);
    expect(t.split).toMatch(/^2 households are split across tables: /);
    expect(t.split).toMatch(/the Joshi household \(6 people\) across 2 tables, to keep (Anil Joshi and Vinod Joshi|Vinod Joshi and Anil Joshi) apart/);
    expect(t.split).toContain('the Agarwal household (12 people) across 2 tables, too big for one table');
    console.log(`[trade-offs] ${t.warm} | ${t.split}`);
  });

  it('nothing given up → both null', () => {
    const tables = [table(1, 4, { zone: 'WARM' })];
    const guests = [guest('G1', 'Kamala Rao', 'H1', { age: 82 }), guest('G2', 'Ravi Rao', 'H1')];
    expect(tradeoffs(tables, guests, { G1: 'T01', G2: 'T01' })).toEqual({ warm: null, split: null });
  });

  it('one guest away from the warm tables, no shortage of warm seats → singular, no "only N warm seats"', () => {
    const tables = [table(1, 2, { zone: 'WARM' }), table(2, 4)];
    const guests = [guest('G1', 'Kamala Rao', 'H1', { age: 82 }), guest('G2', 'Ravi Rao', 'H1'), guest('G3', 'Asha Rao', 'H1')];
    const t = tradeoffs(tables, guests, { G1: 'T02', G2: 'T02', G3: 'T02' });
    expect(t.warm).toBe('The one guest who needs warmth sits at a standard table, away from the entrance.');
  });

  it('names at most 3 split households, then "and N more"', () => {
    const tables = [table(1, 2), table(2, 2), table(3, 2), table(4, 2), table(5, 2), table(6, 2), table(7, 2), table(8, 2)];
    const names = ['Joshi', 'Rao', 'Khan', 'Iyer'];
    const guests = names.flatMap((n, i) => [1, 2, 3].map((k) => guest(`G${i}${k}`, `P${k} ${n}`, `H${i}`)));
    const assignment = Object.fromEntries(guests.map((g, j) => [g.guestId, `T0${Math.floor(j / 3) * 2 + (j % 3 === 2 ? 2 : 1)}`]));
    const t = tradeoffs(tables, guests, assignment);
    expect(t.split).toMatch(new RegExp(`^4 households are split across tables: .*; and ${4 - MAX_SPLIT_NAMED} more\\.$`));
    expect(t.split!.split('; ').length).toBe(MAX_SPLIT_NAMED + 1);
  });
});

describe('checklist on small hand-made plans', () => {
  it('describes a household too big for one table, and a household that fits', () => {
    const tables = [table(1, 2), table(2, 2), table(3, 2)];
    const guests = [guest('G1', 'Anil Joshi', 'H1'), guest('G2', 'Meera Joshi', 'H1'), guest('G3', 'Ravi Joshi', 'H1'), guest('G4', 'Sara Khan', 'H2')];
    const { v, rules } = run(tables, guests, { G1: 'T01', G2: 'T01', G3: 'T02', G4: 'T03' });
    expect(v.hardViolations).toEqual([]);
    const h4 = line(rules, 'H4');
    expect(h4.sentence).toBe('1 household sits at one table. Split across the fewest tables possible:');
    expect(h4.items).toEqual(['the Joshi household (3 people) across 2 tables, too big for one table']);
  });

  it('gives a keep-apart pair inside a household as the reason it is split', () => {
    const tables = [table(1, 10), table(2, 10)];
    const guests = [
      guest('G1', 'Anil Joshi', 'H1', { incompatibleWith: ['G2'] }),
      guest('G2', 'Vinod Joshi', 'H1', { incompatibleWith: ['G1'] }),
      guest('G3', 'Meera Joshi', 'H1'),
    ];
    const { v, rules } = run(tables, guests, { G1: 'T01', G2: 'T02', G3: 'T01' });
    expect(v.hardViolations).toEqual([]);
    const h4 = line(rules, 'H4');
    expect(h4.sentence).toBe('The one household is split, across the fewest tables possible:');
    expect(h4.items).toEqual(['the Joshi household (3 people) across 2 tables, to keep Anil Joshi and Vinod Joshi apart']);
  });

  it('a broken rule says so and shows the validator’s own message', () => {
    const tables = [table(1, 4), table(2, 4)];
    const guests = [guest('G1', 'Ramesh Verma', 'H1', { incompatibleWith: ['G2'] }), guest('G2', 'Suresh Verma', 'H2', { incompatibleWith: ['G1'] })];
    const { v, rules } = run(tables, guests, { G1: 'T01', G2: 'T01' });
    const h3 = line(rules, 'H3');
    expect(h3.ok).toBe(false);
    expect(h3.sentence).toBe('This plan breaks the keep-apart rule.');
    expect(h3.items).toEqual(v.hardViolations.filter((x) => x.rule === 'H3').map((x) => x.message));
    expect(h3.items.length).toBeGreaterThan(0);
    expect(line(rules, 'H1').ok).toBe(true);
  });

  it(`lists at most ${MAX_NAMED} names, then "and N more"`, () => {
    const tables = [table(1, 12)];
    const guests = Array.from({ length: 10 }, (_, i) => guest(`G${i + 10}`, `Guest ${i + 10}`, `H${i}`, { pinnedTableId: 'T01' }));
    const assignment = Object.fromEntries(guests.map((g) => [g.guestId, 'T01']));
    const { v, rules } = run(tables, guests, assignment);
    expect(v.hardViolations).toEqual([]);
    const h6 = line(rules, 'H6');
    expect(h6.sentence).toBe('All 10 pinned guests sit at the table the family chose:');
    expect(h6.items).toHaveLength(MAX_NAMED + 1);
    expect(h6.items[0]).toBe('Guest 10 (Table 1)');
    expect(h6.items[MAX_NAMED]).toBe('and 2 more');
  });

  it('uses singular sentences for one guest, and plain sentences when nothing applies', () => {
    const tables = [table(1, 4, { accessible: true, wheelchairSlots: 1, zone: 'WARM' })];
    const guests = [guest('G1', 'Kamala Rao', 'H1', { age: 82, wheelchair: true })];
    const { v, rules } = run(tables, guests, { G1: 'T01' });
    expect(v.hardViolations).toEqual([]);
    expect(line(rules, 'H1').sentence).toBe('Every table has enough chairs: 1 table in use, none over capacity.');
    expect(line(rules, 'H2').sentence).toBe('The one wheelchair user sits at a step-free table:');
    expect(line(rules, 'H3').sentence).toBe('Nobody has asked to be kept apart.');
    expect(line(rules, 'H4').sentence).toBe('The one household sits together at one table.');
    expect(line(rules, 'H5').sentence).toBe('The one confirmed guest has exactly one seat.');
    expect(line(rules, 'H7').sentence).toBe('The one guest who needs warmth is not at a draughty table.');
  });
});
