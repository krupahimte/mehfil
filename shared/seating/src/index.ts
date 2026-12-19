// Public entry point for /shared/seating (used by the Phase B Lambdas and the Phase C app).
// solver.ts is clock-free and deterministic; timing is measured HERE, around it, so the solver's
// own output is byte-identical for identical input (T10) and only stats.ms varies.

import { resolve } from './resolve.js';
import { solveFull } from './solver.js';
import type { SolveRequest, SolveResult } from './types.js';

export { validate } from './validator.js';
export { DEFAULT_CONFIG, resolveConfig, type SolverConfig } from './config.js';
export * from './types.js';

/** Full solve, or a minimal-movement re-solve when `previous` (an approved plan) is given (§6). */
export function solve(request: SolveRequest): SolveResult {
  const start = performance.now();
  const result = request.previous !== undefined ? resolve(request) : solveFull(request);
  result.stats.ms = Math.round((performance.now() - start) * 10) / 10;
  return result;
}
