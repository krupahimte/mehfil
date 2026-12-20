// "Paste your guest list" (DECISION #63 gap "typing", #64): rows from Excel / Google Sheets or CSV text. Check first
// (every problem listed by line, nothing sent), then one import call stores the whole list and Mehfil seats everyone
// as a draft for the family to approve.
import { useId, useState } from 'react';
import { type ImportResult, parseGuestList } from '../lib/importList';
import type { Guest } from '../lib/seating';
import { Button } from './Button';

const EXAMPLE = ['Name\tHousehold\tSide\tAge\tRSVP\tGrandparent\tWarm\tWheelchair\tWalker\tKeep apart from', 'Asha Rao\tRao\tBride\t72\tYes\tyes', 'Vikram Rao\tRao\tBride\t45\tYes\t\t\t\t\tSunil Gill', 'Sunil Gill\tGill\tGroom\t50\tMaybe'].join('\n');

interface Props {
  existing: readonly Guest[];
  busy: boolean;
  onImport: (guests: Guest[]) => void;
}

export function ImportPanel({ existing, busy, onImport }: Props) {
  const [text, setText] = useState('');
  const [checked, setChecked] = useState<ImportResult | null>(null);
  const id = useId();

  return (
    <section aria-labelledby={`${id}-head`} className="rounded-[var(--radius-card)] bg-paper-2 p-6 shadow-[var(--shadow-card)] sm:p-8">
      <h2 id={`${id}-head`} className="text-[clamp(1.6rem,1vw+1.2rem,2.2rem)]">
        Paste your guest list
      </h2>
      <p className="mt-2 max-w-[62ch] text-ink-2">
        Copy the rows from Excel or Google Sheets, header row included, and paste them here. Only <strong className="font-semibold text-ink">Name</strong> is needed. People with the same Household sit at one table: a family, or friends you want together. Write yes in Grandparent, Warm, Wheelchair or Walker where it applies, and separate several names in “Keep apart from” with a semicolon.
      </p>
      <details className="mt-3 text-sm text-ink-2">
        <summary className="cursor-pointer text-ink">See an example</summary>
        <pre className="mt-2 overflow-x-auto rounded-lg bg-paper p-3 text-xs text-ink-2">{EXAMPLE.replace(/\t/g, '  |  ')}</pre>
        <Button variant="line" size="sm" className="mt-2" onClick={() => { setText(EXAMPLE); setChecked(null); }}>
          Fill in the example
        </Button>
      </details>

      <label htmlFor={`${id}-text`} className="mt-5 block text-sm text-ink-2">
        Your list
      </label>
      <textarea
        id={`${id}-text`}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setChecked(null);
        }}
        rows={8}
        spellCheck={false}
        placeholder={'Name\tHousehold\tSide\tAge'}
        className="mt-1 w-full rounded-lg border border-rule bg-paper p-3 font-mono text-sm text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:outline-focus"
      />

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button variant="line" onClick={() => setChecked(parseGuestList(text, existing))} disabled={busy || text.trim() === ''}>
          Check the list
        </Button>
        {checked && checked.errors.length === 0 && (
          <Button onClick={() => onImport(checked.guests)} disabled={busy}>
            {busy ? 'Adding and seating…' : `Add ${checked.guests.length} ${checked.guests.length === 1 ? 'guest' : 'guests'} and seat everyone`}
          </Button>
        )}
      </div>

      <div aria-live="polite" className="mt-3 empty:hidden">
        {checked && checked.errors.length === 0 && (
          <p className="m-0 text-ink">
            {checked.guests.length} {checked.guests.length === 1 ? 'guest' : 'guests'} in {checked.households} {checked.households === 1 ? 'household' : 'households'}
            {checked.skipped > 0 ? `; ${checked.skipped} who said no ${checked.skipped === 1 ? 'is' : 'are'} left out` : ''}. Nothing is sent until you add them.
          </p>
        )}
        {checked && checked.errors.length > 0 && (
          <div role="alert" className="text-error-ink">
            <p className="m-0">Fix {checked.errors.length === 1 ? 'this line' : `these ${checked.errors.length} lines`} and check again. Nothing was added.</p>
            <ul className="mt-2 grid gap-1 pl-5 text-sm">
              {checked.errors.slice(0, 12).map((e) => (
                <li key={e}>{e}</li>
              ))}
              {checked.errors.length > 12 && <li>And {checked.errors.length - 12} more.</li>}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
