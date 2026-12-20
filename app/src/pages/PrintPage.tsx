// /w/:weddingId/print — the approved plan as the family hands it to the venue (DECISION #63, gap "output"): every
// table in use with its guests by household, then an A–Z guest index for escort cards. "Print" uses the browser's
// print dialog (which also saves a PDF); "Download CSV" gives the same rows for a spreadsheet. Only the APPROVED plan:
// a draft or unsaved moves are not what the venue should lay out.
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Button } from '../components/Button';
import { ApiError, api, type WeddingState } from '../lib/api';
import { ZONE_PRINT, guestIndex, planCsv, tablesInUse } from '../lib/exportPlan';

type Load = { kind: 'loading' } | { kind: 'error'; error: ApiError } | { kind: 'ready'; state: WeddingState };

export function PrintPage() {
  const { weddingId = '' } = useParams();
  const [load, setLoad] = useState<Load>({ kind: 'loading' });

  useEffect(() => {
    api.state(weddingId).then(
      (state) => setLoad({ kind: 'ready', state }),
      (e: unknown) => setLoad({ kind: 'error', error: e instanceof ApiError ? e : new ApiError(0, 'UNKNOWN', String(e)) }),
    );
  }, [weddingId]);

  useEffect(() => {
    document.title = load.kind === 'ready' ? `${load.state.weddingName ?? 'Seating plan'} · Seating plan · Mehfil` : 'Seating plan · Mehfil';
  }, [load]);

  const back = (
    <Link to={`/w/${weddingId}`} className="text-ink-2 no-underline hover:text-gold-text focus-visible:outline-2 focus-visible:outline-focus print:hidden">
      ← Back to the hall
    </Link>
  );

  if (load.kind === 'loading') return <Shell>{back}<p className="mt-8 text-ink-2">Opening the plan…</p></Shell>;
  if (load.kind === 'error') return <Shell>{back}<p role="alert" className="mt-8 text-error-ink">The plan didn’t open. {load.error.message}</p></Shell>;

  const { state } = load;
  const plan = state.approved;
  const name = state.weddingName ?? 'Your wedding';
  const assignment = plan?.assignment ?? {};
  const tables = tablesInUse(state.tables, state.guests, assignment);
  const index = guestIndex(state.tables, state.guests, assignment);

  if (!plan || index.length === 0) {
    return (
      <Shell>
        {back}
        <h1 className="mt-8 text-[clamp(2.2rem,3vw+1rem,3.5rem)]">{name}</h1>
        <p className="mt-4 text-ink-2">Nothing to print yet. Seat your guests and approve a plan first.</p>
      </Shell>
    );
  }

  function download() {
    // A byte-order mark so Excel reads Hindi, Marathi or accented names as UTF-8.
    const blob = new Blob(['\uFEFF', planCsv(state.tables, state.guests, assignment)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: `${name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'seating'}-plan-${Number(plan!.planVersion.replace(/\D/g, ''))}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  }

  const approvedOn = plan.approvedAt ?? plan.createdAt;
  const waiting = state.draft ? ' A newer draft is waiting for approval and is not included.' : '';

  return (
    <Shell>
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        {back}
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => window.print()}>Print or save as PDF</Button>
          <Button variant="line" onClick={download}>
            Download CSV
          </Button>
        </div>
      </div>

      <header className="mt-8 print:mt-0">
        <h1 className="text-[clamp(2.2rem,3vw+1rem,3.5rem)] print:text-[28pt]">{name}</h1>
        <p className="mt-2 text-ink-2 print:text-[11pt] print:text-black">
          Seating plan {Number(plan.planVersion.replace(/\D/g, ''))}, approved {new Date(approvedOn).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}. {index.length} guests at {tables.length} tables.{waiting}
        </p>
      </header>

      <section aria-labelledby="by-table" className="mt-10 print:mt-6">
        <h2 id="by-table" className="text-[1.8rem] print:text-[18pt]">
          By table
        </h2>
        <ol className="mt-4 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3 print:gap-3">
          {tables.map(({ table, guests }) => {
            const households = new Map<string, string[]>();
            for (const g of guests) households.set(g.householdId, [...(households.get(g.householdId) ?? []), g.name]);
            return (
              <li key={table.tableId} className="break-inside-avoid rounded-xl bg-paper-2 p-4 print:rounded-none print:border print:border-black print:bg-white print:p-2">
                <h3 className="font-display text-xl print:text-[13pt]">{table.label}</h3>
                <p className="mt-0.5 text-sm text-muted print:text-[8.5pt] print:text-black">
                  {ZONE_PRINT[table.zone]}
                  {table.accessible ? ' · step-free' : ''} · {guests.length} {guests.length === 1 ? 'guest' : 'guests'}
                </p>
                <ul className="mt-2 grid list-none gap-1.5 p-0 text-sm print:gap-0.5 print:text-[9.5pt]">
                  {[...households.values()].map((names) => (
                    <li key={names[0]} className="text-ink-2 print:text-black">
                      {names.join(', ')}
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ol>
      </section>

      <section aria-labelledby="index" className="mt-12 print:mt-0 print:break-before-page">
        <h2 id="index" className="text-[1.8rem] print:text-[18pt]">
          Find your table
        </h2>
        <p className="mt-1 text-sm text-muted print:text-black">Every guest in alphabetical order, for escort cards and the welcome desk.</p>
        <ol className="mt-4 list-none columns-1 gap-8 p-0 text-sm sm:columns-2 lg:columns-3 print:columns-3 print:text-[9.5pt]">
          {index.map((r, i) => (
            <li key={i} className="flex break-inside-avoid justify-between gap-3 border-b border-rule py-1 print:border-black/20">
              <span className="text-ink print:text-black">{r.name}</span>
              <span className="text-ink-2 tabular-nums print:text-black">{r.table}</span>
            </li>
          ))}
        </ol>
      </section>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-[1360px] px-5 pt-6 pb-24 sm:px-10 print:max-w-none print:p-0 print:text-black">{children}</div>;
}
