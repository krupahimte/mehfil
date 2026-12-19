// The venue map (#49, §10 of the spec): 42 round tables at their (x, y) grid positions, heaters along the top wall,
// the draughty entrance along the bottom, chairs coloured by who sits there. Read-only for now; drag comes next.
import type { Assignment, Guest, VenueTable } from '../lib/seating';
import { chairs, seatKind, seatsByTable, units } from '../lib/seats';
import { cn } from '../lib/cn';

interface Props {
  tables: readonly VenueTable[];
  guests: readonly Guest[];
  assignment: Assignment | undefined;
}

const ZONE_LABEL = { WARM: 'warm, by the heaters', STANDARD: 'standard', DRAUGHT: 'by the entrance' } as const;

export function Hall({ tables, guests, assignment }: Props) {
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
          const used = people.reduce((n, g) => n + units(g), 0);
          return (
            <li
              key={t.tableId}
              style={{ gridColumn: t.x + 1, gridRow: t.y + 1 }}
              className="relative grid aspect-square place-items-center [container-type:inline-size]"
              aria-label={`${t.label}, ${ZONE_LABEL[t.zone]}${t.accessible ? ', step-free' : ''}: ${assignment ? `${people.length} guests, ${used} of ${t.seatUnits} seats` : 'empty'}`}
            >
              <div className="pointer-events-none absolute inset-0" aria-hidden>
                {chairs(people, t.seatUnits).map((c, i) => (
                  <span key={i} className={cn('seat', c.wide && 'seat--wide', c.guest && `seat--${seatKind(c.guest)}`)} style={{ ['--a' as string]: `${c.angle}deg` }} />
                ))}
              </div>
              <span
                className={cn(
                  'relative grid aspect-square w-[62%] place-items-center rounded-full text-[clamp(0.65rem,2.2cqi+0.4rem,0.95rem)] font-semibold text-ink-2',
                  'bg-[radial-gradient(circle_at_40%_35%,var(--color-paper-3),var(--color-cloth))] shadow-[inset_0_0_0_2px_var(--color-cloth-rim)]',
                  t.zone === 'WARM' && 'bg-[radial-gradient(circle_at_40%_35%,var(--color-cloth-warm),var(--color-cloth))]',
                  t.zone === 'DRAUGHT' && 'bg-none bg-cloth-draught',
                  t.accessible && 'shadow-[inset_0_0_0_2px_var(--color-cloth-rim),0_0_0_3px_var(--color-seat-wheel)]',
                )}
                aria-hidden
              >
                {Number(t.tableId.slice(1))}
              </span>
            </li>
          );
        })}
      </ol>

      <div className="mt-4 grid h-12 place-items-center rounded-b-2xl bg-gradient-to-t from-cold to-transparent text-ink-2" aria-hidden>
        <span className="border-x-[5px] border-gold-deep px-10 font-display text-lg">Entrance, the draughty side</span>
      </div>
    </div>
  );
}

export function HallLegend() {
  const chairsKey = [
    ['elder', 'Grandparent or needs warmth'],
    ['wheel', 'Wheelchair'],
    ['feud', 'In a feud'],
    ['guest', 'Guest'],
  ] as const;
  return (
    <dl className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
      {chairsKey.map(([k, label]) => (
        <div key={k} className="flex items-center gap-2">
          <dt className={cn('seat !static !translate-none !transform-none h-2.5 w-3.5', `seat--${k}`)} />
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
