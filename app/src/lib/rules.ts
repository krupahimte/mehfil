// Facts for the rule checklist and the warm-seat trade-off panel (spec §10), computed from a plan in the browser.
// The pass/fail of each rule comes from the validator (the one source of truth); this file only describes what each
// rule covered, in full sentences with real names and tables (DECISION #55), not just a tick.
import { DEFAULT_CONFIG, HARD_RULE_NAMES, type Assignment, type Guest, type HardRuleId, type VenueTable, type Violation } from './seating';

export const needsWarmth = (g: Guest): boolean => g.needsWarmth === true || g.role === 'GRANDPARENT' || (g.age ?? 0) >= DEFAULT_CONFIG.WARMTH_AGE;

/** Plain-language rule names for the small tag after each sentence (DECISION #55 2A). */
export const RULE_TAGS: Readonly<Record<HardRuleId, string>> = {
  H1: 'capacity rule',
  H2: 'step-free rule',
  H3: 'keep-apart rule',
  H4: 'households-together rule',
  H5: 'everyone-seated rule',
  H6: 'pinned-seat rule',
  H7: 'draught rule',
};

/** Longest list of names shown under one rule before "and N more" (DECISION #55 3A). */
export const MAX_NAMED = 8;

export interface RuleLine {
  id: HardRuleId;
  /** The spec's rule name, e.g. "Incompatible guests apart". */
  name: string;
  /** Plain-language tag, e.g. "keep-apart rule". */
  tag: string;
  ok: boolean;
  /** One full sentence. When the rule is broken it names the rule; the validator's messages are the items. */
  sentence: string;
  /** Named guests or pairs (short lists only), or the validator's messages when broken. */
  items: string[];
}

const capped = (all: string[]): string[] => (all.length > MAX_NAMED ? [...all.slice(0, MAX_NAMED), `and ${all.length - MAX_NAMED} more`] : all);

/** "the Joshi household": the last word of the first member's name, by guestId (stable). */
const householdName = (members: readonly Guest[]): string => {
  const first = [...members].sort((a, b) => a.guestId.localeCompare(b.guestId))[0]!;
  const parts = first.name.trim().split(/\s+/);
  return `the ${parts[parts.length - 1]} household`;
};

/**
 * Why a household sits at more than one table (spec §2 H4 / P6): a keep-apart pair inside it, or more seat units than
 * the largest table. Both can be true. Empty when neither applies (the validator would then report H4).
 */
const splitReason = (members: readonly Guest[], largestTable: number): string => {
  const ids = new Set(members.map((g) => g.guestId));
  const inside: string[] = [];
  const seen = new Set<string>();
  for (const g of members)
    for (const o of g.incompatibleWith) {
      const key = [g.guestId, o].sort().join('|');
      if (ids.has(o) && !seen.has(key)) {
        seen.add(key);
        inside.push(`${g.name} and ${members.find((m) => m.guestId === o)!.name}`);
      }
    }
  const units = members.reduce((s, g) => s + (g.wheelchair ? DEFAULT_CONFIG.WHEELCHAIR_UNITS : 1), 0);
  const reasons = [...(inside.length ? [`to keep ${inside.join(', and ')} apart`] : []), ...(units > largestTable ? ['too big for one table'] : [])];
  return reasons.length ? `, ${reasons.join(' and ')}` : '';
};

export interface SplitHousehold {
  householdId: string;
  /** "the Joshi household (6 people) across 2 tables, to keep Anil Joshi and Vinod Joshi apart" */
  text: string;
}

/** Households of seated confirmed guests that sit at more than one table, with the reason from the data. */
export function splitHouseholds(tables: readonly VenueTable[], guests: readonly Guest[], assignment: Assignment): SplitHousehold[] {
  const largestTable = Math.max(0, ...tables.map((t) => t.seatUnits));
  const households = new Map<string, Guest[]>();
  for (const g of guests) if (g.rsvp === 'CONFIRMED' && assignment[g.guestId]) households.set(g.householdId, [...(households.get(g.householdId) ?? []), g]);
  return [...households.entries()]
    .map(([householdId, m]) => ({ householdId, m, n: new Set(m.map((g) => assignment[g.guestId])).size }))
    .filter((h) => h.n > 1)
    .map(({ householdId, m, n }) => ({ householdId, text: `${householdName(m)} (${m.length} people) across ${n} tables${splitReason(m, largestTable)}` }));
}

/**
 * Full-sentence checklist (DECISION #55): real names and table labels from the plan on screen. Whether a rule is met
 * comes ONLY from the validator's violations; these sentences describe what each rule covered.
 */
export function checklist(tables: readonly VenueTable[], guests: readonly Guest[], assignment: Assignment, violations: readonly Violation[]): RuleLine[] {
  const label = new Map(tables.map((t) => [t.tableId, t.label]));
  const at = (g: Guest) => `${g.name} (${label.get(assignment[g.guestId]!) ?? assignment[g.guestId]})`;
  const confirmed = guests.filter((g) => g.rsvp === 'CONFIRMED');
  const seated = confirmed.filter((g) => assignment[g.guestId]);
  const byId = new Map(seated.map((g) => [g.guestId, g]));

  const pairs: [Guest, Guest][] = [];
  const seen = new Set<string>();
  for (const g of seated)
    for (const o of g.incompatibleWith) {
      const other = byId.get(o);
      const key = [g.guestId, o].sort().join('|');
      if (other && !seen.has(key)) {
        seen.add(key);
        pairs.push(g.guestId < o ? [g, other] : [other, g]);
      }
    }

  const households = new Set(seated.map((g) => g.householdId));
  const split = splitHouseholds(tables, guests, assignment);

  const usedTables = new Set(seated.map((g) => assignment[g.guestId])).size;
  const wheel = seated.filter((g) => g.wheelchair);
  const pinned = seated.filter((g) => g.pinnedTableId);
  const warm = seated.filter(needsWarmth);
  const one = (k: number, single: string, many: string) => (k === 1 ? single : many);

  const met: Record<HardRuleId, [string, string[]]> = {
    H1: [usedTables === 0 ? 'No tables are in use yet.' : `Every table has enough chairs: ${usedTables} ${one(usedTables, 'table', 'tables')} in use, none over capacity.`, []],
    H2: [
      wheel.length === 0 ? 'Nobody needs a wheelchair-accessible table.' : one(wheel.length, 'The one wheelchair user sits at a step-free table:', `All ${wheel.length} wheelchair users sit at step-free tables:`),
      capped(wheel.map(at)),
    ],
    H3: [
      pairs.length === 0 ? 'Nobody has asked to be kept apart.' : 'Kept at different tables, as the family asked:',
      capped(pairs.map(([a, b]) => `${at(a)} and ${at(b)}`)),
    ],
    H4: [
      households.size === 0
        ? 'No households are seated yet.'
        : split.length === 0
          ? one(households.size, 'The one household sits together at one table.', `All ${households.size} households sit together, each at one table.`)
          : split.length === households.size
            ? one(split.length, 'The one household is split, across the fewest tables possible:', `Every household is split, each across the fewest tables possible:`)
            : `${households.size - split.length} ${one(households.size - split.length, 'household sits', 'households sit')} at one table. Split across the fewest tables possible:`,
      capped(split.map((h) => h.text)),
    ],
    H5: [
      seated.length === 0 ? 'Nobody has confirmed yet.' : one(seated.length, 'The one confirmed guest has exactly one seat.', `All ${seated.length} confirmed guests have exactly one seat.`),
      [],
    ],
    H6: [
      pinned.length === 0 ? 'No family has pinned a guest to a table.' : one(pinned.length, 'The one pinned guest sits at the table the family chose:', `All ${pinned.length} pinned guests sit at the table the family chose:`),
      capped(pinned.map(at)),
    ],
    H7: [
      warm.length === 0 ? 'Nobody needs a warm seat.' : one(warm.length, 'The one guest who needs warmth is not at a draughty table.', `None of the ${warm.length} guests who need warmth is seated at a draughty table.`),
      [],
    ],
  };

  return (Object.keys(HARD_RULE_NAMES) as HardRuleId[]).map((id) => {
    const mine = violations.filter((v) => v.rule === id);
    const ok = mine.length === 0;
    return {
      id,
      name: HARD_RULE_NAMES[id],
      tag: RULE_TAGS[id],
      ok,
      sentence: ok ? met[id][0] : `This plan breaks the ${RULE_TAGS[id]}.`,
      items: ok ? met[id][1] : mine.map((v) => v.message),
    };
  });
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

export interface Tradeoffs {
  /** "43 of the 96 guests who need warmth sit at standard tables, all away from the entrance: there are only 80 warm seats." */
  warm: string | null;
  /** "2 households are split across tables: the Joshi household (6 people) across 2 tables, to keep …; the Agarwal …" */
  split: string | null;
}

/** Longest list of households named in the trade-off card before "and N more" (DECISION #58 2A). */
export const MAX_SPLIT_NAMED = 3;

/**
 * What the plan on screen gave up, in full sentences (DECISION #58): warmth-needing guests away from the warm tables,
 * and households split across tables. Computed from the plan, like the checklist, so the two always agree. A part is
 * null when it does not apply.
 */
export function tradeoffs(tables: readonly VenueTable[], guests: readonly Guest[], assignment: Assignment): Tradeoffs {
  const zone = new Map(tables.map((t) => [t.tableId, t.zone]));
  const facts = warmFacts(tables, guests, assignment);
  const needing = guests.filter((g) => g.rsvp === 'CONFIRMED' && needsWarmth(g) && assignment[g.guestId]).length;
  const k = facts.overflow.length;
  let warm: string | null = null;
  if (k > 0) {
    const byDoor = facts.overflow.some((g) => zone.get(assignment[g.guestId]!) === 'DRAUGHT');
    const where = byDoor ? (k === 1 ? 'sits away from the warm tables' : 'sit away from the warm tables') : k === 1 ? 'sits at a standard table, away from the entrance' : 'sit at standard tables, all away from the entrance';
    const why = facts.needWarmth > facts.warmSeats ? `: there are only ${facts.warmSeats} warm seats` : '';
    warm = needing === 1 ? `The one guest who needs warmth ${where}${why}.` : `${k} of the ${needing} guests who need warmth ${where}${why}.`;
  }

  const split = splitHouseholds(tables, guests, assignment);
  let splitSentence: string | null = null;
  if (split.length > 0) {
    const named = split.slice(0, MAX_SPLIT_NAMED).map((h) => h.text);
    const more = split.length - named.length;
    splitSentence = `${split.length === 1 ? '1 household is' : `${split.length} households are`} split across tables: ${named.join('; ')}${more > 0 ? `; and ${more} more` : ''}.`;
  }
  return { warm, split: splitSentence };
}
