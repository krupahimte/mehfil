// Full-sentence reasons for a refused drag (DECISION #59). The validator decides that a move breaks a rule; this file
// only turns its violations (rule, guestIds, tableId) and the plan into sentences a family can read, e.g.
// "Can't seat Ramesh Verma's household at Table 25: Ramesh Verma and Suresh Verma sit at different tables, as the
// family asked (keep-apart rule)." Anything it does not recognise falls back to the validator's own message.
import { RULE_TAGS } from './rules';
import { type Assignment, DEFAULT_CONFIG, type Guest, type VenueTable, type Violation } from './seating';

/** Reasons shown in full before "and N more" (#59 2A). */
export const MAX_REASONS = 2;

export interface RefusalInput {
  tables: readonly VenueTable[];
  guests: readonly Guest[];
  /** The plan before the move. */
  before: Assignment;
  /** The validator's hard violations for the plan after the move. */
  violations: readonly Violation[];
  /** Violations the plan already had before the move (not caused by it; normally none). */
  existing: readonly Violation[];
  /** The guest whose chair was dragged. */
  draggedGuestId: string;
  householdId: string;
  /** Target table. */
  to: string;
}

const units = (g: Guest) => (g.wheelchair ? DEFAULT_CONFIG.WHEELCHAIR_UNITS : 1);
const join = (names: string[]) => (names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
const surnameOf = (name: string) => name.trim().split(/\s+/).slice(-1)[0] ?? name;

/** Lines for the toast: the first is the whole sentence; further reasons follow, then "And N more reasons." */
export function refusalLines(input: RefusalInput): string[] {
  const { tables, guests, before, violations, existing, draggedGuestId, householdId, to } = input;
  const byId = new Map(guests.map((g) => [g.guestId, g]));
  const table = new Map(tables.map((t) => [t.tableId, t]));
  const label = (id: string | undefined) => (id ? (table.get(id)?.label ?? id) : 'that table');
  const target = label(to);
  const name = (id: string) => byId.get(id)?.name ?? id;

  const household = guests.filter((g) => g.householdId === householdId && g.rsvp === 'CONFIRMED' && before[g.guestId]);
  const dragged = byId.get(draggedGuestId);
  const who = household.length <= 1 ? (dragged?.name ?? 'This guest') : `${dragged?.name ?? `The ${surnameOf(household[0]!.name)}`}'s household`;
  const theFamily = household.length <= 1 ? (dragged?.name ?? 'this guest') : `the ${surnameOf(household[0]!.name)} household`;

  // Only what the move caused.
  const seen = new Set(existing.map((v) => v.message));
  const fresh = violations.filter((v) => !seen.has(v.message));

  // One sentence per rule (several wheelchair or warmth violations at one table read as one sentence).
  const reasons: string[] = [];
  const byRule = (r: Violation['rule']) => fresh.filter((v) => v.rule === r);
  const tag = (r: Violation['rule']) => ` (${RULE_TAGS[r]})`;

  for (const v of byRule('H3')) {
    const [a, b] = v.guestIds;
    reasons.push(`${name(a!)} and ${name(b!)} sit at different tables, as the family asked${tag('H3')}`);
  }
  if (byRule('H1').length) {
    const t = table.get(to);
    const usedBefore = guests.filter((g) => g.rsvp === 'CONFIRMED' && before[g.guestId] === to && g.householdId !== householdId).reduce((s, g) => s + units(g), 0);
    const free = Math.max(0, (t?.seatUnits ?? 0) - usedBefore);
    const need = household.reduce((s, g) => s + units(g), 0);
    reasons.push(`${free === 0 ? `${target} is full` : `${target} has ${free} ${free === 1 ? 'seat' : 'seats'} free`} and ${theFamily} needs ${need}${tag('H1')}`);
  }
  const h2 = byRule('H2');
  if (h2.length) {
    const t = table.get(to);
    if (t && !t.accessible) {
      const users = [...new Set(h2.flatMap((v) => v.guestIds))].map(name);
      reasons.push(`${join(users)} ${users.length === 1 ? 'uses a wheelchair' : 'use wheelchairs'} and ${target} isn't step-free${tag('H2')}`);
    } else {
      const slots = t?.wheelchairSlots ?? 0;
      reasons.push(`${target} has ${slots} wheelchair ${slots === 1 ? 'place' : 'places'} and ${slots === 1 ? 'it is' : 'they are'} taken${tag('H2')}`);
    }
  }
  for (const v of byRule('H6')) {
    const g = byId.get(v.guestIds[0]!);
    reasons.push(g?.pinnedTableId ? `${g.name} is pinned to ${label(g.pinnedTableId)} by the family${tag('H6')}` : v.message);
  }
  const h7 = byRule('H7');
  if (h7.length) {
    const cold = [...new Set(h7.flatMap((v) => v.guestIds))].map(name);
    reasons.push(`${join(cold)} ${cold.length === 1 ? 'needs' : 'need'} warmth and ${target} is by the draughty entrance${tag('H7')}`);
  }
  for (const v of fresh) if (!['H1', 'H2', 'H3', 'H6', 'H7'].includes(v.rule)) reasons.push(`${v.message}${tag(v.rule)}`);

  if (reasons.length === 0) return [`Can't seat ${who} at ${target}.`];
  const lines = [`Can't seat ${who} at ${target}: ${reasons[0]}.`];
  for (const r of reasons.slice(1, MAX_REASONS)) lines.push(`${r.charAt(0).toUpperCase()}${r.slice(1)}.`);
  const more = reasons.length - MAX_REASONS;
  if (more > 0) lines.push(`And ${more} more ${more === 1 ? 'reason' : 'reasons'}.`);
  return lines;
}

/**
 * The solver's infeasibility messages name households by id ("household H-6k97eefd is pinned…"); the family knows
 * them by surname. Replace each known household id with "the Bose household" (#63). Unknown ids are left as they are.
 */
export function infeasibleLines(details: readonly { message: string }[] | undefined, known: readonly Guest[]): string[] {
  const surname = new Map<string, string>();
  for (const g of known) if (!surname.has(g.householdId)) surname.set(g.householdId, g.name.split(' ').slice(-1)[0] ?? g.name);
  return (details ?? []).map((d) =>
    d.message.replace(/\b[Hh]ousehold ([A-Za-z0-9_-]+)/g, (whole, id: string) => (surname.has(id) ? `the ${surname.get(id)} household` : whole)).replace(/^the /, 'The '),
  );
}
