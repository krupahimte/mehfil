// Edit / remove / pin one guest (DECISION #63, gap "edit"). The change goes through rsvp-late like a late RSVP:
// a DRAFT that moves as few people as it can, approved by the family. This file works out WHICH guests to send.
// "Keep apart" is symmetric for the solver (either side listing the other is enough), so removing a feud has to
// clear it on both guests, or it would silently stay in force.
import type { Guest } from './seating';

/** The guests to upsert for `edited` (same guestId as `before`), given the stored list. */
export function editChanges(stored: readonly Guest[], before: Guest, edited: Guest): Guest[] {
  const byId = new Map(stored.map((g) => [g.guestId, g]));
  const was = new Set(feudsOf(stored, before.guestId));
  const now = new Set(edited.incompatibleWith.filter((id) => id !== edited.guestId && byId.has(id)));
  const out: Guest[] = [{ ...edited, incompatibleWith: [...now].sort() }];
  // A feud dropped here must also go from the other guest's own list.
  for (const id of was) {
    if (now.has(id)) continue;
    const other = byId.get(id)!;
    if (other.incompatibleWith.includes(edited.guestId)) out.push({ ...other, incompatibleWith: other.incompatibleWith.filter((x) => x !== edited.guestId) });
  }
  return out;
}

/** Everyone this guest is kept apart from, whichever side wrote it down. */
export function feudsOf(stored: readonly Guest[], guestId: string): string[] {
  const me = stored.find((g) => g.guestId === guestId);
  const ids = new Set(me?.incompatibleWith ?? []);
  for (const g of stored) if (g.incompatibleWith.includes(guestId)) ids.add(g.guestId);
  ids.delete(guestId);
  return [...ids].sort();
}

/** Plain-words summary of what changed, for the confirmation line. */
export function describeEdit(before: Guest, after: Guest, tableLabel: (id: string) => string, groupOf: (householdId: string) => string[] = () => []): string[] {
  const out: string[] = [];
  if (before.householdId !== after.householdId) {
    const others = groupOf(after.householdId).filter((n) => n !== after.name);
    out.push(others.length ? `seated with ${others.join(', ')}` : 'seated on their own');
  }
  if (before.name !== after.name) out.push(`name ${after.name}`);
  if ((before.age ?? null) !== (after.age ?? null)) out.push(after.age === undefined ? 'no age' : `age ${after.age}`);
  if (before.side !== after.side) out.push(`${after.side === 'BOTH' ? 'both sides' : after.side === 'BRIDE' ? 'bride’s side' : 'groom’s side'}`);
  if (before.rsvp !== after.rsvp) out.push(after.rsvp === 'CONFIRMED' ? 'coming' : after.rsvp === 'PENDING' ? 'not sure yet' : 'not coming');
  if (before.pinnedTableId !== after.pinnedTableId) out.push(after.pinnedTableId ? `pinned to ${tableLabel(after.pinnedTableId)}` : 'no longer pinned');
  const flag = (k: 'wheelchair' | 'mobilityLimited' | 'needsWarmth', label: string) => {
    if (Boolean(before[k]) !== Boolean(after[k])) out.push(after[k] ? label : `no ${label}`);
  };
  flag('wheelchair', 'wheelchair');
  flag('mobilityLimited', 'walker or cane');
  flag('needsWarmth', 'warm seat');
  if ((before.role === 'GRANDPARENT') !== (after.role === 'GRANDPARENT')) out.push(after.role === 'GRANDPARENT' ? 'grandparent' : 'not a grandparent');
  return out;
}
