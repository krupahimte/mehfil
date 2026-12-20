// /weddings — "Your weddings" (DECISION #63, gap "find it again"): every wedding you're a member of, so nobody has to
// keep the /w/W-… link. POST /seating/weddings lists the caller's own memberships.
import { SignOutButton } from '../components/SignOutButton';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ApiError, api, type WeddingSummary } from '../lib/api';

type Load = { kind: 'loading' } | { kind: 'error'; error: ApiError } | { kind: 'ready'; weddings: WeddingSummary[] };

export function WeddingsPage() {
  const [load, setLoad] = useState<Load>({ kind: 'loading' });

  useEffect(() => {
    document.title = 'Your weddings · Mehfil';
    api.weddings().then(
      (r) => setLoad({ kind: 'ready', weddings: r.weddings }),
      (e: unknown) => setLoad({ kind: 'error', error: e instanceof ApiError ? e : new ApiError(0, 'UNKNOWN', String(e)) }),
    );
  }, []);

  return (
    <div className="mx-auto max-w-[1360px] px-5 pb-24 sm:px-10">
      <header className="flex items-center justify-between py-6">
        <Link to="/weddings" className="font-display text-2xl text-ink no-underline focus-visible:outline-2 focus-visible:outline-focus">
          Mehfil
        </Link>
        <div className="flex items-center gap-5">
          <SignOutButton />
          <Link to="/new" className="rounded-full px-4 py-2 text-sm text-ink no-underline shadow-[inset_0_0_0_1.5px_var(--color-ink-2)] hover:shadow-[inset_0_0_0_1.5px_var(--color-gold-line)] focus-visible:outline-2 focus-visible:outline-focus">
            Start a new wedding
          </Link>
        </div>
      </header>
      <section className="max-w-[48rem] pt-10">
        <h1 className="text-[clamp(2.75rem,5vw+1rem,5.25rem)]">Your weddings.</h1>
        {load.kind === 'loading' && <p className="mt-6 text-muted">Looking up your weddings…</p>}
        {load.kind === 'error' && (
          <p role="alert" className="mt-6 text-error-ink">
            Your weddings didn’t load. {load.error.message}
          </p>
        )}
        {load.kind === 'ready' && load.weddings.length === 0 && (
          <p className="mt-6 text-[clamp(1.125rem,0.35vw+1rem,1.375rem)] text-ink-2">
            None yet. <Link to="/new" className="text-gold-text underline-offset-4 focus-visible:outline-2 focus-visible:outline-focus">Start a new wedding</Link>, name it, pick the size of the hall, then add your guests.
          </p>
        )}
        {load.kind === 'ready' && load.weddings.length > 0 && (
          <ul className="mt-8 grid list-none gap-3 p-0">
            {load.weddings.map((w) => (
              <li key={w.weddingId}>
                <Link
                  to={`/w/${w.weddingId}`}
                  className="flex min-h-16 items-center justify-between gap-4 rounded-[var(--radius-card)] bg-paper-2 px-6 py-4 text-ink no-underline shadow-[var(--shadow-card)] transition-shadow hover:shadow-[var(--shadow-card),inset_0_0_0_1.5px_var(--color-gold-line)] focus-visible:outline-2 focus-visible:outline-focus"
                >
                  <span className="font-display text-2xl">{w.weddingName ?? 'Untitled wedding'}</span>
                  <span className="text-sm text-muted">{w.role === 'OWNER' ? 'Yours' : 'Shared with you'}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
