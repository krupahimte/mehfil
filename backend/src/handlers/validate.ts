// POST /seating/validate  { weddingId, assignment, planVersion?, approve? }
// Without approve: check only, writes nothing (the server-side twin of the browser's drag check, #21.2).
// With approve: re-validate against CURRENT stored data (+ the draft's guestChanges) and, only if clean,
// write a new APPROVED version together with the guest changes in one transaction (#38, #40).

import { seatingHandler } from '../lib/handler.js';
import { applyGuestChanges } from '../lib/guests.js';
import { HttpError, type JsonObject, json, optionalId } from '../lib/http.js';
import { getPlan, nextVersion, type PlanItem, putApprovedPlan, readSnapshot } from '../lib/plans.js';
import { type Assignment, validate } from '../lib/seating.js';

const MAX_ENTRIES = 5000;

function parseAssignment(body: JsonObject): Assignment {
  const a = body.assignment;
  if (a === null || typeof a !== 'object' || Array.isArray(a)) throw new HttpError(400, 'BAD_REQUEST', '"assignment" must be an object of guestId → tableId');
  const entries = Object.entries(a as Record<string, unknown>);
  if (entries.length > MAX_ENTRIES) throw new HttpError(400, 'BAD_REQUEST', `"assignment" has more than ${MAX_ENTRIES} entries`);
  for (const [k, v] of entries) {
    if (typeof v !== 'string' || k.length > 64 || v.length > 64) throw new HttpError(400, 'BAD_REQUEST', `assignment["${k.slice(0, 64)}"] must be a table id`);
  }
  return a as Assignment;
}

const sameAssignment = (a: Assignment, b: Assignment) => {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
};

export const handler = seatingHandler('validate', async ({ userSub, weddingId, body }) => {
  const assignment = parseAssignment(body);
  const planVersion = optionalId(body, 'planVersion');
  if (body.approve !== undefined && typeof body.approve !== 'boolean') throw new HttpError(400, 'BAD_REQUEST', '"approve" must be true or false');
  const approve = body.approve === true;
  if (approve && !planVersion) throw new HttpError(400, 'BAD_REQUEST', 'Approving needs "planVersion": the plan these edits start from');

  const { latest, approved: current, tables, guests } = await readSnapshot(weddingId);
  const plan = planVersion ? await getPlan(weddingId, planVersion) : undefined;
  if (planVersion && !plan) throw new HttpError(404, 'PLAN_NOT_FOUND', `No plan version ${planVersion} in this wedding`);

  // A late-RSVP draft is validated with its pending guest changes, and S5 scores movement against the plan it re-solved.
  // Only a DRAFT's changes are pending; an APPROVED plan's changes are already in `guests`.
  const pending = plan?.status === 'DRAFT' ? plan.guestChanges : undefined;
  const merged = applyGuestChanges(guests, pending);
  const basePrevious = plan?.source === 'RSVP_LATE' && plan.basedOnVersion ? (await getPlan(weddingId, plan.basedOnVersion))?.assignment : undefined;
  const request = { tables, guests: merged, ...(basePrevious ? { previous: basePrevious } : {}) };
  const check = validate(request, assignment);

  if (!approve) return json(200, { approved: false, valid: check.hardViolations.length === 0, validation: check });

  // ---- approve ----
  const p = plan as PlanItem;
  const currentVersion = current?.planVersion ?? null;
  const fresh = p.status === 'DRAFT' ? p.basedOnVersion === currentVersion : p.planVersion === currentVersion;
  if (!fresh) {
    throw new HttpError(409, 'STALE_PLAN', `Plan ${p.planVersion} was made on top of ${p.status === 'DRAFT' ? (p.basedOnVersion ?? 'no approved plan') : p.planVersion}, but the approved plan is now ${currentVersion ?? 'none'}; re-run solve or the late RSVP`);
  }
  if (check.hardViolations.length > 0) {
    throw new HttpError(422, 'PLAN_REJECTED', 'This plan breaks a hard rule; it was not approved or stored', check.hardViolations);
  }

  const now = new Date().toISOString();
  const item: PlanItem = {
    weddingId,
    planVersion: nextVersion(latest),
    status: 'APPROVED',
    source: 'APPROVE',
    assignment,
    softScore: check.softScore,
    breakdown: check.breakdown,
    createdBy: userSub,
    createdAt: now,
    basedOnVersion: p.planVersion,
    ...(p.diff && sameAssignment(assignment, p.assignment) ? { diff: p.diff } : {}),
    ...(p.movement && sameAssignment(assignment, p.assignment) ? { movement: p.movement } : {}),
    ...(pending ? { guestChanges: pending } : {}),
    approvedBy: userSub,
    approvedAt: now,
  };
  await putApprovedPlan(item, pending?.upsert ?? []);
  return json(201, { approved: true, planVersion: item.planVersion, basedOnVersion: item.basedOnVersion, guestChangesApplied: pending?.upsert.length ?? 0, validation: check });
});
