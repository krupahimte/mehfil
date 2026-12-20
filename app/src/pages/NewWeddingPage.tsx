// /new — "Start a new wedding" (DECISION #50.1): name it, and POST /seating/wedding makes an empty wedding you own,
// with the standard 42-table hall. A form (not an automatic create on page load), so a stray link visit creates nothing.
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '../components/Button';
import { ApiError, api } from '../lib/api';

export function NewWeddingPage() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api.createWedding(name.trim() || undefined);
      navigate(`/w/${r.weddingId}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1360px] px-5 pb-24 sm:px-10">
      <header className="flex items-center justify-between py-6">
        <Link to="/" className="font-display text-2xl text-ink no-underline focus-visible:outline-2 focus-visible:outline-focus">
          Mehfil
        </Link>
      </header>
      <section className="max-w-[44rem] pt-10">
        <h1 className="text-[clamp(2.75rem,5vw+1rem,5.25rem)]">Start a new wedding.</h1>
        <p className="mt-4 text-[clamp(1.125rem,0.35vw+1rem,1.375rem)] text-ink-2">
          You get an empty hall of 42 tables: 8 by the heaters, 8 by the draughty entrance, 10 step-free. Then add your guests a household at a time, and Mehfil seats them by the same rules as the demo.
        </p>
        <form onSubmit={submit} className="mt-10 grid max-w-[30rem] gap-4">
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
