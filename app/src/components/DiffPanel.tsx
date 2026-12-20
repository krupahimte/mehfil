// A late-RSVP draft's diff (spec §10): who moved, from where to where, and why; vs what a fresh solve would move.
// The headline (DECISION #60) is counted from the approved plan and the draft; the time only when it is known.
import type { Plan } from '../lib/api';
import { diffCounts, diffHeadline } from '../lib/diff';
import type { Guest, VenueTable } from '../lib/seating';

interface Props {
  draft: Plan;
  /** The approved plan the draft was built on. */
  approved: Plan;
  guests: readonly Guest[];
  tables: readonly VenueTable[];
  /** Re-solve time, known only right after the late RSVP (#60 3A). */
  ms: number | null;
}

export function DiffPanel({ draft, approved, guests, tables, ms }: Props) {
  const name = new Map(guests.map((g) => [g.guestId, g.name]));
  const label = new Map(tables.map((t) => [t.tableId, t.label]));
  const added = draft.guestChanges?.upsert ?? [];
  const coming = added.filter((g) => g.rsvp !== 'DECLINED');
  const moved = draft.diff ?? [];
  const [headline, compare] = diffHeadline(diffCounts(approved.assignment, draft.assignment), draft.movement?.movedByFullSolve, ms);
  return (
    <section aria-labelledby="diff-head" className="rounded-[var(--radius-card)] bg-paper-2 p-6 shadow-[var(--shadow-card)]">
      <h2 id="diff-head" className="text-[1.6rem]">
        What changes
      </h2>
      <p className="mt-3 font-display text-[1.35rem] leading-snug text-ink [text-wrap:balance]">{headline}</p>
      {compare && <p className="mt-1 text-ink-2">{compare}</p>}
      {coming.length > 0 && (
        <p className="mt-2 text-ink-2">
          {coming.length} {coming.length === 1 ? 'guest' : 'guests'} added: {coming.map((g) => g.name).join(', ')}.
        </p>
      )}
      {moved.length > 0 && (
        <ul className="mt-3 grid max-h-72 list-none gap-2 overflow-auto p-0 pr-2 text-sm">
          {moved.map((mv) => (
            <li key={mv.guestId}>
              <span className="text-ink">{name.get(mv.guestId) ?? mv.guestId}</span>
              <span className="text-muted">
                {' '}
                {label.get(mv.from) ?? mv.from} → {label.get(mv.to) ?? mv.to}
              </span>
              <span className="block text-ink-2">{mv.reason}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
