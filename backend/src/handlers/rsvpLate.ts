// POST /seating/rsvp-late  { weddingId, upsert?: Guest[], decline?: guestId[] }
// Minimal-movement re-solve on top of the current APPROVED plan → a DRAFT that carries `guestChanges` (#40).
// The guests table is NOT touched here; the changes are written only when this draft is approved
// (POST /seating/validate with approve), so stored guests always agree with the approved plan.
// Reject = simply don't approve: nothing was written except the draft itself.

import { seatingHandler } from '../lib/handler.js';
import { applyGuestChanges, MAX_GUEST_CHANGES, parseGuest } from '../lib/guests.js';
import { HttpError, json } from '../lib/http.js';
import { nextVersion, putPlan, type PlanItem, readSnapshot } from '../lib/plans.js';
import { type Guest, solve, validate } from '../lib/seating.js';

export const handler = seatingHandler('rsvp-late', async ({ userSub, weddingId, body }) => {
  const rawUpsert = body.upsert ?? [];
  const rawDecline = body.decline ?? [];
  if (!Array.isArray(rawUpsert) || !Array.isArray(rawDecline)) throw new HttpError(400, 'BAD_REQUEST', '"upsert" and "decline" must be lists');
  if (rawUpsert.length + rawDecline.length === 0) throw new HttpError(400, 'BAD_REQUEST', 'Nothing to change: give "upsert" guests and/or "decline" guest ids');
  if (rawUpsert.length + rawDecline.length > MAX_GUEST_CHANGES) throw new HttpError(400, 'BAD_REQUEST', `At most ${MAX_GUEST_CHANGES} guest changes per request`);

  const upsert = rawUpsert.map((g, i) => parseGuest(g, `upsert[${i}]`));
  const ids = new Set<string>();
  for (const g of upsert) {
    if (ids.has(g.guestId)) throw new HttpError(400, 'BAD_REQUEST', `Guest ${g.guestId} appears twice`);
    ids.add(g.guestId);
  }

  const { latest, approved, tables, guests } = await readSnapshot(weddingId);
  if (!approved) throw new HttpError(409, 'NO_APPROVED_PLAN', 'Approve a seating plan before adding late RSVPs');
  const stored = new Map(guests.map((g) => [g.guestId, g]));

  const declines: Guest[] = rawDecline.map((id, i) => {
    if (typeof id !== 'string') throw new HttpError(400, 'BAD_REQUEST', `decline[${i}] must be a guest id`);
    const g = stored.get(id);
    if (!g) throw new HttpError(400, 'BAD_REQUEST', `decline[${i}]: unknown guest ${id}`);
    if (ids.has(id)) throw new HttpError(400, 'BAD_REQUEST', `Guest ${id} is both upserted and declined`);
    ids.add(id);
    return { ...g, rsvp: 'DECLINED' };
  });

  const guestChanges = { upsert: [...upsert, ...declines] };
  const merged = applyGuestChanges(guests, guestChanges);
  const request = { tables, guests: merged, previous: approved.assignment };

  const result = solve(request);
  if (result.status !== 'OK' || !result.assignment) {
    return json(422, { error: { code: 'INFEASIBLE', message: 'The late RSVP cannot be seated without breaking a hard rule', details: result.infeasibility }, result });
  }
  const check = validate(request, result.assignment);
  if (check.hardViolations.length > 0) {
    console.error(JSON.stringify({ level: 'error', event: 'resolve_plan_rejected', weddingId, violations: check.hardViolations }));
    throw new HttpError(500, 'PLAN_REJECTED_BY_VALIDATOR', 'The re-solve produced a plan the validator rejects; nothing was stored', check.hardViolations);
  }

  const item: PlanItem = {
    weddingId,
    planVersion: nextVersion(latest),
    status: 'DRAFT',
    source: 'RSVP_LATE',
    assignment: result.assignment,
    softScore: check.softScore,
    breakdown: check.breakdown,
    createdBy: userSub,
    createdAt: new Date().toISOString(),
    basedOnVersion: approved.planVersion,
    diff: result.diff ?? [],
    ...(result.movement ? { movement: result.movement } : {}),
    guestChanges,
  };
  await putPlan(item);
  return json(201, { planVersion: item.planVersion, status: item.status, basedOnVersion: item.basedOnVersion, guestChanges, validation: check, result });
});
