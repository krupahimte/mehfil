// Chairs around a round table, as landing/seats.js draws them (Krupa's reference): 10 seat units per table, a
// wheelchair user takes 2 units drawn as one wide chair, households sit side by side.
import type { Assignment, Guest, VenueTable } from './seating';

export type SeatKind = 'guest' | 'elder' | 'wheel' | 'feud';

export const seatKind = (g: Guest): SeatKind => {
  if (g.wheelchair) return 'wheel';
  if (g.incompatibleWith.length > 0) return 'feud';
  if (g.role === 'GRANDPARENT' || (g.age ?? 0) >= 70 || g.needsWarmth) return 'elder';
  return 'guest';
};

export const units = (g: Guest): number => (g.wheelchair ? 2 : 1);

/** tableId → guests seated there, in household order. */
export function seatsByTable(assignment: Assignment | undefined, guests: readonly Guest[], tables: readonly VenueTable[]): Map<string, Guest[]> {
  const byId = new Map(guests.map((g) => [g.guestId, g]));
  const map = new Map<string, Guest[]>(tables.map((t) => [t.tableId, []]));
  for (const [gid, tid] of Object.entries(assignment ?? {})) {
    const g = byId.get(gid);
    if (g) map.get(tid)?.push(g);
  }
  for (const list of map.values()) list.sort((a, b) => a.householdId.localeCompare(b.householdId) || a.guestId.localeCompare(b.guestId));
  return map;
}

export interface Chair {
  angle: number;
  wide: boolean;
  guest: Guest | null;
}

export function chairs(seated: readonly Guest[], seatUnits: number): Chair[] {
  const step = 360 / seatUnits;
  const out: Chair[] = [];
  let slot = 0;
  for (const g of seated) {
    const u = units(g);
    out.push({ angle: (slot + (u - 1) / 2) * step, wide: u > 1, guest: g });
    slot += u;
  }
  for (; slot < seatUnits; slot++) out.push({ angle: slot * step, wide: false, guest: null });
  return out;
}
