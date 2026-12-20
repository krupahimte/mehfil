// One live region for results and refusals. A refused drop is red and names the rule (spec §10, #21.2).
import { cn } from '../lib/cn';

export type NoticeTone = 'info' | 'ok' | 'error';

export function Notice({ tone, title, lines }: { tone: NoticeTone; title: string; lines?: string[] }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'rounded-xl px-5 py-4 shadow-[var(--shadow-card)]',
        tone === 'error' && 'bg-[oklch(30%_0.08_25)] text-ink shadow-[inset_0_0_0_1.5px_var(--color-error)]',
        tone === 'ok' && 'bg-paper-3 shadow-[inset_0_0_0_1.5px_var(--color-success)]',
        tone === 'info' && 'bg-paper-3',
      )}
    >
      <p className={cn('m-0 font-semibold', tone === 'error' && 'text-error-ink')}>{title}</p>
      {lines?.map((l, i) => (
        <p key={i} className="m-0 mt-1 text-sm text-ink-2">
          {l}
        </p>
      ))}
    </div>
  );
}
