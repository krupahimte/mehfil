// "Find a guest" (DECISION #63, gap "edit"): search the whole list (seated or not), then fix a name or age, change an
// RSVP, the comfort flags or a feud, pin them to a table, or remove them. Each save is a late-RSVP DRAFT that moves
// as few people as it can, approved like any other.
import { useId, useMemo, useState } from 'react';
import { feudsOf } from '../lib/guestEdit';
import { newHouseholdId } from '../lib/ids';
import type { Guest, Rsvp, Side, VenueTable } from '../lib/seating';
import { Button } from './Button';

interface Props {
  guests: readonly Guest[];
  tables: readonly VenueTable[];
  /** Where each seated guest sits in the plan on screen (to say "now at Table 9"). */
  seatOf: ReadonlyMap<string, string>;
  /** Why editing can't happen now (no approved plan, a draft waiting), or null. */
  blocked: string | null;
  busy: boolean;
  selectedId: string | null;
  onSelect: (guestId: string | null) => void;
  onSave: (before: Guest, after: Guest) => void;
  onRemove: (guest: Guest) => void;
}

const field = 'h-10 rounded-lg border border-rule bg-paper px-3 text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-focus';

export function GuestEditor({ guests, tables, seatOf, blocked, busy, selectedId, onSelect, onSave, onRemove }: Props) {
  const [query, setQuery] = useState('');
  const id = useId();
  const active = guests.filter((g) => g.rsvp !== 'DECLINED');
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return active.filter((g) => g.name.toLowerCase().includes(q)).slice(0, 8);
  }, [query, active]);
  const selected = selectedId ? guests.find((g) => g.guestId === selectedId) : undefined;
  const label = (tid: string) => tables.find((t) => t.tableId === tid)?.label ?? tid;

  return (
    <section id="guest-editor" aria-labelledby={`${id}-head`} tabIndex={-1} className="rounded-[var(--radius-card)] bg-paper-2 p-6 shadow-[var(--shadow-card)] focus:outline-none sm:p-8">
      <h2 id={`${id}-head`} className="text-[clamp(1.6rem,1vw+1.2rem,2.2rem)]">
        Find a guest
      </h2>
      <p className="mt-2 max-w-[62ch] text-ink-2">Fix a name or an age, change an RSVP, add or drop a feud, pin someone to a table, or take them off the list. Mehfil re-seats around the approved plan and you approve the result.</p>

      <label htmlFor={`${id}-q`} className="mt-5 block text-sm text-ink-2">
        Name
      </label>
      <input id={`${id}-q`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Start typing a name" autoComplete="off" className={`${field} mt-1 w-full max-w-[28rem]`} />
      {matches.length > 0 && (
        <ul className="mt-2 grid max-w-[28rem] list-none gap-1 p-0">
          {matches.map((g) => (
            <li key={g.guestId}>
              <button
                type="button"
                onClick={() => {
                  onSelect(g.guestId);
                  setQuery('');
                }}
                className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border-0 bg-paper-3/60 px-3 text-left text-ink hover:bg-paper-3 focus-visible:outline-2 focus-visible:outline-focus"
              >
                <span>{g.name}</span>
                <span className="text-sm text-muted">{seatOf.get(g.guestId) ? label(seatOf.get(g.guestId)!) : g.rsvp === 'PENDING' ? 'not sure yet' : 'not seated'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {query.trim().length >= 2 && matches.length === 0 && <p className="mt-2 text-sm text-muted">Nobody on the list matches “{query.trim()}”.</p>}

      {selected && <EditForm key={selected.guestId} guest={selected} guests={guests} tables={tables} seat={seatOf.get(selected.guestId)} label={label} blocked={blocked} busy={busy} onCancel={() => onSelect(null)} onSave={onSave} onRemove={onRemove} />}
    </section>
  );
}

function EditForm({ guest, guests, tables, seat, label, blocked, busy, onCancel, onSave, onRemove }: { guest: Guest; guests: readonly Guest[]; tables: readonly VenueTable[]; seat: string | undefined; label: (id: string) => string; blocked: string | null; busy: boolean; onCancel: () => void; onSave: Props['onSave']; onRemove: Props['onRemove'] }) {
  const [name, setName] = useState(guest.name);
  const [age, setAge] = useState(guest.age === undefined ? '' : String(guest.age));
  const [side, setSide] = useState<Side>(guest.side);
  const [rsvp, setRsvp] = useState<Rsvp>(guest.rsvp);
  const [gp, setGp] = useState(guest.role === 'GRANDPARENT');
  const [warm, setWarm] = useState(Boolean(guest.needsWarmth));
  const [wc, setWc] = useState(guest.wheelchair);
  const [walker, setWalker] = useState(guest.mobilityLimited);
  const [pin, setPin] = useState(guest.pinnedTableId ?? '');
  const [apart, setApart] = useState<string[]>(feudsOf(guests, guest.guestId));
  // "Seat with" (#63 3A): joining someone's group = taking their householdId, so the household rule (H4) keeps them together.
  const [hh, setHh] = useState(guest.householdId);
  const [error, setError] = useState<string | null>(null);
  const listId = useId();
  const nameOf = new Map(guests.map((g) => [g.guestId, g.name]));
  const household = guests.filter((g) => g.householdId === guest.householdId && g.guestId !== guest.guestId && g.rsvp !== 'DECLINED');
  const group = guests.filter((g) => g.householdId === hh && g.guestId !== guest.guestId && g.rsvp !== 'DECLINED');
  const seatWithId = useId();

  function save() {
    setError(null);
    const n = name.trim().replace(/\s+/g, ' ');
    if (!n) return setError('A guest needs a name.');
    if (age.trim() && !(Number.isInteger(Number(age)) && Number(age) >= 0 && Number(age) <= 120)) return setError('Age must be a whole number from 0 to 120.');
    const { age: _a, role: _r, needsWarmth: _w, pinnedTableId: _p, ...rest } = guest;
    const after: Guest = {
      ...rest,
      name: n,
      side,
      rsvp,
      ...(age.trim() ? { age: Number(age) } : {}),
      ...(gp ? { role: 'GRANDPARENT' as const } : guest.role && guest.role !== 'GRANDPARENT' ? { role: guest.role } : {}),
      ...(warm ? { needsWarmth: true } : {}),
      wheelchair: wc,
      mobilityLimited: walker && !wc,
      householdId: hh,
      incompatibleWith: apart,
      ...(pin ? { pinnedTableId: pin } : {}),
    };
    onSave(guest, after);
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="mt-6 grid gap-4 rounded-xl border border-rule p-4 sm:p-5"
      aria-label={`Edit ${guest.name}`}
    >
      <div>
        <p className="m-0 font-display text-xl text-ink">{guest.name}</p>
        <p className="m-0 text-sm text-muted">
          {seat ? `At ${label(seat)}` : 'Not seated'}
          {household.length > 0 ? `, with ${household.map((g) => g.name).join(', ')}` : ''}.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_5rem_minmax(0,1fr)_minmax(0,1fr)]">
        <label className="grid gap-1 text-sm text-ink-2">
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" className={field} />
        </label>
        <label className="grid gap-1 text-sm text-ink-2">
          Age
          <input inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value)} className={field} />
        </label>
        <label className="grid gap-1 text-sm text-ink-2">
          Side
          <select value={side} onChange={(e) => setSide(e.target.value as Side)} className={field}>
            <option value="BRIDE">Bride’s</option>
            <option value="GROOM">Groom’s</option>
            <option value="BOTH">Both</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm text-ink-2">
          RSVP
          <select value={rsvp} onChange={(e) => setRsvp(e.target.value as Rsvp)} className={field}>
            <option value="CONFIRMED">Coming</option>
            <option value="PENDING">Not sure yet</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink-2">
        {(
          [
            ['Grandparent', gp, setGp],
            ['Needs a warm seat', warm, setWarm],
            ['Uses a wheelchair', wc, setWc],
            ['Uses a walker or cane', walker, setWalker],
          ] as const
        ).map(([l, v, set]) => (
          <label key={l} className="flex min-h-11 cursor-pointer items-center gap-2">
            <input type="checkbox" checked={v} onChange={(e) => set(e.target.checked)} className="size-4 accent-[var(--color-accent)]" />
            {l}
          </label>
        ))}
      </div>
      <div className="grid max-w-[28rem] gap-1 text-sm text-ink-2">
        <label htmlFor={`${seatWithId}-in`}>Seat with</label>
        <datalist id={seatWithId}>
          {guests
            .filter((g) => g.householdId !== hh && g.guestId !== guest.guestId && g.rsvp !== 'DECLINED')
            .map((g) => (
              <option key={g.guestId} value={`${g.name} (${g.guestId})`} />
            ))}
        </datalist>
        <input
          id={`${seatWithId}-in`}
          list={seatWithId}
          placeholder="A friend or relative to sit beside"
          autoComplete="off"
          className={field}
          onChange={(e) => {
            const pick = /\(([A-Za-z0-9_-]+)\)$/.exec(e.target.value)?.[1];
            const other = pick ? guests.find((g) => g.guestId === pick) : undefined;
            if (other && other.guestId !== guest.guestId) {
              setHh(other.householdId);
              e.target.value = '';
            }
          }}
        />
        <p className="m-0 text-xs text-muted">
          {group.length > 0 ? `Sits at one table with ${group.map((g) => g.name).join(', ')}.` : 'Sits in a group of their own.'}{' '}
          {group.length > 0 && (
            <button type="button" onClick={() => setHh(newHouseholdId())} className="cursor-pointer border-0 bg-transparent p-0 text-xs text-gold-text underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-focus">
              Seat them on their own
            </button>
          )}
        </p>
        <span className="text-xs text-muted">Everyone in a group sits at the same table, like a household.</span>
      </div>
      <label className="grid max-w-[28rem] gap-1 text-sm text-ink-2">
        Pin to a table
        <select value={pin} onChange={(e) => setPin(e.target.value)} className={field}>
          <option value="">No pin, Mehfil chooses</option>
          {tables.map((t) => (
            <option key={t.tableId} value={t.tableId}>
              {t.label}
            </option>
          ))}
        </select>
        <span className="text-xs text-muted">A pin is a rule: their whole household sits there, or the plan can’t be made.</span>
      </label>
      <div className="grid max-w-[28rem] gap-1 text-sm text-ink-2">
        <label htmlFor={`${listId}-in`}>Keep apart from</label>
        <datalist id={listId}>
          {guests
            .filter((g) => g.guestId !== guest.guestId && g.rsvp !== 'DECLINED' && !apart.includes(g.guestId))
            .map((g) => (
              <option key={g.guestId} value={`${g.name} (${g.guestId})`} />
            ))}
        </datalist>
        <input
          id={`${listId}-in`}
          list={listId}
          placeholder="Start typing a name"
          autoComplete="off"
          className={field}
          onChange={(e) => {
            const pick = /\(([A-Za-z0-9_-]+)\)$/.exec(e.target.value)?.[1];
            if (pick && nameOf.has(pick) && pick !== guest.guestId && !apart.includes(pick)) {
              setApart([...apart, pick]);
              e.target.value = '';
            }
          }}
        />
        {apart.length > 0 && (
          <ul className="mt-1 flex list-none flex-wrap gap-2 p-0">
            {apart.map((a) => (
              <li key={a}>
                <button type="button" onClick={() => setApart(apart.filter((x) => x !== a))} className="min-h-8 rounded-full border-0 bg-[oklch(36%_0.1_355)] px-3 py-1 text-xs text-ink focus-visible:outline-2 focus-visible:outline-focus" aria-label={`Stop keeping apart from ${nameOf.get(a) ?? a}`}>
                  {nameOf.get(a) ?? a} ✕
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={busy || blocked !== null}>
          {busy ? 'Re-seating…' : 'Save and re-seat'}
        </Button>
        <Button variant="line" onClick={() => onRemove(guest)} disabled={busy || blocked !== null}>
          Remove from the list
        </Button>
        <Button variant="line" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
      </div>
      {blocked && <p className="m-0 text-sm text-muted">{blocked}</p>}
      {error && (
        <p role="alert" className="m-0 text-sm text-error-ink">
          {error}
        </p>
      )}
    </form>
  );
}
