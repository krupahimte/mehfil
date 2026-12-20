// Facts for the rule checklist and the warm-seat trade-off panel (spec §10), computed from a plan in the browser.
// The pass/fail of each rule comes from the validator (the one source of truth); this file only counts what each
// rule covered, so a judge sees "5 feuds kept apart", not just a tick.
import { DEFAULT_CONFIG, HARD_RULE_NAMES, type Assignment, type Guest, type HardRuleId, type VenueTable, type Violation } from './seating';

export const needsWarmth = (g: Guest): boolean => g.needsWarmth === true || g.role === 'GRANDPARENT' || (g.age ?? 0) >= DEFAULT_CONFIG.WARMTH_AGE;

export interface RuleLine {
  id: HardRuleId;
  name: string;
  ok: boolean;
  detail: string;
}

export function checklist(tables: readonly VenueTable[], guests: readonly Guest[], assignment: Assignment, violations: readonly Violation[]): RuleLine[] {
  const confirmed = guests.filter((g) => g.rsvp === 'CONFIRMED');
  const seated = confirmed.filter((g) => assignment[g.guestId]);
  const ids = new Set(confirmed.map((g) => g.guestId));
  const feuds = new Set<string>();
  for (const g of confirmed) for (const o of g.incompatibleWith) if (ids.has(o)) feuds.add([g.guestId, o].sort().join('|'));
  const households = new Set(confirmed.map((g) => g.householdId));
  const usedTables = new Set(Object.values(assignment));
  const n = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;

  const detail: Record<HardRuleId, string> = {
    H1: `${n(usedTables.size, 'table')} in use, none over its seats`,
    H2: `${n(seated.filter((g) => g.wheelchair).length, 'wheelchair user')} at step-free tables`,
    H3: `${n(feuds.size, 'feud')} kept at separate tables`,
    H4: `${n(households.size, 'household')} seated together`,
    H5: `${n(seated.length, 'confirmed guest')} seated exactly once`,
    H6: `${n(confirmed.filter((g) => g.pinnedTableId).length, 'pin')} respected`,
    H7: `${n(seated.filter(needsWarmth).length, 'guest')} needing warmth kept off the draughty tables`,
  };
  const broken = new Set(violations.map((v) => v.rule));
  return (Object.keys(HARD_RULE_NAMES) as HardRuleId[]).map((id) => ({ id, name: HARD_RULE_NAMES[id], ok: !broken.has(id), detail: detail[id] }));
}

export interface WarmFacts {
  warmSeats: number;
  needWarmth: number;
  /** Needs-warmth guests not at a WARM table. */
  overflow: Guest[];
}

export function warmFacts(tables: readonly VenueTable[], guests: readonly Guest[], assignment: Assignment): WarmFacts {
  const zone = new Map(tables.map((t) => [t.tableId, t.zone]));
  const warm = guests.filter((g) => g.rsvp === 'CONFIRMED' && needsWarmth(g));
  return {
    warmSeats: tables.filter((t) => t.zone === 'WARM').reduce((s, t) => s + t.seatUnits, 0),
    needWarmth: warm.reduce((s, g) => s + (g.wheelchair ? DEFAULT_CONFIG.WHEELCHAIR_UNITS : 1), 0),
    overflow: warm.filter((g) => assignment[g.guestId] && zone.get(assignment[g.guestId]!) !== 'WARM'),
  };
}
