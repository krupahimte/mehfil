// What the family hands to the venue (DECISION #63, gap "output"): the APPROVED plan table by table, an A–Z guest
// index for escort cards, and the same as CSV. Pure functions; the print page and the download share them.
import type { Assignment, Guest, VenueTable } from './seating';
import { needsWarmth } from './rules';
import { seatsByTable } from './seats';

export interface PrintTable {
  table: VenueTable;
  guests: Guest[];
}

export interface IndexRow {
  name: string;
  table: string;
}

const SIDE: Record<Guest['side'], string> = { BRIDE: 'Bride', GROOM: 'Groom', BOTH: 'Both' };
const ZONE: Record<VenueTable['zone'], string> = { WARM: 'By the heaters', STANDARD: 'Middle', DRAUGHT: 'By the entrance' };

/** Tables in hall order with who sits there; empty tables are left out (the venue only lays the ones in use). */
export function tablesInUse(tables: readonly VenueTable[], guests: readonly Guest[], assignment: Assignment): PrintTable[] {
  const by = seatsByTable(assignment, guests, tables);
  return tables.map((table) => ({ table, guests: by.get(table.tableId) ?? [] })).filter((t) => t.guests.length > 0);
}

/** Everyone seated, A–Z by name (then by id, so two people with one name keep a fixed order). */
export function guestIndex(tables: readonly VenueTable[], guests: readonly Guest[], assignment: Assignment): IndexRow[] {
  const label = new Map(tables.map((t) => [t.tableId, t.label]));
  return guests
    .filter((g) => assignment[g.guestId])
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || a.guestId.localeCompare(b.guestId))
    .map((g) => ({ name: g.name, table: label.get(assignment[g.guestId]!) ?? assignment[g.guestId]! }));
}

/** RFC 4180: quote a field that holds a comma, quote or line break; double any quote. */
const cell = (v: string | number | undefined) => {
  const s = v === undefined ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** One row per seated guest, in table order. Opens in Excel / Google Sheets. */
export function planCsv(tables: readonly VenueTable[], guests: readonly Guest[], assignment: Assignment): string {
  const head = ['Table', 'Guest', 'Household', 'Side', 'Age', 'Wheelchair', 'Needs warmth', 'Area', 'Step-free table'];
  const rows = tablesInUse(tables, guests, assignment).flatMap(({ table, guests: gs }) =>
    gs.map((g) => [table.label, g.name, g.householdId, SIDE[g.side], g.age, g.wheelchair ? 'yes' : '', needsWarmth(g) ? 'yes' : '', ZONE[table.zone], table.accessible ? 'yes' : '']),
  );
  return [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

export const ZONE_PRINT = ZONE;
