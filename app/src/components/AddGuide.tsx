// "How to add your guests" (DECISION #65 G3): what a family does with an empty wedding, in three steps, plus what
// each column of the paste means and a CSV template to fill in. Open on an empty wedding, folded away otherwise.
import { Button } from './Button';

/** The header row and three example rows: the same columns importList.ts reads. */
export const TEMPLATE_ROWS = [
  ['Name', 'Household', 'Side', 'Age', 'RSVP', 'Grandparent', 'Warm', 'Wheelchair', 'Walker', 'Keep apart from'],
  ['Asha Rao', 'Rao', 'Bride', '72', 'Yes', 'yes', '', '', '', ''],
  ['Vikram Rao', 'Rao', 'Bride', '45', 'Yes', '', '', '', '', 'Sunil Gill'],
  ['Sunil Gill', 'Gill', 'Groom', '50', 'Maybe', '', '', 'yes', '', ''],
];

const COLUMNS: [string, string, string][] = [
  ['Name', 'Required. Each guest once; add a middle name or “Jr” if two share a name.', 'Asha Rao'],
  ['Household', 'Everyone with the same word sits at one table: a family, or friends you want together. Leave it blank for someone on their own.', 'Rao'],
  ['Side', 'Bride, Groom or Both. Blank means Bride.', 'Groom'],
  ['Age', 'A whole number. 70 and over get a warm seat.', '72'],
  ['RSVP', 'Yes, Maybe or No. Maybe keeps them on the list without a seat; No leaves them out.', 'Maybe'],
  ['Grandparent', 'yes for a grandparent: they get a warm seat by the heaters.', 'yes'],
  ['Warm', 'yes for anyone else who feels the cold.', 'yes'],
  ['Wheelchair', 'yes: they sit at a step-free table and take the room of two chairs.', 'yes'],
  ['Walker', 'yes for a walker or cane: a step-free table if one is free.', 'yes'],
  ['Keep apart from', 'Names of guests they must not sit with, separated by a semicolon.', 'Sunil Gill; Ravi Shah'],
];

function downloadTemplate() {
  const csv = TEMPLATE_ROWS.map((r) => r.join(',')).join('\r\n') + '\r\n';
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  Object.assign(document.createElement('a'), { href: url, download: 'mehfil-guest-list-template.csv' }).click();
  URL.revokeObjectURL(url);
}

export function AddGuide({ open }: { open: boolean }) {
  return (
    <details id="how-to" open={open} className="group rounded-[var(--radius-card)] bg-paper-2 p-6 shadow-[var(--shadow-card)] sm:p-8">
      <summary className="cursor-pointer list-none font-display text-[clamp(1.6rem,1vw+1.2rem,2.2rem)] text-ink focus-visible:outline-2 focus-visible:outline-focus [&::-webkit-details-marker]:hidden">
        How to add your guests <span className="text-base text-muted group-open:hidden">(open)</span>
      </summary>

      <ol className="mt-5 grid list-none gap-4 p-0 md:grid-cols-3">
        {[
          ['Add your guests', 'Fill in the template in Excel or Google Sheets, one row per guest, then copy the rows (header included) into “Paste your guest list” below. A few households? Type them into “Add households” instead.'],
          ['Seat everyone', 'Mehfil seats them by the family’s rules in under a second. Look at the hall, open a table to see who sits there and why, and move a household if you like. A move that breaks a rule snaps back and says why.'],
          ['Approve and print', 'Approve the plan you like. Later changes (a late RSVP, a feud, a pin to a table) go through “Find a guest” and move as few people as possible. Print the approved plan for the venue.'],
        ].map(([title, body], i) => (
          <li key={title} className="rounded-xl bg-paper-3/50 p-4">
            <p className="m-0 font-display text-xl text-ink">
              <span className="text-gold-text tabular-nums">{i + 1}.</span> {title}
            </p>
            <p className="mt-2 mb-0 text-sm text-ink-2">{body}</p>
          </li>
        ))}
      </ol>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button onClick={downloadTemplate}>Download the template (CSV)</Button>
        <span className="text-sm text-muted">Opens in Excel or Google Sheets. Only Name is required.</span>
      </div>

      <div className="mt-6 overflow-x-auto">
        <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
          <caption className="mb-2 text-left text-ink-2">What goes in each column</caption>
          <thead>
            <tr className="text-muted">
              <th scope="col" className="border-b border-rule py-2 pr-4 font-normal">Column</th>
              <th scope="col" className="border-b border-rule py-2 pr-4 font-normal">What to write</th>
              <th scope="col" className="border-b border-rule py-2 font-normal">Example</th>
            </tr>
          </thead>
          <tbody>
            {COLUMNS.map(([col, what, ex]) => (
              <tr key={col} className="align-top">
                <th scope="row" className="border-b border-rule py-2 pr-4 font-semibold whitespace-nowrap text-ink">
                  {col}
                </th>
                <td className="border-b border-rule py-2 pr-4 text-ink-2">{what}</td>
                <td className="border-b border-rule py-2 whitespace-nowrap text-ink-2">{ex}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
