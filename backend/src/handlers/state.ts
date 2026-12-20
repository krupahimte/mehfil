// POST /seating/state  { weddingId }   (DECISION #45: the 4th endpoint, a read)
// Everything the Seating screen needs in one call: tables, every guest (pending and declined too), the current APPROVED
// plan, the newest DRAFT made after it (if any), and the version list for History. Same membership wrapper (403 first).

import { seatingHandler } from '../lib/handler.js';
import { json } from '../lib/http.js';
import { getPlan, listVersions, readSnapshot } from '../lib/plans.js';

export const handler = seatingHandler('state', async ({ weddingId, weddingName, role }) => json(200, await weddingState(weddingId, weddingName, role)));

/** The Seating screen's data for one wedding. Shared with the public demo route (#65 G1), which calls it for W-DEMO only. */
export async function weddingState(weddingId: string, weddingName: string | null, role: string) {
  // Ordered read (latest first), as the writers do; the version list is read after, so it is never older than the snapshot.
  const { approved, tables, guests } = await readSnapshot(weddingId);
  const versions = await listVersions(weddingId);

  // The newest DRAFT newer than the approved plan: the one the family is reviewing. A draft is always made against the
  // approved plan current at that moment, so any draft newer than `approved` is based on it and still approvable.
  // Drafts older than `approved` were superseded; they stay in `versions` for History.
  const newestDraft = [...versions].reverse().find((v) => v.status === 'DRAFT' && (!approved || v.planVersion > approved.planVersion));
  const draft = newestDraft ? ((await getPlan(weddingId, newestDraft.planVersion)) ?? null) : null;

  return {
    weddingId,
    weddingName,
    role,
    tables: [...tables].sort((a, b) => a.tableId.localeCompare(b.tableId)),
    guests: [...guests].sort((a, b) => a.guestId.localeCompare(b.guestId)),
    approved: approved ?? null,
    draft,
    versions,
  };
}
