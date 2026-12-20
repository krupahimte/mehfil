// DECISION #63 (gap "edit"): which guests an edit sends, so a removed feud is really gone on both sides.
import { describe, expect, it } from 'vitest';
import { describeEdit, editChanges, feudsOf } from '../src/lib/guestEdit';
import type { Guest } from '../src/lib/seating';

const g = (id: string, extra: Partial<Guest> = {}): Guest => ({ guestId: id, name: `Guest ${id}`, householdId: `H${id}`, side: 'BRIDE', wheelchair: false, mobilityLimited: false, incompatibleWith: [], rsvp: 'CONFIRMED', ...extra });

describe('editing a guest', () => {
  const stored = [g('A', { incompatibleWith: ['B'] }), g('B'), g('C', { incompatibleWith: ['A'] }), g('D')];

  it('feuds are read from both sides', () => {
    expect(feudsOf(stored, 'A')).toEqual(['B', 'C']);
    expect(feudsOf(stored, 'C')).toEqual(['A']);
  });

  it('dropping a feud the OTHER guest wrote down also updates that guest', () => {
    const before = stored[0]!;
    const out = editChanges(stored, before, { ...before, incompatibleWith: ['B'] });
    expect(out).toEqual([{ ...before, incompatibleWith: ['B'] }, { ...stored[2]!, incompatibleWith: [] }]);
  });

  it('adding a feud and pinning touch only the edited guest; unknown ids and self are dropped', () => {
    const before = stored[3]!;
    const out = editChanges(stored, before, { ...before, incompatibleWith: ['A', 'D', 'NOPE'], pinnedTableId: 'T05' });
    expect(out).toEqual([{ ...before, incompatibleWith: ['A'], pinnedTableId: 'T05' }]);
  });

  it('the confirmation line says what changed in plain words', () => {
    const before = stored[1]!;
    const after: Guest = { ...before, age: 81, rsvp: 'PENDING', pinnedTableId: 'T03', needsWarmth: true };
    expect(describeEdit(before, after, (id) => `Table ${Number(id.slice(1))}`)).toEqual(['age 81', 'not sure yet', 'pinned to Table 3', 'warm seat']);
    expect(describeEdit(after, { ...after, pinnedTableId: undefined }, String)).toEqual(['no longer pinned']);
    // "Seat with" (#63 3A): joining another group, then leaving it
    expect(describeEdit(before, { ...before, householdId: 'HA' }, String, (h) => (h === 'HA' ? ['Guest A', 'Guest B'] : []))).toEqual(['seated with Guest A']);
    expect(describeEdit({ ...before, householdId: 'HA' }, { ...before, householdId: 'HNEW' }, String, () => [])).toEqual(['seated on their own']);
  });
});
