// "Add households" (DECISION #50, spec §10 "Add late RSVP"): one or more households in one submission. The server
// re-seats them around the approved plan (moving as few people as it can) and returns a DRAFT to approve or reject.
// A new wedding builds its whole guest list this way, a batch at a time. Ids are made here (#50.2).
import { useId, useState, type FormEvent } from 'react';
import { newGuestId, newHouseholdId } from '../lib/ids';
import type { Guest, Rsvp, Side } from '../lib/seating';
import { Button } from './Button';

const MAX_GUESTS = 50; // the server's per-request limit

interface Person {
  guestId: string;
  name: string;
  age: string;
  grandparent: boolean;
  wheelchair: boolean;
  walker: boolean;
  warm: boolean;
  rsvp: Rsvp;
  apart: string[];
}
interface Household {
  householdId: string;
  side: Side;
  people: Person[];
}

const person = (): Person => ({ guestId: newGuestId(), name: '', age: '', grandparent: false, wheelchair: false, walker: false, warm: false, rsvp: 'CONFIRMED', apart: [] });
const household = (): Household => ({ householdId: newHouseholdId(), side: 'BRIDE', people: [person()] });

interface Props {
  existing: readonly Guest[];
  /** Why the form can't be sent yet (e.g. no approved plan), or null. */
  blocked: string | null;
  busy: boolean;
  onSubmit: (guests: Guest[]) => void;
}

export function HouseholdForm({ existing, blocked, busy, onSubmit }: Props) {
  const [households, setHouseholds] = useState<Household[]>([household()]);
  const [error, setError] = useState<string | null>(null);
  const listId = useId();

  const everyone = households.flatMap((h) => h.people);
  const nameOf = new Map<string, string>([...existing.map((g) => [g.guestId, g.name] as const), ...everyone.filter((p) => p.name.trim()).map((p) => [p.guestId, p.name.trim()] as const)]);
  const options = [...existing.filter((g) => g.rsvp === 'CONFIRMED').map((g) => ({ id: g.guestId, name: g.name })), ...everyone.filter((p) => p.name.trim()).map((p) => ({ id: p.guestId, name: p.name.trim() }))];

  const update = (hi: number, fn: (h: Household) => Household) => setHouseholds((hs) => hs.map((h, i) => (i === hi ? fn(h) : h)));
  const updatePerson = (hi: number, pi: number, patch: Partial<Person>) => update(hi, (h) => ({ ...h, people: h.people.map((p, i) => (i === pi ? { ...p, ...patch } : p)) }));

  function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (everyone.length > MAX_GUESTS) return setError(`At most ${MAX_GUESTS} guests at a time. Send these in two batches.`);
    const unnamed = everyone.find((p) => !p.name.trim());
    if (unnamed) return setError('Every guest needs a name.');
    const badAge = everyone.find((p) => p.age.trim() && !(Number.isInteger(Number(p.age)) && Number(p.age) >= 0 && Number(p.age) <= 120));
    if (badAge) return setError(`${badAge.name}: age must be a whole number from 0 to 120.`);
    const guests: Guest[] = households.flatMap((h) =>
      h.people.map((p) => ({
        guestId: p.guestId,
        name: p.name.trim().replace(/\s+/g, ' '),
        householdId: h.householdId,
        side: h.side,
        ...(p.age.trim() ? { age: Number(p.age) } : {}),
        ...(p.grandparent ? { role: 'GRANDPARENT' as const } : {}),
        ...(p.warm ? { needsWarmth: true } : {}),
        wheelchair: p.wheelchair,
        mobilityLimited: p.walker && !p.wheelchair,
        incompatibleWith: p.apart.filter((id) => id !== p.guestId),
        rsvp: p.rsvp,
      })),
    );
    onSubmit(guests);
  }

  const reset = () => setHouseholds([household()]);

  return (
    <form onSubmit={submit} aria-labelledby="add-head" className="rounded-[var(--radius-card)] bg-paper-2 p-6 shadow-[var(--shadow-card)] sm:p-8">
      <h2 id="add-head" className="text-[clamp(1.6rem,1vw+1.2rem,2.2rem)]">
        Add households
      </h2>
      <p className="mt-2 max-w-[60ch] text-ink-2">
        A late RSVP, or your guest list a family at a time. Mehfil seats them around the approved plan and moves as few people as it can. You approve the result.
      </p>
      <datalist id={listId}>
        {options.map((o) => (
          <option key={o.id} value={`${o.name} (${o.id})`} />
        ))}
      </datalist>

      <div className="mt-6 grid gap-6">
        {households.map((h, hi) => (
          <fieldset key={h.householdId} className="m-0 rounded-xl border border-rule p-4 sm:p-5">
            <legend className="px-2 font-display text-xl">Household {hi + 1}</legend>
            <label className="flex flex-wrap items-center gap-3 text-sm text-ink-2">
              Side
              <select value={h.side} onChange={(e) => update(hi, (x) => ({ ...x, side: e.target.value as Side }))} className={field}>
                <option value="BRIDE">Bride’s</option>
                <option value="GROOM">Groom’s</option>
                <option value="BOTH">Both</option>
              </select>
            </label>

            <ul className="mt-4 grid list-none gap-4 p-0">
              {h.people.map((p, pi) => (
                <li key={p.guestId} className="grid gap-3 rounded-lg bg-paper-3/50 p-3">
                  <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_5rem_minmax(0,1fr)_auto]">
                    <label className="grid gap-1 text-sm text-ink-2">
                      Name
                      <input required value={p.name} onChange={(e) => updatePerson(hi, pi, { name: e.target.value })} placeholder="Harish Mehta" autoComplete="off" className={field} />
                    </label>
                    <label className="grid gap-1 text-sm text-ink-2">
                      Age
                      <input inputMode="numeric" value={p.age} onChange={(e) => updatePerson(hi, pi, { age: e.target.value })} className={field} />
                    </label>
                    <label className="grid gap-1 text-sm text-ink-2">
                      RSVP
                      <select value={p.rsvp} onChange={(e) => updatePerson(hi, pi, { rsvp: e.target.value as Rsvp })} className={field}>
                        <option value="CONFIRMED">Coming</option>
                        <option value="PENDING">Not sure yet</option>
                      </select>
                    </label>
                    {h.people.length > 1 && (
                      <Button variant="line" size="sm" className="self-end" onClick={() => update(hi, (x) => ({ ...x, people: x.people.filter((_, i) => i !== pi) }))} aria-label={`Remove ${p.name || 'this guest'}`}>
                        Remove
                      </Button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink-2">
                    <Check label="Grandparent" checked={p.grandparent} onChange={(v) => updatePerson(hi, pi, { grandparent: v })} />
                    <Check label="Needs a warm seat" checked={p.warm} onChange={(v) => updatePerson(hi, pi, { warm: v })} />
                    <Check label="Uses a wheelchair" checked={p.wheelchair} onChange={(v) => updatePerson(hi, pi, { wheelchair: v })} />
                    <Check label="Uses a walker or cane" checked={p.walker} onChange={(v) => updatePerson(hi, pi, { walker: v })} />
                  </div>
                  <div className="grid gap-1 text-sm text-ink-2">
                    <label htmlFor={`apart-${p.guestId}`}>Keep apart from</label>
                    <input
                      id={`apart-${p.guestId}`}
                      list={listId}
                      placeholder="Start typing a name"
                      autoComplete="off"
                      className={field}
                      onChange={(e) => {
                        const id = /\(([A-Za-z0-9_-]+)\)$/.exec(e.target.value)?.[1];
                        if (id && nameOf.has(id) && id !== p.guestId && !p.apart.includes(id)) {
                          updatePerson(hi, pi, { apart: [...p.apart, id] });
                          e.target.value = '';
                        }
                      }}
                    />
                    {p.apart.length > 0 && (
                      <ul className="mt-1 flex list-none flex-wrap gap-2 p-0">
                        {p.apart.map((id) => (
                          <li key={id}>
                            <button type="button" onClick={() => updatePerson(hi, pi, { apart: p.apart.filter((x) => x !== id) })} className="rounded-full border-0 bg-[oklch(36%_0.1_355)] px-3 py-1 text-xs text-ink focus-visible:outline-2 focus-visible:outline-focus" aria-label={`Stop keeping apart from ${nameOf.get(id) ?? id}`}>
                              {nameOf.get(id) ?? id} ✕
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap gap-3">
              <Button variant="line" size="sm" onClick={() => update(hi, (x) => ({ ...x, people: [...x.people, person()] }))}>
                Add a person
              </Button>
              {households.length > 1 && (
                <Button variant="line" size="sm" onClick={() => setHouseholds((hs) => hs.filter((_, i) => i !== hi))}>
                  Remove household
                </Button>
              )}
            </div>
          </fieldset>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button variant="line" onClick={() => setHouseholds((hs) => [...hs, household()])}>
          Add another household
        </Button>
        <Button type="submit" disabled={busy || blocked !== null}>
          {busy ? 'Seating…' : `Seat ${everyone.length} ${everyone.length === 1 ? 'guest' : 'guests'}`}
        </Button>
        <Button variant="line" onClick={reset} disabled={busy}>
          Clear
        </Button>
      </div>
      {blocked && <p className="mt-3 text-sm text-muted">{blocked}</p>}
      {error && (
        <p role="alert" className="mt-3 text-sm text-error-ink">
          {error}
        </p>
      )}
    </form>
  );
}

const field = 'h-10 rounded-lg border border-rule bg-paper px-3 text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-focus';

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-[var(--color-accent)]" />
      {label}
    </label>
  );
}
