// The standard hall every new wedding gets (DECISION #50.1): the 42 tables of the OFFICIAL-400 fixture.
// Imported as JSON so esbuild bundles it into the Lambda; no file is read at runtime.
// (Only `tables` is used; a venue form for a family's own hall was passed over, +1.5 h.)

import official from '../../../shared/seating/fixtures/official-400.json' with { type: 'json' };
import { padVersion, type PlanItem } from './plans.js';
import { type VenueTable, validate } from './seating.js';

export const HALL_TABLES: readonly VenueTable[] = (official.tables as unknown as VenueTable[]).map((t) => ({ ...t }));

/**
 * The empty APPROVED v000001 a new wedding starts with (#50), so rsvp-late can add its first households.
 * Scored by the same validator as every other plan. Used by POST /seating/wedding and the AWS demo seed.
 */
export function emptyHallPlan(weddingId: string, userSub: string, now: string): PlanItem {
  const check = validate({ tables: HALL_TABLES.map((t) => ({ ...t })), guests: [] }, {});
  return {
    weddingId,
    planVersion: padVersion(1),
    status: 'APPROVED',
    source: 'CREATE',
    assignment: {},
    softScore: check.softScore,
    breakdown: check.breakdown,
    createdBy: userSub,
    createdAt: now,
    basedOnVersion: null,
    approvedBy: userSub,
    approvedAt: now,
  };
}
