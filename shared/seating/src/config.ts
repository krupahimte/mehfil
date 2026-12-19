// Mehfil Winter Seating Solver: tunable config (SEATING_SOLVER_SPEC.md §1.3).
// Shared by the validator and the solver (DECISION #26). Data only, no rule logic.

export interface SolverConfig {
  /** needsWarmth is derived for age >= WARMTH_AGE. */
  WARMTH_AGE: number;
  /** A wheelchair user takes one place plus the space of a removed chair. */
  WHEELCHAIR_UNITS: number;
  /** S1 base penalty per needs-warmth guest not at a WARM table (× priority). */
  W_WARM: number;
  /** S2 penalty per incompatible pair at neighbouring tables. */
  W_NEIGHBOUR: number;
  /** S2 neighbour threshold, in table-grid units (Euclidean distance between table centres). */
  NEIGHBOUR_DIST: number;
  /** S3 penalty per mobility-limited (non-wheelchair) guest at a non-accessible table. */
  W_ACCESS: number;
  /** S5 penalty per moved guest on re-solve; doubled for needs-warmth or wheelchair guests. */
  W_MOVE: number;
  /** S6 penalty per extra table a household spans. */
  W_SPLIT: number;
  /** Deterministic stop for local search (no wall-clock limits). */
  MAX_EVALUATIONS: number;
}

export const DEFAULT_CONFIG: Readonly<SolverConfig> = Object.freeze({
  WARMTH_AGE: 70,
  WHEELCHAIR_UNITS: 2,
  W_WARM: 10,
  W_NEIGHBOUR: 3,
  NEIGHBOUR_DIST: 1.5,
  W_ACCESS: 4,
  W_MOVE: 6,
  W_SPLIT: 8,
  MAX_EVALUATIONS: 500000, // DECISION #33 (was 20000): local search must converge for the "locally optimal" claim
});

/** Defaults overlaid with any caller overrides. Pure; never mutates its input. */
export function resolveConfig(overrides?: Partial<SolverConfig>): SolverConfig {
  return { ...DEFAULT_CONFIG, ...(overrides ?? {}) };
}
