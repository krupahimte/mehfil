// T17: explanation truthfulness (SEATING_SOLVER_SPEC.md §8, §9.2).
// Every explanation line is treated as a claim and re-checked against the plan with this test's
// own facts; the contention summary's numbers must match independent counts.
import { describe, expect, it } from 'vitest';
import { solve } from '../src/index.js';
import { validate } from '../src/validator.js';
import type { Assignment, Guest, SolveRequest, SolveResult } from '../src/types.js';
import { loadLateRsvp, loadOfficial400 } from '../fixtures/generate.js';

const f = loadOfficial400();
const late = loadLateRsvp();
const needsWarmth = (g: Guest) => g.needsWarmth === true || g.role === 'GRANDPARENT' || (g.age ?? 0) >= 70;

function checkExplanations(req: SolveRequest, r: SolveResult) {
  const tableById = new Map(req.tables.map((t) => [t.tableId, t]));
  const labelToId = new Map(req.tables.map((t) => [t.label, t.tableId]));
  const asg = r.assignment as Assignment;
  const guests = req.guests.filter((g) => g.rsvp === 'CONFIRMED');
  const byId = new Map(guests.map((g) => [g.guestId, g]));
  const byName = new Map(guests.map((g) => [g.name, g]));
  const incompatible = (a: Guest, b: Guest) => a.incompatibleWith.includes(b.guestId) || b.incompatibleWith.includes(a.guestId);
  const overflowIds = new Set(r.contention.overflow.map((o) => o.guestId));
  const moved = new Map((r.diff ?? []).map((d) => [d.guestId, d]));
  let lines = 0;

  expect(Object.keys(r.explanations).sort()).toEqual(guests.map((g) => g.guestId).sort());

  for (const [gid, ex] of Object.entries(r.explanations)) {
    const g = byId.get(gid)!;
    const t = tableById.get(asg[gid]!)!;
    const say = (claim: string, ok: boolean) => expect(ok, `${g.name}: "${claim}"`).toBe(true);

    for (const line of ex) {
      lines++;
      let mt: RegExpMatchArray | null;
      if ((mt = line.match(/^At (.+) \((warm zone, near heater|standard zone|draught zone, by the entrance)\)$/))) {
        say(line, labelToId.get(mt[1]!) === t.tableId);
        const zone = { 'warm zone, near heater': 'WARM', 'standard zone': 'STANDARD', 'draught zone, by the entrance': 'DRAUGHT' }[mt[2]!];
        say(line, zone === t.zone);
      } else if (line === 'Away from the entrance draught (H7)') {
        say(line, needsWarmth(g) && t.zone !== 'DRAUGHT');
      } else if (line === 'Accessible table with wheelchair space (H2)') {
        say(line, g.wheelchair && t.accessible && t.wheelchairSlots > 0);
      } else if (line === 'Accessible table for reduced mobility (S3)') {
        say(line, g.mobilityLimited && !g.wheelchair && t.accessible);
      } else if (line === 'No accessible seat was available for reduced mobility (S3 penalty applied)') {
        say(line, g.mobilityLimited && !g.wheelchair && !t.accessible);
      } else if (line === 'Pinned here by the family (H6)') {
        say(line, g.pinnedTableId === t.tableId);
      } else if ((mt = line.match(/^Seated apart from (.+) \(H3\); tables are ([\d.]+) apart \((S2 satisfied|neighbouring: S2 penalty applied)\)$/))) {
        const o = byName.get(mt[1]!)!;
        const ot = tableById.get(asg[o.guestId]!)!;
        const d = Math.hypot(t.x - ot.x, t.y - ot.y);
        say(line, incompatible(g, o) && ot.tableId !== t.tableId);
        say(line, Math.abs(Number(mt[2]) - Math.round(d * 10) / 10) < 1e-9);
        say(line, (mt[3] === 'S2 satisfied') === d > 1.5);
      } else if ((mt = line.match(/^With household (.+) \(H4\)$/))) {
        const members = guests.filter((x) => x.householdId === g.householdId);
        say(line, members.length > 1 && new Set(members.map((x) => asg[x.guestId])).size === 1);
        say(line, members[0]!.name.endsWith(mt[1]!));
      } else if ((mt = line.match(/^Household (.+) is split across (\d+) tables because (.+) \(H4, S6\)$/))) {
        const members = guests.filter((x) => x.householdId === g.householdId);
        say(line, new Set(members.map((x) => asg[x.guestId])).size === Number(mt[2]));
        say(line, r.warnings.some((w) => w.householdId === g.householdId && w.check === 'P6'));
      } else if (line.startsWith('Not at a warm table: ')) {
        say(line, needsWarmth(g) && t.zone !== 'WARM' && overflowIds.has(gid));
        say(line, line.includes(`away from the draught at ${t.label}`) || line.includes(`seat at ${t.label}`));
      } else if ((mt = line.match(/^Moved from (.+?): (.+)$/))) {
        const mv = moved.get(gid);
        say(line, mv !== undefined && labelToId.get(mt[1]!) === mv.from && mv.to === t.tableId && req.previous?.[gid] === mv.from);
      } else {
        throw new Error(`${g.name}: unrecognised explanation line "${line}" (every line must be a checkable claim)`);
      }
    }

    // Completeness: facts that must be explained.
    if (needsWarmth(g)) expect(ex).toContain('Away from the entrance draught (H7)');
    if (g.wheelchair) expect(ex).toContain('Accessible table with wheelchair space (H2)');
    if (overflowIds.has(gid)) expect(ex.some((l) => l.startsWith('Not at a warm table: '))).toBe(true);
    if (moved.has(gid)) expect(ex.some((l) => l.startsWith('Moved from '))).toBe(true);
  }

  // Contention summary numbers vs independent counts.
  const warmUnits = req.tables.filter((t) => t.zone === 'WARM').reduce((n, t) => n + t.seatUnits, 0);
  const warm = guests.filter(needsWarmth);
  const k = warm.filter((g) => tableById.get(asg[g.guestId]!)!.zone === 'WARM').length;
  const m = warm.length - k;
  const s = r.contention.summary ?? '';
  expect(s).toContain(`${warmUnits} warm seats; ${warm.length} guests need warmth.`);
  expect(s).toContain(`${k} guests needing warmth are at warm tables`);
  expect(s).toContain(`The other ${m} are at standard tables, all away from the entrance.`);
  expect(warm.filter((g) => tableById.get(asg[g.guestId]!)!.zone === 'DRAUGHT')).toEqual([]);
  expect(validate(req, asg).hardViolations).toEqual([]);
  return { lines, summary: s };
}

describe('T17 explanation truthfulness', () => {
  it('neighbouring incompatible pair: the S2 penalty wording is checked (forced by a 2-table venue)', () => {
    // Two adjacent tables (distance 1) of 2 units; two incompatible couples must take one each.
    const req: SolveRequest = {
      tables: [
        { tableId: 'T1', label: 'Table 1', seatUnits: 2, zone: 'STANDARD', accessible: false, wheelchairSlots: 0, x: 0, y: 0 },
        { tableId: 'T2', label: 'Table 2', seatUnits: 2, zone: 'STANDARD', accessible: false, wheelchairSlots: 0, x: 1, y: 0 },
      ],
      guests: [
        { guestId: 'A1', name: 'Asha Rao', householdId: 'HA', side: 'BRIDE', age: 40, wheelchair: false, mobilityLimited: false, incompatibleWith: ['B1'], rsvp: 'CONFIRMED' },
        { guestId: 'A2', name: 'Vik Rao', householdId: 'HA', side: 'BRIDE', age: 42, wheelchair: false, mobilityLimited: false, incompatibleWith: [], rsvp: 'CONFIRMED' },
        { guestId: 'B1', name: 'Mira Sen', householdId: 'HB', side: 'GROOM', age: 39, wheelchair: false, mobilityLimited: false, incompatibleWith: [], rsvp: 'CONFIRMED' },
        { guestId: 'B2', name: 'Dev Sen', householdId: 'HB', side: 'GROOM', age: 41, wheelchair: false, mobilityLimited: false, incompatibleWith: [], rsvp: 'CONFIRMED' },
      ],
    };
    const r = solve(req);
    expect(r.status).toBe('OK');
    checkExplanations(req, r);
    expect(r.explanations.A1).toContain('Seated apart from Mira Sen (H3); tables are 1 apart (neighbouring: S2 penalty applied)');
  });

  it('full solve (OFFICIAL-400): every line matches the plan; summary numbers match', () => {
    const req = { tables: f.tables, guests: f.guests };
    const r = solve(req);
    const { lines, summary } = checkExplanations(req, r);
    console.log(`[T17] full solve: ${lines} explanation lines checked. Summary: ${summary}`);
    const rid = f.meta.key.uncleRameshId!;
    console.log(`[T17] Uncle Ramesh: ${r.explanations[rid]!.join(' · ')}`);
  });

  it('re-solve (Mehta late RSVP): every line matches, including "Moved from" lines', () => {
    const approved = solve({ tables: f.tables, guests: f.guests }).assignment!;
    const req = { tables: f.tables, guests: [...f.guests, ...late.guests], previous: approved };
    const r = solve(req);
    const { lines } = checkExplanations(req, r);
    const dadaji = late.meta.key.dadajiId!;
    console.log(`[T17] re-solve: ${lines} lines checked. Dadaji: ${r.explanations[dadaji]!.join(' · ')}`);
    const firstMoved = r.diff?.[0]?.guestId;
    if (firstMoved) console.log(`[T17] moved guest ${firstMoved}: ${r.explanations[firstMoved]!.join(' · ')}`);
  });
});
