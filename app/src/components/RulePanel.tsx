// Rule checklist (H1–H7 as full sentences with real names, DECISION #55) and the warm-seat trade-off panel (spec §10).
// Pass/fail comes from the validator's run on the plan on screen; reasons for overflow come from the last solve,
// when it is the plan on screen (they are not stored, BUILD NOTE Phase B).
import { SOFT_RULE_NAMES, type GuestRef, type SoftRuleId, type ValidationResult } from '../lib/seating';
import type { RuleLine, Tradeoffs, WarmFacts } from '../lib/rules';
import { TRADEOFF_TRANSITION } from './TradeoffCard';
import { cn } from '../lib/cn';

interface Props {
  rules: RuleLine[];
  validation: ValidationResult;
  warm: WarmFacts;
  /** From the solve response, when it is the plan on screen. */
  reasons: Map<string, GuestRef> | null;
  summary: string | null;
  /** The same sentences as the trade-off card (DECISION #58), so what the card turns into says the same thing. */
  tradeoffs: Tradeoffs;
  /** The card is closed: this section takes its view-transition name, so the card morphs into it. */
  morphTarget: boolean;
  /** "See details" on the card opens the list of guests away from the warm tables. */
  warmOpen: boolean;
}

export function RulePanel({ rules, validation, warm, reasons, summary, tradeoffs, morphTarget, warmOpen }: Props) {
  const broken = rules.filter((r) => !r.ok).length;
  return (
    <section aria-labelledby="rules-head" className="rounded-[var(--radius-card)] bg-paper-2 p-6 shadow-[var(--shadow-card)]">
      <h2 id="rules-head" className="text-[1.6rem]">
        {broken === 0 ? 'Every rule met' : `${broken} ${broken === 1 ? 'rule' : 'rules'} broken`}
      </h2>
      <p className="mt-1 text-sm text-muted">Checked in your browser by the same validator the server runs on Approve.</p>
      <ul className="mt-4 grid list-none gap-2.5 p-0">
        {rules.map((r) => (
          <li key={r.id} className="grid grid-cols-[1.5rem_1fr] gap-x-2">
            <span aria-hidden className={cn('font-semibold', r.ok ? 'text-success' : 'text-error')}>
              {r.ok ? '✓' : '✕'}
            </span>
            <span>
              <span className="sr-only">{r.ok ? 'Met: ' : 'Broken: '}</span>
              <span className={r.ok ? 'text-ink' : 'text-error'}>{r.sentence}</span>
              {r.items.length > 0 && (
                <ul className="mt-1 grid list-none gap-0.5 p-0 text-sm text-ink-2 [text-wrap:pretty]">
                  {r.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
              <span className="mt-0.5 block text-xs text-muted" title={r.name}>
                {r.tag} · {r.id}
              </span>
            </span>
          </li>
        ))}
      </ul>

      <div id="tradeoffs" tabIndex={-1} className="mt-8 scroll-mt-6 rounded-xl" style={morphTarget ? { viewTransitionName: TRADEOFF_TRANSITION } : undefined}>
      <h3 className="text-[1.35rem]">What this plan gave up</h3>
      {tradeoffs.split && <p className="mt-2 text-ink-2 [text-wrap:pretty]">{tradeoffs.split}</p>}
      <h4 className="mt-4 font-display text-[1.15rem] text-ink">Not everyone gets the heater</h4>
      <p className="mt-2 text-ink-2">
        {summary ?? `${warm.warmSeats} warm seats for ${warm.needWarmth} seat units of guests who need warmth.`}
      </p>
      {warm.overflow.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Everyone who needs warmth is at a warm table.</p>
      ) : (
        <details className="mt-3 group" open={warmOpen || undefined}>
          <summary className="cursor-pointer text-sm text-gold-text">
            {warm.overflow.length} {warm.overflow.length === 1 ? 'guest' : 'guests'} who need warmth sit elsewhere, never by the door
          </summary>
          <ul className="mt-2 grid max-h-64 list-none gap-1.5 overflow-auto p-0 pr-2 text-sm">
            {warm.overflow.map((g) => (
              <li key={g.guestId}>
                <span className="text-ink">{g.name}</span>
                {g.age ? <span className="text-muted">, {g.age}</span> : null}
                {reasons?.get(g.guestId)?.reason ? <span className="block text-ink-2">{reasons.get(g.guestId)!.reason}</span> : null}
              </li>
            ))}
          </ul>
        </details>
      )}

      </div>

      <h3 className="mt-8 text-[1.35rem]">Comfort score {validation.softScore.toFixed(1)}</h3>
      <p className="mt-1 text-sm text-muted">Penalty points, lower is better. What they come from:</p>
      <dl className="mt-3 grid gap-1.5 text-sm">
        {(Object.keys(SOFT_RULE_NAMES) as SoftRuleId[]).map((id) => (
          <div key={id} className="flex justify-between gap-4">
            <dt className="text-ink-2">{SOFT_RULE_NAMES[id]}</dt>
            <dd className="m-0 font-display text-base text-ink tabular-nums">{validation.breakdown[id].toFixed(1)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
