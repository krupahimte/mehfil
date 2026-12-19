// Solver-side canonical model (SEATING_SOLVER_SPEC.md §1.2, §5.1).
// Used by precheck.ts, solver.ts and resolve.ts. NEVER imported by validator.ts: the validator
// has its own derivations (DECISION #26), so a bug here can't hide inside the test oracle.
//
// Canonicalisation (§5.1): tables sorted by tableId, guests by guestId, incompatibilities made
// symmetric. Everything downstream iterates in this order, so output depends only on input
// content, never on input order (T10).

import { resolveConfig, type SolverConfig } from './config.js';
import type { Guest, SolveRequest, VenueTable } from './types.js';

export interface GuestInfo {
  guest: Guest;
  id: string;
  name: string;
  householdId: string;
  /** Seat units: WHEELCHAIR_UNITS for wheelchair users, else 1. */
  units: number;
  /** Derived: explicit flag OR GRANDPARENT OR age >= WARMTH_AGE. */
  warm: boolean;
  /** S1 priority (warmthPriority override or the §3 formula); meaningful only when warm. */
  priority: number;
  wheelchair: boolean;
  /** Mobility-limited and NOT a wheelchair user (S3 applies only to these). */
  mobility: boolean;
  pinnedTableId?: string;
}

export interface HouseholdInfo {
  householdId: string;
  /** Confirmed members, sorted by guestId. */
  members: GuestInfo[];
  units: number;
  /** An incompatible pair exists inside the household. */
  internalPair: boolean;
  /** Fits one table and has no internal pair: must sit together (H4). */
  together: boolean;
}

export interface Model {
  cfg: SolverConfig;
  tables: VenueTable[];
  tableIndex: Map<string, number>;
  /** Confirmed guests only, sorted by guestId. */
  guests: GuestInfo[];
  byId: Map<string, GuestInfo>;
  /** Symmetric incompatibilities between confirmed guests. */
  incompatible: Map<string, Set<string>>;
  households: HouseholdInfo[];
  householdById: Map<string, HouseholdInfo>;
  maxSeatUnits: number;
  /** neighbour[i][j]: tables i and j are different and within NEIGHBOUR_DIST (S2). */
  neighbour: boolean[][];
}

const byStr = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function buildModel(request: SolveRequest): Model {
  const cfg = resolveConfig(request.config);
  const tables = request.tables.slice().sort((a, b) => byStr(a.tableId, b.tableId));
  const tableIndex = new Map(tables.map((t, i) => [t.tableId, i]));

  const confirmed = request.guests
    .filter((g) => g.rsvp === 'CONFIRMED')
    .sort((a, b) => byStr(a.guestId, b.guestId));

  const guests: GuestInfo[] = confirmed.map((g) => {
    const warm = g.needsWarmth === true || g.role === 'GRANDPARENT' || (typeof g.age === 'number' && g.age >= cfg.WARMTH_AGE);
    const age = typeof g.age === 'number' ? g.age : 0;
    const priority =
      typeof g.warmthPriority === 'number'
        ? g.warmthPriority
        : 1 + 0.02 * Math.max(0, age - 70) + (g.mobilityLimited ? 0.3 : 0) + (g.wheelchair ? 0.3 : 0);
    const info: GuestInfo = {
      guest: g,
      id: g.guestId,
      name: g.name,
      householdId: g.householdId,
      units: g.wheelchair ? cfg.WHEELCHAIR_UNITS : 1,
      warm,
      priority,
      wheelchair: g.wheelchair,
      mobility: g.mobilityLimited && !g.wheelchair,
    };
    if (g.pinnedTableId !== undefined) info.pinnedTableId = g.pinnedTableId;
    return info;
  });
  const byId = new Map(guests.map((x) => [x.id, x]));

  const incompatible = new Map<string, Set<string>>(guests.map((x) => [x.id, new Set<string>()]));
  for (const x of guests) {
    for (const other of x.guest.incompatibleWith) {
      if (other === x.id || !byId.has(other)) continue; // unknown / unseated guests can't conflict
      incompatible.get(x.id)?.add(other);
      incompatible.get(other)?.add(x.id);
    }
  }

  const maxSeatUnits = tables.reduce((m, t) => Math.max(m, t.seatUnits), 0);

  const hhMap = new Map<string, GuestInfo[]>();
  for (const x of guests) {
    const list = hhMap.get(x.householdId) ?? [];
    list.push(x);
    hhMap.set(x.householdId, list);
  }
  const households: HouseholdInfo[] = [...hhMap.keys()].sort(byStr).map((hid) => {
    const members = hhMap.get(hid) as GuestInfo[];
    const units = members.reduce((n, x) => n + x.units, 0);
    const ids = new Set(members.map((x) => x.id));
    const internalPair = members.some((x) => [...(incompatible.get(x.id) ?? [])].some((o) => ids.has(o)));
    return { householdId: hid, members, units, internalPair, together: units <= maxSeatUnits && !internalPair };
  });

  const neighbour = tables.map((a) =>
    tables.map((b) => a !== b && Math.hypot(a.x - b.x, a.y - b.y) <= cfg.NEIGHBOUR_DIST),
  );

  return {
    cfg,
    tables,
    tableIndex,
    guests,
    byId,
    incompatible,
    households,
    householdById: new Map(households.map((h) => [h.householdId, h])),
    maxSeatUnits,
    neighbour,
  };
}
