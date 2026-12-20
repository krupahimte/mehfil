// DECISION #60: the late-RSVP headline. The real case: solve OFFICIAL-400, approve it, add the Mehta late RSVP and
// re-solve with `previous` (as the backend's rsvpLate does). The counts are taken from the two assignments and must
// agree with the solver's own diff and movement; the solver is used only to get real plans.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { solve } from '../../shared/seating/src/index.js';
import { diffCounts, diffHeadline } from '../src/lib/diff';
import type { Guest, VenueTable } from '../src/lib/seating';

const load = <T,>(name: string) => JSON.parse(readFileSync(new URL(`../../shared/seating/fixtures/${name}`, import.meta.url), 'utf8')) as T;

describe('late-RSVP headline', () => {
  it('the real Mehta late RSVP: moved and kept add up, agree with the solver, and the headline says so', () => {
    const f = load<{ tables: VenueTable[]; guests: Guest[] }>('official-400.json');
    const late = load<{ guests: Guest[] }>('late-rsvp.json');
    const approved = solve({ tables: f.tables, guests: f.guests }).assignment!;
    const r = solve({ tables: f.tables, guests: [...f.guests, ...late.guests], previous: approved });
    const draft = r.assignment!;

    const c = diffCounts(approved, draft);
    expect(c.moved).toBe(r.diff!.length);
    expect(c.moved).toBe(r.movement!.moved);
    expect(c.moved + c.kept + c.left).toBe(Object.keys(approved).length);
    expect(c.added).toBe(late.guests.filter((g) => g.rsvp === 'CONFIRMED').length);
    expect(c.kept).toBeGreaterThan(Object.keys(approved).length - 50);

    const lines = diffHeadline(c, r.movement!.movedByFullSolve, r.stats.ms);
    expect(lines[0]).toMatch(new RegExp(`^${c.moved} guests? moved\\. ${c.kept} kept their seat\\. Re-solve took \\d+ ms\\.$`));
    expect(lines[1]).toBe(`Seating everyone from scratch would have moved ${r.movement!.movedByFullSolve}.`);
    console.log(`[diff] ${lines.join(' | ')}`);
  });

  it('no time after a reload, singular, nobody moved, and a guest who left is not counted as moved', () => {
    expect(diffHeadline({ moved: 1, kept: 9, added: 2, left: 0 }, 5, null)).toEqual(['1 guest moved. 9 kept their seat.', 'Seating everyone from scratch would have moved 5.']);
    expect(diffHeadline({ moved: 0, kept: 10, added: 1, left: 0 }, null, 0.3)).toEqual(['Nobody already seated had to move. Re-solve took 1 ms.']);
    expect(diffCounts({ A: 'T1', B: 'T1', C: 'T2' }, { A: 'T1', C: 'T3', D: 'T2' })).toEqual({ moved: 1, kept: 1, added: 1, left: 1 });
  });
});
