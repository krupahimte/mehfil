// Independent validator for the Winter Seating Solver (SEATING_SOLVER_SPEC.md §7; Phase A3).
//
// validate(request, assignment) -> { hardViolations, softScore, breakdown }
//
// This is the TEST ORACLE. It deliberately shares no code with the solver: it imports only
// types.ts and config.ts (DECISION #21.4, #26; checked by test/independence.test.ts) and
// re-implements the §1.2 derivations itself. If the solver has a bug, this file should catch
// it rather than repeat it. Written for clarity over speed: 400 guests validate in well under
// a millisecond-scale budget, and the same code runs in the browser on every drag (#21.2).

import { resolveConfig, type SolverConfig } from './config.js';
import {
  HARD_RULE_NAMES,
  type Assignment,
  type Guest,
  type HardRuleId,
  type SoftBreakdown,
  type SolveRequest,
  type ValidationResult,
  type VenueTable,
  type Violation,
} from './types.js';

// ---------------------------------------------------------------------------
// Derivations (§1.2), implemented independently of the solver.
// ---------------------------------------------------------------------------

/** needsWarmth = explicit flag OR role GRANDPARENT OR age >= WARMTH_AGE. */
function vNeedsWarmth(g: Guest, cfg: SolverConfig): boolean {
  if (g.needsWarmth === true) return true;
  if (g.role === 'GRANDPARENT') return true;
  return typeof g.age === 'number' && g.age >= cfg.WARMTH_AGE;
}

/** Wheelchair users take WHEELCHAIR_UNITS seat units; everyone else 1. */
function vUnits(g: Guest, cfg: SolverConfig): number {
  return g.wheelchair ? cfg.WHEELCHAIR_UNITS : 1;
}

/** S1 priority: warmthPriority ?? 1 + 0.02·max(0, age − 70) + 0.3·mobilityLimited + 0.3·wheelchair. */
function vWarmthPriority(g: Guest): number {
  if (typeof g.warmthPriority === 'number') return g.warmthPriority;
  const age = typeof g.age === 'number' ? g.age : 0;
  return 1 + 0.02 * Math.max(0, age - 70) + (g.mobilityLimited ? 0.3 : 0) + (g.wheelchair ? 0.3 : 0);
}

const pairKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

/**
 * Incompatible pairs, made symmetric (A lists B => {A, B}). Only pairs where both guests exist
 * in the request are kept. Returned sorted for deterministic output.
 */
function vIncompatiblePairs(guestsById: Map<string, Guest>): [string, string][] {
  const seen = new Set<string>();
  const out: [string, string][] = [];
  for (const g of guestsById.values()) {
    for (const other of g.incompatibleWith) {
      if (other === g.guestId || !guestsById.has(other)) continue;
      const k = pairKey(g.guestId, other);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(g.guestId < other ? [g.guestId, other] : [other, g.guestId]);
    }
  }
  return out.sort((p, q) => (p[0] === q[0] ? cmp(p[1], q[1]) : cmp(p[0], q[0])));
}

function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Fewest groups a household can be split into, given the largest table's capacity and the
 * incompatible pairs inside it (exact search; households are small). Used for H4's
 * "split into the fewest tables needed".
 */
function vMinHouseholdGroups(
  members: Guest[],
  cfg: SolverConfig,
  maxSeatUnits: number,
  pairSet: Set<string>,
): number {
  const sorted = members.slice().sort((a, b) => vUnits(b, cfg) - vUnits(a, cfg) || cmp(a.guestId, b.guestId));
  const total = sorted.reduce((n, g) => n + vUnits(g, cfg), 0);
  if (sorted.some((g) => vUnits(g, cfg) > maxSeatUnits)) return Infinity;
  const lower = Math.max(1, Math.ceil(total / maxSeatUnits));

  const fits = (k: number): boolean => {
    const load = new Array<number>(k).fill(0);
    const groups: string[][] = Array.from({ length: k }, () => []);
    const place = (i: number): boolean => {
      if (i === sorted.length) return true;
      const g = sorted[i] as Guest;
      const u = vUnits(g, cfg);
      let triedEmpty = false;
      for (let j = 0; j < k; j++) {
        const grp = groups[j] as string[];
        if (grp.length === 0) {
          if (triedEmpty) continue; // empty groups are interchangeable
          triedEmpty = true;
        }
        if ((load[j] as number) + u > maxSeatUnits) continue;
        if (grp.some((o) => pairSet.has(pairKey(o, g.guestId)))) continue;
        grp.push(g.guestId);
        load[j] = (load[j] as number) + u;
        if (place(i + 1)) return true;
        grp.pop();
        load[j] = (load[j] as number) - u;
      }
      return false;
    };
    return place(0);
  };

  for (let k = lower; k <= sorted.length; k++) if (fits(k)) return k;
  return sorted.length;
}

// ---------------------------------------------------------------------------
// validate
// ---------------------------------------------------------------------------

export function validate(request: SolveRequest, assignment: Assignment): ValidationResult {
  const cfg = resolveConfig(request.config);
  const violations: Violation[] = [];
  const add = (rule: HardRuleId, detail: string, guestIds: string[], tableId?: string) => {
    const v: Violation = { rule, message: `${rule} ${HARD_RULE_NAMES[rule]}: ${detail}`, guestIds };
    if (tableId !== undefined) v.tableId = tableId;
    violations.push(v);
  };

  // Index input (canonical order: by id, so output never depends on input order).
  const tables = request.tables.slice().sort((a, b) => cmp(a.tableId, b.tableId));
  const tablesById = new Map<string, VenueTable>(tables.map((t) => [t.tableId, t]));
  const allGuests = request.guests.slice().sort((a, b) => cmp(a.guestId, b.guestId));
  const guestsById = new Map<string, Guest>();
  for (const g of allGuests) {
    if (guestsById.has(g.guestId)) add('H5', `guest ${g.guestId} is listed more than once in the input`, [g.guestId]);
    guestsById.set(g.guestId, g);
  }
  const nameOf = (id: string) => guestsById.get(id)?.name ?? id;
  const labelOf = (id: string) => tablesById.get(id)?.label ?? id;

  // ---- H5: every CONFIRMED guest at exactly one real table; nobody else seated ----
  const seatedAt = new Map<string, string>(); // guestId -> tableId, valid seats only
  for (const g of guestsById.values()) {
    if (g.rsvp !== 'CONFIRMED') continue;
    const t = assignment[g.guestId];
    if (t === undefined) {
      add('H5', `${g.name} is confirmed but not seated`, [g.guestId]);
    } else if (!tablesById.has(t)) {
      add('H5', `${g.name} is assigned to unknown table "${t}"`, [g.guestId], t);
    } else {
      seatedAt.set(g.guestId, t);
    }
  }
  for (const gid of Object.keys(assignment).sort(cmp)) {
    const g = guestsById.get(gid);
    if (!g) add('H5', `assignment contains unknown guest "${gid}"`, [gid]);
    else if (g.rsvp !== 'CONFIRMED') add('H5', `${g.name} is ${g.rsvp} and must not be seated`, [gid], assignment[gid]);
  }

  const atTable = new Map<string, Guest[]>(tables.map((t) => [t.tableId, []]));
  for (const [gid, tid] of [...seatedAt.entries()].sort((a, b) => cmp(a[0], b[0]))) {
    atTable.get(tid)?.push(guestsById.get(gid) as Guest);
  }

  // ---- H1: capacity ----
  for (const t of tables) {
    const here = atTable.get(t.tableId) ?? [];
    const used = here.reduce((n, g) => n + vUnits(g, cfg), 0);
    if (used > t.seatUnits) {
      add('H1', `${t.label} uses ${used} seat units but has ${t.seatUnits}`, here.map((g) => g.guestId), t.tableId);
    }
  }

  // ---- H2: wheelchair access ----
  for (const t of tables) {
    const wheelchairs = (atTable.get(t.tableId) ?? []).filter((g) => g.wheelchair);
    if (wheelchairs.length === 0) continue;
    if (!t.accessible) {
      for (const g of wheelchairs) add('H2', `${g.name} uses a wheelchair but ${t.label} is not accessible`, [g.guestId], t.tableId);
    } else if (wheelchairs.length > t.wheelchairSlots) {
      add(
        'H2',
        `${t.label} has ${wheelchairs.length} wheelchair users but ${t.wheelchairSlots} wheelchair slots`,
        wheelchairs.map((g) => g.guestId),
        t.tableId,
      );
    }
  }

  // ---- H3: incompatible guests apart ----
  const pairs = vIncompatiblePairs(guestsById);
  const pairSet = new Set(pairs.map(([a, b]) => pairKey(a, b)));
  for (const [a, b] of pairs) {
    const ta = seatedAt.get(a);
    const tb = seatedAt.get(b);
    if (ta !== undefined && ta === tb) {
      add('H3', `${nameOf(a)} and ${nameOf(b)} can't share a table (${labelOf(ta)})`, [a, b], ta);
    }
  }

  // ---- H4: households together (or split into the fewest tables when they can't be) ----
  const maxSeatUnits = tables.reduce((m, t) => Math.max(m, t.seatUnits), 0);
  const households = new Map<string, Guest[]>();
  for (const gid of [...seatedAt.keys()].sort(cmp)) {
    const g = guestsById.get(gid) as Guest;
    const list = households.get(g.householdId) ?? [];
    list.push(g);
    households.set(g.householdId, list);
  }
  const householdSpan = new Map<string, number>();
  for (const hid of [...households.keys()].sort(cmp)) {
    const members = households.get(hid) as Guest[];
    const span = new Set(members.map((g) => seatedAt.get(g.guestId))).size;
    householdSpan.set(hid, span);
    if (span <= 1) continue;
    const units = members.reduce((n, g) => n + vUnits(g, cfg), 0);
    const internalPair = members.some((x) => members.some((y) => x.guestId < y.guestId && pairSet.has(pairKey(x.guestId, y.guestId))));
    const ids = members.map((g) => g.guestId);
    if (units <= maxSeatUnits && !internalPair) {
      add('H4', `household ${hid} (${units} units, fits one table) is split across ${span} tables`, ids);
    } else {
      const fewest = vMinHouseholdGroups(members, cfg, maxSeatUnits, pairSet);
      if (span > fewest) {
        add('H4', `household ${hid} must be split but uses ${span} tables; the fewest possible is ${fewest}`, ids);
      }
    }
  }

  // ---- H6: pins respected ----
  for (const g of guestsById.values()) {
    if (g.rsvp !== 'CONFIRMED' || g.pinnedTableId === undefined) continue;
    if (!tablesById.has(g.pinnedTableId)) {
      add('H6', `${g.name} is pinned to unknown table "${g.pinnedTableId}"`, [g.guestId], g.pinnedTableId);
      continue;
    }
    const t = seatedAt.get(g.guestId);
    if (t !== undefined && t !== g.pinnedTableId) {
      add('H6', `${g.name} is pinned to ${labelOf(g.pinnedTableId)} but seated at ${labelOf(t)}`, [g.guestId], t);
    }
  }

  // ---- H7: needs-warmth guests never at a DRAUGHT table ----
  for (const [gid, tid] of [...seatedAt.entries()].sort((a, b) => cmp(a[0], b[0]))) {
    const g = guestsById.get(gid) as Guest;
    const t = tablesById.get(tid) as VenueTable;
    if (t.zone === 'DRAUGHT' && vNeedsWarmth(g, cfg)) {
      add('H7', `${g.name} needs warmth but ${t.label} is in the draught zone`, [gid], tid);
    }
  }

  // ---- Soft score (§3) ----
  const breakdown: SoftBreakdown = { S1: 0, S2: 0, S3: 0, S5: 0, S6: 0 };
  const seatedSorted = [...seatedAt.entries()].sort((a, b) => cmp(a[0], b[0]));
  for (const [gid, tid] of seatedSorted) {
    const g = guestsById.get(gid) as Guest;
    const t = tablesById.get(tid) as VenueTable;
    // S1: needs warmth, not at WARM
    if (vNeedsWarmth(g, cfg) && t.zone !== 'WARM') breakdown.S1 += cfg.W_WARM * vWarmthPriority(g);
    // S3: mobility-limited (non-wheelchair) at a non-accessible table
    if (g.mobilityLimited && !g.wheelchair && !t.accessible) breakdown.S3 += cfg.W_ACCESS;
    // S5: moved compared with the previous plan (re-solve only)
    const prev = request.previous?.[gid];
    if (prev !== undefined && prev !== tid) {
      breakdown.S5 += cfg.W_MOVE * (vNeedsWarmth(g, cfg) || g.wheelchair ? 2 : 1);
    }
  }
  // S2: incompatible pair at different but neighbouring tables (Euclidean distance between centres)
  for (const [a, b] of pairs) {
    const ta = seatedAt.get(a);
    const tb = seatedAt.get(b);
    if (ta === undefined || tb === undefined || ta === tb) continue;
    const A = tablesById.get(ta) as VenueTable;
    const B = tablesById.get(tb) as VenueTable;
    if (Math.hypot(A.x - B.x, A.y - B.y) <= cfg.NEIGHBOUR_DIST) breakdown.S2 += cfg.W_NEIGHBOUR;
  }
  // S6: extra tables per household
  for (const hid of [...householdSpan.keys()].sort(cmp)) {
    breakdown.S6 += cfg.W_SPLIT * ((householdSpan.get(hid) as number) - 1);
  }

  const softScore = breakdown.S1 + breakdown.S2 + breakdown.S3 + breakdown.S5 + breakdown.S6;
  return { hardViolations: violations, softScore, breakdown };
}
