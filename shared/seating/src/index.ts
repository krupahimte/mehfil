// Public entry point for /shared/seating (used by the Phase B Lambdas and the Phase C app).
// solver.ts is clock-free and deterministic; timing is measured HERE, around it, so the solver's
// own output is byte-identical for identical input (T10) and only stats.ms varies.

import { solveFull } from './solver.js';
import type { SolveRequest, SolveResult } from './types.js';

export { validate } from './validator.js';
export { DEFAULT_CONFIG, resolveConfig, type SolverConfig } from './config.js';
export * from './types.js';

/** Full solve. A request with `previous` is a re-solve, which arrives in Phase A6. */
export function solve(request: SolveRequest): SolveResult {
  if (request.previous !== undefined) {
    throw new Error('Re-solve (request.previous) is not implemented yet: Phase A6.');
  }
  const start = performance.now();
  const result = solveFull(request);
  result.stats.ms = Math.round((performance.now() - start) * 10) / 10;
  return result;
}
