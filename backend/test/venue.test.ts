// DECISION #57: hall sizes on /new. Pure tests (no database): every generated hall has the promised shape, and the
// real solver seats a real guest list in it with the independent validator finding 0 broken rules.
import { describe, expect, it } from 'vitest';
import { loadOfficial400 } from '../../shared/seating/fixtures/generate.js';
import { DEFAULT_HALL, emptyHallPlan, HALL_TABLES, type HallSize, hallTables, ROW_LENGTH } from '../src/lib/venue.js';
import { DEFAULT_CONFIG, type Guest, solve, validate, type VenueTable } from '../src/lib/seating.js';

const official = loadOfficial400();
const units = (g: Guest) => (g.rsvp !== 'CONFIRMED' ? 0 : g.wheelchair ? DEFAULT_CONFIG.WHEELCHAIR_UNITS : 1);

/** Whole OFFICIAL-400 households, in order, until the next one would pass 80% of the hall; keep-apart links to guests
 *  left out are dropped (they are not at this wedding). */
function guestsFor(tables: readonly VenueTable[]): Guest[] {
  const budget = Math.floor(0.8 * tables.reduce((s, t) => s + t.seatUnits, 0));
  const households = new Map<string, Guest[]>();
  for (const g of official.guests) households.set(g.householdId, [...(households.get(g.householdId) ?? []), g]);
  const picked: Guest[] = [];
  let used = 0;
  for (const members of households.values()) {
    const need = members.reduce((s, g) => s + units(g), 0);
    if (used + need > budget) continue;
    used += need;
    picked.push(...members);
  }
  const ids = new Set(picked.map((g) => g.guestId));
  return picked.map((g) => ({ ...g, incompatibleWith: g.incompatibleWith.filter((o) => ids.has(o)) }));
}

const SIZES: [string, HallSize][] = [
  ['Small 30/10', { tableCount: 30, seatsPerTable: 10 }],
  ['Large 60/10', { tableCount: 60, seatsPerTable: 10 }],
  ['Grand 80/10', { tableCount: 80, seatsPerTable: 10 }],
  ['custom 45/12', { tableCount: 45, seatsPerTable: 12 }],
  ['custom 100/16 (slider maximum)', { tableCount: 100, seatsPerTable: 16 }],
  ['custom 10/6 (slider minimum)', { tableCount: 10, seatsPerTable: 6 }],
];

describe('hallTables', () => {
  it('Medium (42/10) is exactly the demo hall, so OFFICIAL-400 and the Patil wedding are unchanged', () => {
    expect(DEFAULT_HALL).toEqual({ tableCount: 42, seatsPerTable: 10 });
    expect(hallTables(DEFAULT_HALL)).toEqual(HALL_TABLES);
    expect(hallTables(DEFAULT_HALL)).toEqual(official.tables);
    expect(hallTables(DEFAULT_HALL)).not.toBe(HALL_TABLES); // a copy, so a caller can't change the shared hall
  });

  for (const [name, size] of SIZES) {
    it(`${name}: the promised shape`, () => {
      const tables = hallTables(size);
      const rows = Math.ceil(size.tableCount / ROW_LENGTH);
      expect(tables).toHaveLength(size.tableCount);
      expect(tables.every((t) => t.seatUnits === size.seatsPerTable)).toBe(true);

      // ids unique, and their string order is the table order (the canonical sort key)
      const ids = tables.map((t) => t.tableId);
      expect(new Set(ids).size).toBe(ids.length);
      expect([...ids].sort()).toEqual(ids);
      expect(tables.map((t) => t.label)).toEqual(tables.map((_, i) => `Table ${i + 1}`));

      expect(tables[0]).toMatchObject({ label: 'Table 1', zone: 'WARM', accessible: true, wheelchairSlots: 2 });
      for (const t of tables) {
        expect(t.zone).toBe(t.y === 0 ? 'WARM' : t.y === rows - 1 ? 'DRAUGHT' : 'STANDARD');
        const rowLength = tables.filter((o) => o.y === t.y).length;
        expect(t.accessible).toBe(t.x === 0 || t.x === rowLength - 1);
        expect(t.wheelchairSlots).toBe(t.accessible ? 2 : 0);
      }
      // the empty first plan a new wedding starts with is valid in this hall
      expect(emptyHallPlan('W-TEST', 'u', '2026-12-20T00:00:00.000Z', tables)).toMatchObject({ status: 'APPROVED', assignment: {}, planVersion: '000001' });
    });

    it(`${name}: the real solver seats a real guest list, 0 broken rules`, () => {
      const tables = hallTables(size);
      const guests = guestsFor(tables);
      const confirmed = guests.filter((g) => g.rsvp === 'CONFIRMED');
      expect(confirmed.length).toBeGreaterThan(0);

      const result = solve({ tables, guests });
      expect(result.status).toBe('OK');
      const check = validate({ tables, guests }, result.assignment!);
      expect(check.hardViolations).toEqual([]);
      expect(confirmed.every((g) => result.assignment![g.guestId])).toBe(true);
      console.log(`[hall ${name}] ${confirmed.length} confirmed guests in ${new Set(guests.map((g) => g.householdId)).size} households, seated in ${result.stats.ms} ms, comfort ${check.softScore.toFixed(1)}`);
    });
  }
});
