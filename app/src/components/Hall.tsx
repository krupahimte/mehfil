// The venue map (#49, spec §10): 42 round tables at their (x, y) grid positions, heaters along the top wall, the
// draughty entrance along the bottom, chairs coloured by who sits there.
// Drag (#49, #51): a chair is a pointer drag handle for its guest's whole household; every table is a drop target.
// Chairs are not keyboard stops (420 of them); keyboard users drag the household rows in the table panel instead.
import { useDraggable, useDroppable } from '@dnd-kit/core';
import type { Assignment, Guest, VenueTable } from '../lib/seating';
import { chairs, seatKind, seatsByTable, units, type Chair } from '../lib/seats';
import { cn } from '../lib/cn';

export interface HallProps {
  tables: readonly VenueTable[];
  guests: readonly Guest[];
  assignment: Assignment | undefined;
  selectedTable: string | null;
  onSelectTable: (tableId: string) => void;
  /** Guests to mark as moved (late-RSVP diff, hand edits). */
  moved: ReadonlySet<string>;
  /** Table that just refused a drop (red ring). */
  refused: string | null;
  /** Dim every table this returns false for (view filters). */
  show?: (t: VenueTable, people: Guest[]) => boolean;
  draggable: boolean;
  /** Give moved chairs a view-transition name so they glide between tables on the before/after switch (#60). */
  glide?: boolean;
}

export const ZONE_LABEL = { WARM: 'warm, by the heaters', STANDARD: 'standard', DRAUGHT: 'by the entrance' } as const;

export function Hall({ tables, guests, assignment, selectedTable, onSelectTable, moved, refused, show, draggable, glide = false }: HallProps) {
  const seated = seatsByTable(assignment, guests, tables);
  const cols = Math.max(...tables.map((t) => t.x)) + 1;
  const rows = Math.max(...tables.map((t) => t.y)) + 1;

  return (
    <div className="rounded-[24px] bg-marble p-3 shadow-[0_0_0_1.5px_var(--color-gold-deep),0_0_120px_var(--color-glow-soft)] sm:p-5">
      <div className="mb-4 flex h-10 items-center justify-around rounded-t-2xl bg-gradient-to-b from-glow to-transparent" aria-hidden>
        {Array.from({ length: 4 }, (_, i) => (
          <span key={i} className="h-2.5 w-10 rounded-full bg-flame-2 shadow-[0_0_24px_8px_var(--color-glow)]" />
        ))}
      </div>
      <p className="sr-only">Heaters along the top wall. Entrance along the bottom.</p>

      <ol className="grid list-none gap-x-1 gap-y-2 p-0 sm:gap-x-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, auto)` }}>
        {tables.map((t) => {
          const people = seated.get(t.tableId) ?? [];
          return (
            <TableCell
              key={t.tableId}
              table={t}
              people={people}
              planned={Boolean(assignment)}
              selected={selectedTable === t.tableId}
              refused={refused === t.tableId}
              dim={show ? !show(t, people) : false}
              moved={moved}
              draggable={draggable}
              glide={glide}
              onSelect={() => onSelectTable(t.tableId)}
            />
          );
        })}
      </ol>

      <div className="mt-4 grid h-12 place-items-center rounded-b-2xl bg-gradient-to-t from-cold to-transparent text-ink-2" aria-hidden>
        <span className="border-x-[5px] border-gold-deep px-10 font-display text-lg">Entrance, the draughty side</span>
      </div>
    </div>
  );
}

interface CellProps {
  table: VenueTable;
  people: Guest[];
  planned: boolean;
  selected: boolean;
  refused: boolean;
  dim: boolean;
  moved: ReadonlySet<string>;
  draggable: boolean;
  glide: boolean;
  onSelect: () => void;
}

function TableCell({ table: t, people, planned, selected, refused, dim, moved, draggable, glide, onSelect }: CellProps) {
  const { setNodeRef, isOver } = useDroppable({ id: `table:${t.tableId}`, data: { tableId: t.tableId } });
  const used = people.reduce((n, g) => n + units(g), 0);
  const label = `${t.label}, ${ZONE_LABEL[t.zone]}${t.accessible ? ', step-free' : ''}: ${planned ? `${people.length} guests, ${used} of ${t.seatUnits} seats` : 'empty'}`;

  return (
    <li
      ref={setNodeRef}
      style={{ gridColumn: t.x + 1, gridRow: t.y + 1 }}
      className={cn('relative grid aspect-square place-items-center transition-opacity duration-500 [container-type:inline-size]', dim && 'opacity-25')}
    >
      <div className="absolute inset-0">
        {chairs(people, t.seatUnits).map((c, i) => (
          <ChairEl key={c.guest?.guestId ?? `e${i}`} chair={c} tableId={t.tableId} moved={c.guest ? moved.has(c.guest.guestId) : false} draggable={draggable} glide={glide} />
        ))}
      </div>
      <button
        type="button"
        onClick={onSelect}
        aria-label={label}
        aria-pressed={selected}
        className={cn(
          'relative grid aspect-square w-[62%] cursor-pointer place-items-center rounded-full border-0 p-0 text-[clamp(0.65rem,2.2cqi+0.4rem,0.95rem)] font-semibold text-ink-2',
          // On a touchscreen the whole tile is the tap target (#63), not just the cloth: ~45 px on a 375 px phone.
          "pointer-coarse:before:absolute pointer-coarse:before:-inset-[30%] pointer-coarse:before:rounded-full pointer-coarse:before:content-['']",
          'bg-[radial-gradient(circle_at_40%_35%,var(--color-paper-3),var(--color-cloth))] shadow-[inset_0_0_0_2px_var(--color-cloth-rim)] transition-shadow duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus',
          t.zone === 'WARM' && 'bg-[radial-gradient(circle_at_40%_35%,var(--color-cloth-warm),var(--color-cloth))]',
          t.zone === 'DRAUGHT' && 'bg-none bg-cloth-draught',
          t.accessible && 'shadow-[inset_0_0_0_2px_var(--color-cloth-rim),0_0_0_3px_var(--color-seat-wheel)]',
          (selected || isOver) && 'shadow-[inset_0_0_0_2px_var(--color-cloth-rim),0_0_0_4px_var(--color-gold-line)]',
          refused && 'shadow-[inset_0_0_0_2px_var(--color-cloth-rim),0_0_0_5px_var(--color-error)]',
        )}
      >
        {Number(t.tableId.slice(1))}
      </button>
    </li>
  );
}

function ChairEl({ chair: c, tableId, moved, draggable, glide }: { chair: Chair; tableId: string; moved: boolean; draggable: boolean; glide: boolean }) {
  const g = c.guest;
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: `chair:${g?.guestId ?? `${tableId}-empty`}`,
    data: g ? { householdId: g.householdId, guestId: g.guestId, from: tableId } : undefined,
    disabled: !g || !draggable,
  });
  return (
    <span
      ref={setNodeRef}
      {...(g && draggable ? listeners : {})}
      aria-hidden
      title={g ? `${g.name}: drag to move their household` : undefined}
      className={cn(
        'seat',
        c.wide && 'seat--wide',
        g && `seat--${moved ? 'moved' : seatKind(g)}`,
        // A 6 px chair can't be picked up with a finger: on a touchscreen taps go to the table, and households move
        // with "Move to table" in the side panel (#63).
        g && draggable ? 'pointer-events-auto cursor-grab touch-none hover:shadow-[0_0_0_2px_var(--color-focus)] pointer-coarse:pointer-events-none' : 'pointer-events-none',
        isDragging && 'opacity-40',
      )}
      style={{ ['--a' as string]: `${c.angle}deg`, ...(glide && moved && g ? { viewTransitionName: `seat-${g.guestId.replace(/[^A-Za-z0-9_-]/g, '_')}` } : {}) }}
    />
  );
}

export function HallLegend() {
  const key = [
    ['elder', 'Grandparent or needs warmth'],
    ['wheel', 'Wheelchair'],
    ['feud', 'In a feud'],
    ['guest', 'Guest'],
    ['moved', 'Moved in this draft'],
  ] as const;
  return (
    <dl className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
      {key.map(([k, label]) => (
        <div key={k} className="flex items-center gap-2">
          <dt className={cn('h-2.5 w-3.5 rounded-[3px]', `seat--${k}`)} style={{ background: 'var(--c)' }} />
          <dd className="m-0">{label}</dd>
        </div>
      ))}
      <div className="flex items-center gap-2">
        <dt className="size-3.5 rounded-full shadow-[0_0_0_2px_var(--color-seat-wheel)]" />
        <dd className="m-0">Step-free table</dd>
      </div>
    </dl>
  );
}
