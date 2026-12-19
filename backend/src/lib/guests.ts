// Guest input checks and guestChanges (DECISION #40). Input comes from the family's form, so every field is checked
// and only known fields are kept; the solver's own rules (H1–H7) are checked later by the validator.

import { HttpError } from './http.js';
import type { Guest } from './seating.js';

/** Changes a DRAFT carries until it is approved: full guest records to write (added, changed or declined). */
export interface GuestChanges {
  upsert: Guest[];
}

const SIDES = ['BRIDE', 'GROOM', 'BOTH'] as const;
const ROLES = ['GRANDPARENT', 'PARENT', 'OTHER'] as const;
const RSVPS = ['CONFIRMED', 'PENDING', 'DECLINED'] as const;
const ID = /^[A-Za-z0-9_-]{1,64}$/;
export const MAX_GUEST_CHANGES = 50; // keeps the approval transaction well under DynamoDB's 100-item limit

function bad(path: string, what: string): never {
  throw new HttpError(400, 'BAD_REQUEST', `${path}: ${what}`);
}

export function parseGuest(x: unknown, path: string): Guest {
  if (x === null || typeof x !== 'object' || Array.isArray(x)) bad(path, 'must be an object');
  const o = x as Record<string, unknown>;
  const id = (k: string) => (typeof o[k] === 'string' && ID.test(o[k] as string) ? (o[k] as string) : bad(path, `"${k}" must be an id`));
  const bool = (k: string) => (typeof o[k] === 'boolean' ? (o[k] as boolean) : bad(path, `"${k}" must be true or false`));
  const oneOf = <T extends string>(k: string, allowed: readonly T[]) =>
    allowed.includes(o[k] as T) ? (o[k] as T) : bad(path, `"${k}" must be one of ${allowed.join(', ')}`);

  if (typeof o.name !== 'string' || o.name.trim().length === 0 || o.name.length > 100) bad(path, '"name" must be 1–100 characters');
  if (!Array.isArray(o.incompatibleWith) || !o.incompatibleWith.every((v) => typeof v === 'string' && ID.test(v))) {
    bad(path, '"incompatibleWith" must be a list of guest ids');
  }
  const g: Guest = {
    guestId: id('guestId'),
    name: o.name.trim(),
    householdId: id('householdId'),
    side: oneOf('side', SIDES),
    wheelchair: bool('wheelchair'),
    mobilityLimited: bool('mobilityLimited'),
    incompatibleWith: [...(o.incompatibleWith as string[])],
    rsvp: oneOf('rsvp', RSVPS),
  };
  if (o.age !== undefined) {
    if (typeof o.age !== 'number' || !Number.isInteger(o.age) || o.age < 0 || o.age > 120) bad(path, '"age" must be a whole number 0–120');
    g.age = o.age;
  }
  if (o.role !== undefined) g.role = oneOf('role', ROLES);
  if (o.needsWarmth !== undefined) g.needsWarmth = bool('needsWarmth');
  if (o.warmthPriority !== undefined) {
    if (typeof o.warmthPriority !== 'number' || !(o.warmthPriority > 0) || o.warmthPriority > 10) bad(path, '"warmthPriority" must be a number in (0, 10]');
    g.warmthPriority = o.warmthPriority;
  }
  if (o.pinnedTableId !== undefined) g.pinnedTableId = id('pinnedTableId');
  return g;
}

/** Stored guests with the changes applied: upserts replace by guestId or are appended. Order is irrelevant (the solver canonicalises). */
export function applyGuestChanges(guests: readonly Guest[], changes: GuestChanges | undefined): Guest[] {
  if (!changes || changes.upsert.length === 0) return [...guests];
  const byId = new Map(guests.map((g) => [g.guestId, g]));
  for (const g of changes.upsert) byId.set(g.guestId, g);
  return [...byId.values()];
}
