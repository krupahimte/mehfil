// The late-RSVP headline (DECISION #60): how many already-seated guests moved and how many kept their seat, counted
// from the approved plan and the draft themselves, plus what a fresh solve would have moved (stored on the draft) and
// the re-solve time when it is known (only right after the late RSVP; never invented after a reload).
import type { Assignment } from './seating';

export interface DiffCounts {
  /** Seated in the approved plan and at a different table in the draft. */
  moved: number;
  /** Seated in the approved plan and at the same table in the draft. */
  kept: number;
  /** Seated in the draft but not in the approved plan (the late households). */
  added: number;
  /** Seated in the approved plan but not in the draft (e.g. now declined). */
  left: number;
}

export function diffCounts(approved: Assignment, draft: Assignment): DiffCounts {
  let moved = 0;
  let kept = 0;
  let left = 0;
  for (const [g, t] of Object.entries(approved)) {
    const now = draft[g];
    if (!now) left++;
    else if (now === t) kept++;
    else moved++;
  }
  const added = Object.keys(draft).filter((g) => !(g in approved)).length;
  return { moved, kept, added, left };
}

const guests = (n: number) => `${n.toLocaleString('en-IN')} ${n === 1 ? 'guest' : 'guests'}`;

/** [headline, comparison?]: "6 guests moved. 394 kept their seat. Re-solve took 12 ms." */
export function diffHeadline(c: DiffCounts, movedByFullSolve: number | null | undefined, ms: number | null): string[] {
  const time = ms != null ? ` Re-solve took ${Math.max(1, Math.round(ms))} ms.` : '';
  const head = c.moved === 0 ? `Nobody already seated had to move.${time}` : `${guests(c.moved)} moved. ${c.kept.toLocaleString('en-IN')} kept their seat.${time}`;
  const lines = [head];
  if (movedByFullSolve != null) lines.push(`Seating everyone from scratch would have moved ${movedByFullSolve.toLocaleString('en-IN')}.`);
  return lines;
}
