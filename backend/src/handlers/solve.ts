// POST /seating/solve  { weddingId }
// Full solve of the wedding's stored tables and guests → a new DRAFT plan version (#38).
// The independent validator re-checks the solver's plan; a plan it rejects is never stored (#21.2).

import { seatingHandler } from '../lib/handler.js';
import { HttpError, json } from '../lib/http.js';
import { nextVersion, putPlan, type PlanItem, readSnapshot } from '../lib/plans.js';
import { solve, validate } from '../lib/seating.js';

export const handler = seatingHandler('solve', async ({ userSub, weddingId }) => {
  const { latest, approved, tables, guests } = await readSnapshot(weddingId);
  if (tables.length === 0) throw new HttpError(409, 'NOT_SEEDED', 'This wedding has no venue tables yet');

  const result = solve({ tables, guests });
  if (result.status !== 'OK' || !result.assignment) {
    return json(422, { error: { code: 'INFEASIBLE', message: 'No seating plan satisfies every hard rule', details: result.infeasibility }, result });
  }

  const check = validate({ tables, guests }, result.assignment);
  if (check.hardViolations.length > 0) {
    console.error(JSON.stringify({ level: 'error', event: 'solver_plan_rejected', weddingId, violations: check.hardViolations }));
    throw new HttpError(500, 'PLAN_REJECTED_BY_VALIDATOR', 'The solver produced a plan the validator rejects; nothing was stored', check.hardViolations);
  }

  const item: PlanItem = {
    weddingId,
    planVersion: nextVersion(latest),
    status: 'DRAFT',
    source: 'SOLVE',
    assignment: result.assignment,
    softScore: check.softScore,
    breakdown: check.breakdown,
    createdBy: userSub,
    createdAt: new Date().toISOString(),
    basedOnVersion: approved?.planVersion ?? null,
  };
  await putPlan(item);
  return json(201, { planVersion: item.planVersion, status: item.status, basedOnVersion: item.basedOnVersion, validation: check, result });
});
