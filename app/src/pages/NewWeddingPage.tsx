// /new — "Start a new wedding" (DECISION #50.1): name it, pick the size of the hall (#57: four presets or Custom
// sliders), and POST /seating/wedding makes an empty wedding you own. A form (not an automatic create on page load), so
// a stray link visit creates nothing. The server checks the sizes again (backend/src/lib/venue.ts HALL_LIMITS).
import { useEffect, useId, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '../components/Button';
import { ApiError, api } from '../lib/api';
import { cn } from '../lib/cn';

interface Hall {
  tableCount: number;
  seatsPerTable: number;
}

// Same numbers as backend/src/lib/venue.ts (the browser does not import backend code).
const LIMITS = { tableCount: { min: 10, max: 100 }, seatsPerTable: { min: 6, max: 16 } } as const;

const PRESETS: { id: string; name: string; hall: Hall; note: string }[] = [
  { id: 'small', name: 'Small', hall: { tableCount: 30, seatsPerTable: 10 }, note: 'A home or a small banquet room' },
  { id: 'medium', name: 'Medium', hall: { tableCount: 42, seatsPerTable: 10 }, note: 'The same hall as the Patil wedding' },
  { id: 'large', name: 'Large', hall: { tableCount: 60, seatsPerTable: 10 }, note: 'A hotel ballroom' },
  { id: 'grand', name: 'Grand', hall: { tableCount: 80, seatsPerTable: 10 }, note: 'A lawn or a convention hall' },
];

const seats = (h: Hall) => h.tableCount * h.seatsPerTable;

export function NewWeddingPage() {
  useEffect(() => {
    document.title = 'New wedding · Mehfil'; // DECISION #62
  }, []);
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [choice, setChoice] = useState('medium');
  const [custom, setCustom] = useState<Hall>({ tableCount: 42, seatsPerTable: 10 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hall = choice === 'custom' ? custom : PRESETS.find((p) => p.id === choice)!.hall;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api.createWedding(name.trim() || undefined, hall);
      navigate(`/w/${r.weddingId}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1360px] px-5 pb-24 sm:px-10">
      <header className="flex items-center justify-between py-6">
        <Link to="/weddings" className="font-display text-2xl text-ink no-underline focus-visible:outline-2 focus-visible:outline-focus">
          Mehfil
        </Link>
      </header>
      <section className="max-w-[44rem] pt-10">
        <h1 className="text-[clamp(2.75rem,5vw+1rem,5.25rem)]">Start a new wedding.</h1>
        <p className="mt-4 text-[clamp(1.125rem,0.35vw+1rem,1.375rem)] text-ink-2">
          Pick the size of your hall. The front row is by the heaters, the back row by the draughty entrance, and the tables on both aisles are step-free. Then add your guests a household at a time, and Mehfil seats them by the same rules as the demo.
        </p>
        <form onSubmit={submit} className="mt-10 grid max-w-[36rem] gap-8">
          <label className="grid gap-2 text-ink-2">
            What should we call it?
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              placeholder="Asha & Rohan, 14 January"
              autoComplete="off"
              className="h-12 rounded-xl border border-rule bg-paper-2 px-4 text-lg text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-focus"
            />
          </label>

          <fieldset className="grid gap-3">
            <legend className="mb-3 text-ink-2">How big is the hall?</legend>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {PRESETS.map((p) => (
                <SizeOption key={p.id} id={p.id} choice={choice} onChoose={setChoice} title={p.name} detail={`${p.hall.tableCount} tables of ${p.hall.seatsPerTable} · ${seats(p.hall)} seats`} note={p.note} />
              ))}
              <SizeOption id="custom" choice={choice} onChoose={setChoice} title="Custom" detail="Set the tables and seats yourself" note="Every table the same size" className="sm:col-span-2" />
            </div>

            {choice === 'custom' && (
              <div className="mt-2 grid gap-5 rounded-[var(--radius-card)] bg-paper-2 p-5">
                <Slider label="Tables" value={custom.tableCount} {...LIMITS.tableCount} onChange={(v) => setCustom((c) => ({ ...c, tableCount: v }))} />
                <Slider label="Seats at each table" value={custom.seatsPerTable} {...LIMITS.seatsPerTable} onChange={(v) => setCustom((c) => ({ ...c, seatsPerTable: v }))} />
              </div>
            )}

            <p className="mt-1 text-ink" aria-live="polite">
              <span className="font-display text-2xl text-gold-text tabular-nums">{seats(hall)}</span> seats: {hall.tableCount} tables of {hall.seatsPerTable}. A wheelchair takes the room of 2 seats.
            </p>
          </fieldset>

          <div>
            <Button type="submit" disabled={busy}>
              {busy ? 'Setting up the hall…' : 'Create the wedding'}
            </Button>
          </div>
          {error && (
            <p role="alert" className="text-error-ink">
              {error}
            </p>
          )}
        </form>
      </section>
    </div>
  );
}

function SizeOption({ id, choice, onChoose, title, detail, note, className }: { id: string; choice: string; onChoose: (id: string) => void; title: string; detail: string; note: string; className?: string }) {
  const checked = choice === id;
  return (
    <label
      className={cn(
        'grid cursor-pointer grid-cols-[1.25rem_1fr] gap-x-3 rounded-xl bg-paper-2 p-4 shadow-[inset_0_0_0_1.5px_var(--color-rule)] transition-shadow has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus',
        checked && 'shadow-[inset_0_0_0_1.5px_var(--color-gold-line)]',
        className,
      )}
    >
      <input type="radio" name="hall-size" value={id} checked={checked} onChange={() => onChoose(id)} className="mt-1.5 size-4 accent-[var(--color-accent)]" />
      <span>
        <span className="block font-display text-xl text-ink">{title}</span>
        <span className="block text-sm text-ink-2">{detail}</span>
        <span className="block text-sm text-muted">{note}</span>
      </span>
    </label>
  );
}

function Slider({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="text-ink-2">
          {label}
        </label>
        <output htmlFor={id} className="font-display text-xl text-ink tabular-nums">
          {value}
        </output>
      </div>
      <input id={id} type="range" min={min} max={max} step={1} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-[var(--color-accent)]" />
      <div className="flex justify-between text-xs text-muted" aria-hidden>
        <span>{min}</span>
        <span>{max}</span>
      </div>
    </div>
  );
}
