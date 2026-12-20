// POST /seating/import  { weddingId, guests: Guest[] }   (DECISION #64: a pasted guest list of any size)
// Stores NEW guests in one call, in BatchWrite chunks of 25. rsvp-late can't take a whole list: its changes land in
// one approval transaction, capped at 50 guests. Nothing is seated here: the family solves next (the app does it
// straight away) and approves that draft as usual.
//
// While the imported guests are unseated, the approved plan breaks H5 ("confirmed but not seated"), so the validator
// refuses any draft made before the import. Only new guests: an id already stored is refused (no silent overwrite of
// a guest the approved plan seats; changing a guest goes through rsvp-late and approval). BatchWrite is not a
// transaction: a failure part-way leaves the earlier chunks stored, and a re-import names them as already present.

import { batchWrite } from '../lib/db.js';
import { parseGuest } from '../lib/guests.js';
import { seatingHandler } from '../lib/handler.js';
import { HttpError, json } from '../lib/http.js';
import { loadWedding } from '../lib/plans.js';
import { tableNames } from '../lib/tables.js';

export const MAX_IMPORT = 1000;
/** A wedding's whole guest list (every RSVP): the largest hall seats 1,600 (100 tables of 16). */
export const MAX_GUESTS = 2000;

export const handler = seatingHandler('import', async ({ weddingId, body }) => {
  const raw = body.guests;
  if (!Array.isArray(raw) || raw.length === 0) throw new HttpError(400, 'BAD_REQUEST', '"guests" must be a non-empty list');
  if (raw.length > MAX_IMPORT) throw new HttpError(400, 'BAD_REQUEST', `At most ${MAX_IMPORT} guests per import`);
  const guests = raw.map((g, i) => parseGuest(g, `guests[${i}]`));

  const { guests: stored } = await loadWedding(weddingId);
  if (stored.length + guests.length > MAX_GUESTS) throw new HttpError(400, 'BAD_REQUEST', `A wedding holds at most ${MAX_GUESTS} guests; it has ${stored.length}`);

  const known = new Set(stored.map((g) => g.guestId));
  const fresh = new Set<string>();
  const clashes: string[] = [];
  for (const g of guests) {
    if (fresh.has(g.guestId)) throw new HttpError(400, 'BAD_REQUEST', `Guest ${g.guestId} appears twice`);
    if (known.has(g.guestId)) clashes.push(g.name);
    fresh.add(g.guestId);
  }
  if (clashes.length > 0) throw new HttpError(409, 'ALREADY_PRESENT', `Already guests at this wedding: ${clashes.slice(0, 5).join(', ')}${clashes.length > 5 ? ` and ${clashes.length - 5} more` : ''}`, clashes);

  // A feud must name a real guest, or the solver would silently ignore it.
  for (const g of guests) {
    for (const other of g.incompatibleWith) {
      if (!known.has(other) && !fresh.has(other)) throw new HttpError(400, 'BAD_REQUEST', `${g.name}: "keep apart from" names an unknown guest ${other}`);
      if (other === g.guestId) throw new HttpError(400, 'BAD_REQUEST', `${g.name} can't be kept apart from themselves`);
    }
  }

  await batchWrite(tableNames().guests, guests.map((g) => ({ PutRequest: { Item: { weddingId, ...g } } })));
  const count = (r: string) => guests.filter((g) => g.rsvp === r).length;
  return json(201, { imported: guests.length, confirmed: count('CONFIRMED'), pending: count('PENDING'), declined: count('DECLINED'), households: new Set(guests.map((g) => g.householdId)).size });
});
