// A pausable countdown for content that goes away on its own (WCAG 2.2.2 Pause, Stop, Hide), shared by the trade-off
// card (#58) and the snap-back toast (#59). It counts down in small steps only while not paused, so pausing keeps the
// time that was left, and it calls onDone once at zero. Spread `pauseProps` on the element that should pause it.
import { useEffect, useRef, useState, type FocusEvent } from 'react';

const STEP_MS = 100;

export function useCountdown(totalMs: number, onDone: () => void) {
  const [left, setLeft] = useState(totalMs);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused;
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => setLeft((t) => Math.max(0, t - STEP_MS)), STEP_MS);
    return () => window.clearInterval(id);
  }, [paused]);

  useEffect(() => {
    if (left === 0) doneRef.current();
  }, [left]);

  return {
    /** 1 → 0 */
    fraction: left / totalMs,
    paused,
    pauseProps: {
      onPointerEnter: () => setHovered(true),
      onPointerLeave: () => setHovered(false),
      onFocus: () => setFocused(true),
      onBlur: (e: FocusEvent<HTMLElement>) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
      },
    },
  };
}
