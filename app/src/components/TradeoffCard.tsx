// The trade-off card shown at the top after Solve (DECISION #58): what the plan on screen gave up, in full sentences.
// It closes on its own after CARD_MS, but the timer pauses while the pointer or keyboard focus is on the card (WCAG
// 2.2.2), and "Got it" or Esc close it early. The parent decides how it closes (a View Transition into the side panel).
import { useEffect, useRef, useState } from 'react';
import type { Tradeoffs } from '../lib/rules';
import { Button } from './Button';

export const CARD_MS = 4000;
/** Shared with the side panel's trade-off section, so the browser morphs one into the other. */
export const TRADEOFF_TRANSITION = 'mehfil-tradeoffs';

interface Props {
  tradeoffs: Tradeoffs;
  /** Timer ran out, "Got it" or Esc. */
  onClose: () => void;
  /** "See details": close and show the side panel's trade-off section. */
  onDetails: () => void;
}

export function TradeoffCard({ tradeoffs, onClose, onDetails }: Props) {
  const [left, setLeft] = useState(CARD_MS);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // Count down in small steps only while not paused, so pausing keeps the time that was left.
  useEffect(() => {
    if (paused) return;
    const step = 100;
    const id = window.setInterval(() => setLeft((t) => Math.max(0, t - step)), step);
    return () => window.clearInterval(id);
  }, [paused]);

  useEffect(() => {
    if (left === 0) closeRef.current();
  }, [left]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const lines = [tradeoffs.warm, tradeoffs.split].filter((l): l is string => l !== null);

  return (
    <section
      role="status"
      aria-labelledby="tradeoff-card-head"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
      style={{ viewTransitionName: TRADEOFF_TRANSITION }}
      className="relative mb-6 overflow-hidden rounded-[var(--radius-card)] bg-paper-2 p-6 shadow-[var(--shadow-card),inset_0_0_0_1.5px_var(--color-gold-line)] sm:p-8"
    >
      <h2 id="tradeoff-card-head" className="text-[clamp(1.4rem,0.75vw+1rem,1.9rem)]">
        {lines.length ? 'What this plan gave up' : 'Nothing was given up'}
      </h2>
      {lines.length ? (
        <ul className="mt-3 grid max-w-[70ch] list-none gap-2 p-0 text-[1.05rem] text-ink [text-wrap:pretty]">
          {lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 max-w-[70ch] text-[1.05rem] text-ink">Everyone who needs warmth is at a warm table, and every household sits at one table.</p>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        {lines.length > 0 && (
          <Button size="sm" onClick={onDetails}>
            See details
          </Button>
        )}
        <Button size="sm" variant="line" onClick={onClose}>
          Got it
        </Button>
        <span className="text-sm text-muted">{paused ? 'Paused while you read.' : 'Moves to the side in a moment.'}</span>
      </div>
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-rule">
        <div className="h-full origin-left bg-accent transition-transform duration-100 ease-linear motion-reduce:transition-none" style={{ transform: `scaleX(${left / CARD_MS})` }} />
      </div>
    </section>
  );
}
