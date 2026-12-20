// The plan on screen = the newest draft (else the approved plan), plus any hand edits not yet approved.
// A late-RSVP draft carries guest changes that are only stored on approval (#40), so it is shown and validated with
// those guests merged in, and scored for movement against the approved plan it re-solved (S5) — exactly as the server
// does in POST /seating/validate.
import type { Plan, WeddingState } from './api';
import type { Assignment, Guest, SolveRequest } from './seating';

export function mergedGuests(state: WeddingState): Guest[] {
  const changes = state.draft?.guestChanges?.upsert ?? [];
  if (changes.length === 0) return state.guests;
  const byId = new Map(state.guests.map((g) => [g.guestId, g]));
  for (const g of changes) byId.set(g.guestId, g);
  return [...byId.values()];
}

export function shownPlan(state: WeddingState): Plan | null {
  return state.draft ?? state.approved;
}

export function validationRequest(state: WeddingState): SolveRequest {
  const plan = shownPlan(state);
  const previous = plan?.status === 'DRAFT' && plan.source === 'RSVP_LATE' ? state.approved?.assignment : undefined;
  return { tables: state.tables, guests: mergedGuests(state), ...(previous ? { previous } : {}) };
}

/** Move every seated member of a household to `tableId` (DECISION #51). */
export function moveHousehold(assignment: Assignment, guests: readonly Guest[], householdId: string, tableId: string): Assignment {
  const next = { ...assignment };
  for (const g of guests) if (g.householdId === householdId && next[g.guestId]) next[g.guestId] = tableId;
  return next;
}

export const sameAssignment = (a: Assignment, b: Assignment): boolean => {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
};
