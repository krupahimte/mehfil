// Mehfil Winter Seating Solver: shared data model (SEATING_SOLVER_SPEC.md §1.1).
// This file and config.ts are the ONLY modules the validator and the solver both
// import (DECISION #26). Keep logic out of here: types and constant labels only.

import type { SolverConfig } from './config.js';

/** WARM = near heaters, away from doors; DRAUGHT = by the entrance / open side. */
export type Zone = 'WARM' | 'STANDARD' | 'DRAUGHT';

export interface VenueTable {
  /** Canonical sort key, e.g. "T01". */
  tableId: string;
  /** Display label, e.g. "Table 1". */
  label: string;
  /** Seat units at the table (default 10). A wheelchair user uses WHEELCHAIR_UNITS. */
  seatUnits: number;
  zone: Zone;
  /** Step-free route and floor space for wheelchairs. */
  accessible: boolean;
  /** Max wheelchair users at this table (0 if not accessible). */
  wheelchairSlots: number;
  /** Venue-map position in table-grid units (also used for S2 neighbour distance). */
  x: number;
  y: number;
}

export type Side = 'BRIDE' | 'GROOM' | 'BOTH';
export type Role = 'GRANDPARENT' | 'PARENT' | 'OTHER';
export type Rsvp = 'CONFIRMED' | 'PENDING' | 'DECLINED';

export interface Guest {
  /** Canonical sort key, e.g. "G0231". */
  guestId: string;
  name: string;
  /** Guests sharing a householdId sit together (H4). */
  householdId: string;
  side: Side;
  age?: number;
  role?: Role;
  /** Explicit flag. Derived needsWarmth = flag || GRANDPARENT || age >= WARMTH_AGE (§1.2). */
  needsWarmth?: boolean;
  /** Optional manual override of the S1 priority (the family decides). */
  warmthPriority?: number;
  wheelchair: boolean;
  /** Walker / cane: prefers an accessible table (S3); not a hard rule. */
  mobilityLimited: boolean;
  /** guestIds; treated as symmetric. */
  incompatibleWith: string[];
  rsvp: Rsvp;
  /** Family's manual pin (H6). */
  pinnedTableId?: string;
}

/** guestId -> tableId */
export type Assignment = Record<string, string>;

export interface SolveRequest {
  tables: VenueTable[];
  guests: Guest[];
  config?: Partial<SolverConfig>;
  /** Present only for a re-solve (late RSVP / changes). */
  previous?: Assignment;
}

export type HardRuleId = 'H1' | 'H2' | 'H3' | 'H4' | 'H5' | 'H6' | 'H7';
export type SoftRuleId = 'S1' | 'S2' | 'S3' | 'S5' | 'S6';
export type PrecheckId = 'P1' | 'P2' | 'P3' | 'P4' | 'P5' | 'P6';

export const HARD_RULE_NAMES: Readonly<Record<HardRuleId, string>> = {
  H1: 'Capacity',
  H2: 'Wheelchair access',
  H3: 'Incompatible guests apart',
  H4: 'Households together',
  H5: 'Everyone seated once',
  H6: 'Pins respected',
  H7: 'Away from the draught',
};

export const SOFT_RULE_NAMES: Readonly<Record<SoftRuleId, string>> = {
  S1: 'Needs-warmth guests at warm tables',
  S2: 'Incompatible guests not at neighbouring tables',
  S3: 'Mobility-limited guests at accessible tables',
  S5: 'Minimal movement on re-solve',
  S6: 'Avoid splitting households',
};

export interface Violation {
  rule: HardRuleId;
  /** Human-readable, e.g. "H3: Uncle Ramesh and Uncle Suresh can't share a table (T05)". */
  message: string;
  guestIds: string[];
  tableId?: string;
}

export interface InfeasibilityReason {
  /** Pre-check that failed (P1–P6), or the hard rule that blocked placement during solving. */
  check: PrecheckId | HardRuleId;
  message: string;
  needed?: number;
  available?: number;
  guestIds?: string[];
}

/** Non-blocking notices for the family, e.g. P6 "household will be split". */
export interface Warning {
  check: PrecheckId;
  message: string;
  householdId?: string;
  guestIds?: string[];
}

/** Why a needs-warmth guest is not at a WARM table (A5; checked by T2 against the validator). */
export type OverflowReasonCode =
  /** The family pinned their block to this table. */
  | 'PINNED'
  /** Re-solve only: kept at their approved seat; a late-RSVP re-solve moves nobody just for warmth. */
  | 'KEPT_IN_PLACE'
  /** No warm table can take their household group, and no swap with a warm-table group is feasible. */
  | 'NO_ROOM'
  /** Swaps are feasible, but every warm-table group they could swap with brings at least as much warmth need. */
  | 'OUTRANKED'
  /** A move or swap would help warmth but cost more elsewhere (accessibility, split household, neighbouring conflict). */
  | 'TRADE_OFF';

export interface GuestRef {
  guestId: string;
  name: string;
  priority?: number;
  reason?: string;
  reasonCode?: OverflowReasonCode;
}

export interface Move {
  guestId: string;
  from: string;
  to: string;
  reason: string;
}

export type SoftBreakdown = Record<SoftRuleId, number>;

export interface ValidationResult {
  hardViolations: Violation[];
  softScore: number;
  breakdown: SoftBreakdown;
}

export interface SolveResult {
  status: 'OK' | 'INFEASIBLE';
  /** Only when OK; never a plan that breaks a hard rule. */
  assignment?: Assignment;
  /** Must be [] when OK. */
  hardViolations: Violation[];
  /** Total penalty; lower is better. */
  softScore: number;
  breakdown: SoftBreakdown;
  /** When INFEASIBLE: which pre-check / rule failed, with the numbers. */
  infeasibility?: InfeasibilityReason[];
  /** Households split per H4 / P6 and other notices for the family. */
  warnings: Warning[];
  /** Who wanted WARM and didn't get it. */
  contention: { warmUnits: number; warmthDemand: number; overflow: GuestRef[]; summary?: string };
  /** Re-solve only: guests whose table changed, with reason. */
  diff?: Move[];
  /** Re-solve only (§6 metric): guests moved, vs guests a full solve from scratch would have moved (null if that solve is infeasible). */
  movement?: { moved: number; movedByFullSolve: number | null };
  /** Per guest, generated from facts (§8). */
  explanations: Record<string, string[]>;
  /** stoppedBy: CONVERGED = locally optimal for move/swap; EVALUATION_CAP = stopped early (DECISION #33). */
  stats: { evaluations: number; ms: number; stoppedBy?: 'CONVERGED' | 'EVALUATION_CAP' };
}
