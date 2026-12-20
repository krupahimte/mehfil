// /app/ — the way in (DECISION #65 G1): see the demo wedding without an account, or plan your own.
import { useEffect } from 'react';
import { Link } from 'react-router';
import { currentSession, ownWeddingPath } from '../lib/auth';

export function GatePage() {
  useEffect(() => {
    document.title = 'Mehfil · Seat your wedding';
  }, []);

  return (
    <div className="mx-auto max-w-[1360px] px-5 pb-24 sm:px-10">
      <header className="flex items-center justify-between py-6">
        <span className="font-display text-2xl text-ink">Mehfil</span>
        {!currentSession() && ownWeddingPath() !== '/weddings' && (
          <Link to="/signin" className="text-sm text-ink-2 no-underline hover:text-gold-text focus-visible:outline-2 focus-visible:outline-focus">
            Sign in
          </Link>
        )}
      </header>
      <section className="max-w-[60rem] pt-10">
        <h1 className="text-[clamp(2.75rem,5vw+1rem,5.25rem)]">Who sits where, settled.</h1>
        <p className="mt-4 max-w-[52ch] text-[clamp(1.125rem,0.35vw+1rem,1.375rem)] text-ink-2">
          Mehfil seats a whole wedding by the family’s rules: households together, feuding relatives apart, grandparents by the heaters, wheelchairs at step-free tables.
        </p>
        <ul className="mt-10 grid list-none gap-5 p-0 md:grid-cols-2">
          <li>
            <Link to="/demo" className="flex h-full flex-col rounded-[var(--radius-card)] bg-paper-2 p-7 text-ink no-underline shadow-[var(--shadow-card)] transition-shadow hover:shadow-[var(--shadow-card),inset_0_0_0_1.5px_var(--color-gold-line)] focus-visible:outline-2 focus-visible:outline-focus">
              <span className="font-display text-[clamp(1.75rem,1.2vw+1.3rem,2.4rem)]">See the demo wedding</span>
              <span className="mt-3 text-ink-2">The Patil reception: 400 guests at 42 tables, already seated. Open a table to see why each family sits there, and try moving one. No account needed.</span>
              <span className="mt-6 font-semibold text-gold-text">Open the Patil wedding</span>
            </Link>
          </li>
          <li>
            <Link to={ownWeddingPath()} className="flex h-full flex-col rounded-[var(--radius-card)] bg-paper-2 p-7 text-ink no-underline shadow-[var(--shadow-card)] transition-shadow hover:shadow-[var(--shadow-card),inset_0_0_0_1.5px_var(--color-gold-line)] focus-visible:outline-2 focus-visible:outline-focus">
              <span className="font-display text-[clamp(1.75rem,1.2vw+1.3rem,2.4rem)]">Plan your own wedding</span>
              <span className="mt-3 text-ink-2">Make an account, pick the size of your hall and paste your guest list from a spreadsheet. Every plan you approve is saved, and you can print it for the venue.</span>
              <span className="mt-6 font-semibold text-gold-text">{currentSession() ? 'Open your weddings' : 'Make an account'}</span>
            </Link>
          </li>
        </ul>
      </section>
    </div>
  );
}
