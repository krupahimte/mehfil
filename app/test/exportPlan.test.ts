// DECISION #63 (gap "output"): the printed plan and CSV must list exactly the seated guests, each once, at the table
// the plan gives them. Checked on a real solve of the 400-guest fixture, plus the CSV quoting rules on made-up names.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { solve } from '../../shared/seating/src/index.js';
import { guestIndex, planCsv, tablesInUse } from '../src/lib/exportPlan';
import type { Guest, VenueTable } from '../src/lib/seating';

const load = <T,>(name: string) => JSON.parse(readFileSync(new URL(`../../shared/seating/fixtures/${name}`, import.meta.url), 'utf8')) as T;

describe('the plan for the venue', () => {
  const f = load<{ tables: VenueTable[]; guests: Guest[] }>('official-400.json');
  const assignment = solve({ tables: f.tables, guests: f.guests }).assignment!;
  const seated = Object.keys(assignment).length;

  it('by table: every seated guest exactly once, at their table, and no empty tables', () => {
    const tables = tablesInUse(f.tables, f.guests, assignment);
    const listed = tables.flatMap((t) => t.guests.map((g) => [g.guestId, t.table.tableId] as const));
    expect(listed.length).toBe(seated);
    expect(new Set(listed.map(([id]) => id)).size).toBe(seated);
    for (const [id, tid] of listed) expect(assignment[id]).toBe(tid);
    expect(tables.every((t) => t.guests.length > 0)).toBe(true);
    // hall order, as the venue numbers them
    expect(tables.map((t) => t.table.tableId)).toEqual([...tables.map((t) => t.table.tableId)].sort());
  });

  it('the A–Z index: every seated guest once, sorted by name, with their table label', () => {
    const idx = guestIndex(f.tables, f.guests, assignment);
    expect(idx.length).toBe(seated);
    for (let i = 1; i < idx.length; i++) expect(idx[i - 1]!.name.localeCompare(idx[i]!.name, 'en', { sensitivity: 'base' })).toBeLessThanOrEqual(0);
    const label = new Map(f.tables.map((t) => [t.tableId, t.label]));
    const byName = new Map(f.guests.map((g) => [g.name, g.guestId]));
    const sample = idx[0]!;
    expect(sample.table).toBe(label.get(assignment[byName.get(sample.name)!]!));
  });

  it('CSV: a header and one row per seated guest', () => {
    const lines = planCsv(f.tables, f.guests, assignment).trimEnd().split('\r\n');
    expect(lines[0]).toBe('Table,Guest,Household,Side,Age,Wheelchair,Needs warmth,Area,Step-free table');
    expect(lines.length).toBe(seated + 1);
  });

  it('CSV quoting: commas and quotes in a name survive a spreadsheet round trip', () => {
    const t: VenueTable = { tableId: 'T01', label: 'Table 1', seatUnits: 10, zone: 'WARM', accessible: true, wheelchairSlots: 2, x: 0, y: 0 };
    const g: Guest = { guestId: 'G1', name: 'Rao, "Bunty" Jr', householdId: 'H1', side: 'BRIDE', age: 72, wheelchair: true, mobilityLimited: false, incompatibleWith: [], rsvp: 'CONFIRMED' };
    const row = planCsv([t], [g], { G1: 'T01' }).split('\r\n')[1];
    expect(row).toBe('Table 1,"Rao, ""Bunty"" Jr",H1,Bride,72,yes,yes,By the heaters,yes');
  });
});
