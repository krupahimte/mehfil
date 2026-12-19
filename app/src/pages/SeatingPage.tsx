// /w/:weddingId — the Seating screen (#20: opens straight into Seating, full width). Loads POST /seating/state (#45).
// This first cut shows the wedding and the current plan on the hall; Solve, trade-offs, drag and the household form
// are the next Phase C steps.
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Hall, HallLegend } from '../components/Hall';
import { ApiError, api, type WeddingState } from '../lib/api';

type Load = { kind: 'loading' } | { kind: 'error'; error: ApiError } | { kind: 'ready'; state: WeddingState };

export function SeatingPage() {
  const { weddingId = '' } = useParams();
  const [load, setLoad] = useState<Load>({ kind: 'loading' });

  useEffect(() => {
    let live = true;
    setLoad({ kind: 'loading' });
    api.state(weddingId).then(
      (state) => live && setLoad({ kind: 'ready', state }),
      (e: unknown) => live && setLoad({ kind: 'error', error: e instanceof ApiError ? e : new ApiError(0, 'UNKNOWN', String(e)) }),
    );
    return () => {
      live = false;
    };
  }, [weddingId]);

  return (
    <div className="mx-auto max-w-[1180px] px-5 pb-24 sm:px-10">
      <header className="flex items-center justify-between py-6">
        <Link to="/" className="font-display text-2xl text-ink no-underline">
          Mehfil
        </Link>
        <span className="text-sm text-muted">Seating</span>
      </header>

      {load.kind === 'loading' && <p className="py-24 text-center text-muted">Opening the wedding…</p>}
      {load.kind === 'error' && <LoadError error={load.error} />}
      {load.kind === 'ready' && <Ready state={load.state} />}
    </div>
  );
}

function LoadError({ error }: { error: ApiError }) {
  const title = error.status === 403 ? 'This wedding isn’t yours to open.' : 'The wedding didn’t open.';
  const body = error.status === 403 ? 'You can only see weddings your family is a member of.' : error.message;
  return (
    <section className="rounded-[var(--radius-card)] bg-paper-2 p-8 shadow-[var(--shadow-card)]" role="alert">
      <h1 className="text-[clamp(2rem,2.5vw+1rem,3rem)]">{title}</h1>
      <p className="mt-3 text-ink-2">{body}</p>
    </section>
  );
}

function Ready({ state }: { state: WeddingState }) {
  const count = (r: string) => state.guests.filter((g) => g.rsvp === r).length;
  const plan = state.draft ?? state.approved;
  const seated = plan ? Object.keys(plan.assignment).length : 0;
  const status = state.draft
    ? `Draft plan ${Number(state.draft.planVersion)}, not approved yet`
    : state.approved && seated > 0
      ? `Plan ${Number(state.approved.planVersion)}, approved`
      : 'No plan yet';

  return (
    <>
      <section className="pt-6 pb-10">
        <h1 className="text-[clamp(2.75rem,5vw+1rem,5.25rem)] text-ink">{state.weddingName ?? 'Your wedding'}</h1>
        <p className="mt-4 max-w-[52ch] text-[clamp(1.125rem,0.35vw+1rem,1.375rem)] text-ink-2">
          {state.guests.length === 0
            ? 'No guests yet. Add your first households to start seating.'
            : `${count('CONFIRMED')} confirmed, ${count('PENDING')} pending, ${count('DECLINED')} declined. ${state.tables.length} tables.`}
        </p>
      </section>

      <section className="mb-10 rounded-[var(--radius-card)] bg-paper-2 p-6 shadow-[var(--shadow-card)] sm:p-8" aria-live="polite">
        <h2 className="text-[clamp(1.25rem,0.75vw+0.875rem,1.625rem)]">{status}</h2>
        {plan && seated > 0 && (
          <dl className="mt-5 grid grid-cols-2 gap-6 sm:grid-cols-4">
            <Stat label="Seated" value={String(seated)} />
            <Stat label="Comfort score" value={plan.softScore.toFixed(1)} />
            <Stat label="Version" value={String(Number(plan.planVersion))} />
            <Stat label="Saved versions" value={String(state.versions.length)} />
          </dl>
        )}
      </section>

      <section aria-labelledby="hall-head">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <h2 id="hall-head" className="text-[clamp(2rem,2.5vw+1rem,3.5rem)]">
            The hall
          </h2>
          <HallLegend />
        </div>
        <Hall tables={state.tables} guests={state.guests} assignment={plan?.assignment} />
      </section>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="m-0 font-display text-[1.95rem] text-ink">{value}</dd>
    </div>
  );
}
