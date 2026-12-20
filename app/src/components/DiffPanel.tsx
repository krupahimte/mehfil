// A late-RSVP draft's diff (spec §10): who moved, from where to where, and why; vs what a fresh solve would move.
import type { Plan } from '../lib/api';
import type { Guest, VenueTable } from '../lib/seating';

export function DiffPanel({ draft, guests, tables }: { draft: Plan; guests: readonly Guest[]; tables: readonly VenueTable[] }) {
  const name = new Map(guests.map((g) => [g.guestId, g.name]));
  const label = new Map(tables.map((t) => [t.tableId, t.label]));
  const added = draft.guestChanges?.upsert ?? [];
  const moved = draft.diff ?? [];
  const m = draft.movement;
  return (
    <section aria-labelledby="diff-head" className="rounded-[var(--radius-card)] bg-paper-2 p-6 shadow-[var(--shadow-card)]">
      <h2 id="diff-head" className="text-[1.6rem]">
        What changes
      </h2>
      {added.length > 0 && (
        <p className="mt-2 text-ink-2">
          {added.filter((g) => g.rsvp !== 'DECLINED').length} {added.length === 1 ? 'guest' : 'guests'} added: {added.map((g) => g.name).join(', ')}.
        </p>
      )}
      <p className="mt-2 text-ink-2">
        {moved.length === 0 ? 'Nobody already seated has to move.' : `${moved.length} already-seated ${moved.length === 1 ? 'guest moves' : 'guests move'}.`}
        {m?.movedByFullSolve != null ? ` Seating everyone from scratch would have moved ${m.movedByFullSolve}.` : ''}
      </p>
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
