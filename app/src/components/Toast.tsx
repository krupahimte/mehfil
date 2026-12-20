// The snap-back toast (DECISION #59): fixed at the bottom of the screen, so a refused drag is explained wherever the
// family has scrolled. Visible TOAST_MS, paused while the pointer or keyboard focus is on it (lib/useCountdown.ts),
// with a close button. role="alert" so screen readers announce it straight away.
import { useCountdown } from '../lib/useCountdown';

export const TOAST_MS = 5000;

interface Props {
  lines: string[];
  onClose: () => void;
}

export function Toast({ lines, onClose }: Props) {
  const { fraction, pauseProps } = useCountdown(TOAST_MS, onClose);
  const [first, ...rest] = lines;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4 sm:bottom-6">
      <div
        role="alert"
        {...pauseProps}
        className="pointer-events-auto relative grid w-full max-w-[38rem] grid-cols-[1fr_auto] items-start gap-3 overflow-hidden rounded-xl bg-paper-2 py-4 pr-3 pl-5 shadow-[var(--shadow-card),inset_0_0_0_1.5px_var(--color-error)] motion-safe:animate-[toast-in_180ms_ease-out]"
      >
        <div className="[text-wrap:pretty]">
          <p className="m-0 text-ink">{first}</p>
          {rest.map((l) => (
            <p key={l} className="m-0 mt-1 text-sm text-ink-2">
              {l}
            </p>
          ))}
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="grid size-8 place-items-center rounded-full text-lg text-ink-2 hover:text-ink">
          ×
        </button>
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 bg-rule">
          <div className="h-full origin-left bg-error transition-transform duration-100 ease-linear motion-reduce:transition-none" style={{ transform: `scaleX(${fraction})` }} />
        </div>
      </div>
    </div>
  );
}
