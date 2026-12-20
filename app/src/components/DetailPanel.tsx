// Who sits at the selected table, by household, and why (the solver's fact-based explanations, spec §8).
// Each household row is a keyboard-accessible drag handle (DECISION #49, #51): focus it, press Space, move with the
// arrow keys onto another table, Space again to drop.
import { useDraggable } from '@dnd-kit/core';
import type { Guest, VenueTable } from '../lib/seating';
import { needsWarmth } from '../lib/rules';
import { units } from '../lib/seats';
import { ZONE_LABEL } from './Hall';
import { cn } from '../lib/cn';

interface Props {
  table: VenueTable;
  people: Guest[];
  explanations: Record<string, string[]> | null;
  handMoved: ReadonlySet<string>;
  draggable: boolean;
  /** For "Move to table" (#63): every table and its free seat units in the plan on screen. */
  tables: readonly VenueTable[];
  free: ReadonlyMap<string, number>;
  onMove: (householdId: string, from: string, to: string, guestId: string) => void;
  /** Open this guest in "Find a guest" (#63 gap "edit"). */
  onEdit?: (guestId: string) => void;
}

export function DetailPanel({ table, people, explanations, handMoved, draggable, tables, free, onMove, onEdit }: Props) {
  const used = people.reduce((n, g) => n + units(g), 0);
  const households = new Map<string, Guest[]>();
  for (const g of people) households.set(g.householdId, [...(households.get(g.householdId) ?? []), g]);

  return (
    <section aria-labelledby="table-head" className="rounded-[var(--radius-card)] bg-paper-2 p-6 shadow-[var(--shadow-card)]">
      <h2 id="table-head" className="text-[1.6rem]">
        {table.label}
      </h2>
      <p className="mt-1 text-sm text-ink-2">
        {ZONE_LABEL[table.zone]}
        {table.accessible ? `, step-free (${table.wheelchairSlots} wheelchair ${table.wheelchairSlots === 1 ? 'place' : 'places'})` : ''}. {used} of {table.seatUnits} seats used.
      </p>
      {people.length === 0 ? (
        <p className="mt-4 text-muted">Nobody sits here yet.</p>
      ) : (
        <ul className="mt-4 grid list-none grid-cols-1 gap-3 p-0">
          {[...households].map(([hid, members]) => (
            <HouseholdRow key={hid} householdId={hid} members={members} from={table.tableId} explanations={explanations} handMoved={handMoved} draggable={draggable} tables={tables} free={free} onMove={onMove} onEdit={onEdit} />
          ))}
        </ul>
      )}
      {draggable && people.length > 0 && <p className="mt-4 text-xs text-muted">Drag a household (or any chair on the map) to another table, or pick one under “Move to table”. A move that breaks a rule is refused.</p>}
    </section>
  );
}

function HouseholdRow({ householdId, members, from, explanations, handMoved, draggable, tables, free, onMove, onEdit }: { householdId: string; members: Guest[]; from: string; explanations: Record<string, string[]> | null; handMoved: ReadonlySet<string>; draggable: boolean; tables: readonly VenueTable[]; free: ReadonlyMap<string, number>; onMove: Props['onMove']; onEdit: Props['onEdit'] }) {
  const surname = members[0]?.name.split(' ').slice(-1)[0] ?? 'Household';
  const need = members.reduce((n, g) => n + units(g), 0);
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id: `household:${householdId}`, data: { householdId, guestId: members[0]?.guestId, from }, disabled: !draggable });
  return (
    <li className={cn('rounded-xl bg-paper-3/60 p-3', isDragging && 'opacity-40')}>
      <button
        ref={setNodeRef}
        type="button"
        {...listeners}
        {...attributes}
        disabled={!draggable}
        aria-label={`${surname} household, ${members.length} ${members.length === 1 ? 'guest' : 'guests'}. ${draggable ? 'Press space to pick up and move to another table.' : ''}`}
        className="flex w-full cursor-grab items-center justify-between rounded-lg border-0 bg-transparent p-0 text-left text-ink focus-visible:outline-2 focus-visible:outline-focus disabled:cursor-default"
      >
        <span className="font-display text-lg">{surname} household</span>
        {draggable && <span aria-hidden className="text-muted">⠿</span>}
      </button>
      <ul className="mt-1.5 grid list-none gap-1.5 p-0 text-sm">
        {members.map((g) => {
          const facts = [g.age ? `${g.age}` : null, g.wheelchair ? 'wheelchair' : null, g.mobilityLimited ? 'walker' : null, needsWarmth(g) ? 'needs warmth' : null, g.incompatibleWith.length ? 'in a feud' : null].filter(Boolean);
          const why = handMoved.has(g.guestId) ? ['Moved here by hand in this edit.'] : explanations?.[g.guestId];
          return (
            <li key={g.guestId}>
              {!onEdit ? (
                <span className="text-ink-2">{g.name}</span>
              ) : (
              <button type="button" onClick={() => onEdit(g.guestId)} className="cursor-pointer border-0 bg-transparent p-0 text-left text-ink-2 underline decoration-rule underline-offset-4 hover:text-gold-text focus-visible:outline-2 focus-visible:outline-focus" aria-label={`Edit ${g.name}`}>
                {g.name}
              </button>
              )}
              {facts.length > 0 && <span className="text-muted"> · {facts.join(', ')}</span>}
              {why && why.length > 0 && <span className="mt-0.5 block text-muted">{why.join(' ')}</span>}
            </li>
          );
        })}
      </ul>
      {draggable && (
        // Tap-to-move (#63): drag doesn't work with a finger, and a native select is easy on a phone and with a screen
        // reader. Tables without room are listed (the toast says why a move is refused) but marked.
        <label className="mt-2.5 flex flex-wrap items-center gap-2 text-sm text-ink-2">
          Move to table
          <select
            value=""
            onChange={(e) => e.target.value && onMove(householdId, from, e.target.value, members[0]?.guestId ?? '')}
            className="h-11 min-w-0 flex-1 rounded-lg border border-rule bg-paper px-3 text-ink focus-visible:outline-2 focus-visible:outline-focus"
            aria-label={`Move the ${surname} household to another table`}
          >
            <option value="">Choose a table…</option>
            {tables
              .filter((t) => t.tableId !== from)
              .map((t) => {
                const f = free.get(t.tableId) ?? 0;
                return (
                  <option key={t.tableId} value={t.tableId}>
                    {t.label} · {f >= need ? `${f} free` : 'full for them'}
                    {t.accessible ? ' · step-free' : ''}
                    {t.zone === 'WARM' ? ' · warm' : t.zone === 'DRAUGHT' ? ' · draughty' : ''}
                  </option>
                );
              })}
          </select>
        </label>
      )}
    </li>
  );
}
