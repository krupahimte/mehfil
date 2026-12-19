// Explanations from facts (SEATING_SOLVER_SPEC.md §8; DECISION #21.7: no LLM, template text only).
// Every sentence states a property of the final plan that test/explain.test.ts (T17) re-checks.
// Deterministic: guests in guestId order, incompatible partners in guestId order.

import type { Model } from './model.js';
import type { Assignment, GuestRef, Move, Warning } from './types.js';

export interface ExplainInput {
  assignment: Assignment;
  overflow: GuestRef[];
  warnings: Warning[];
  diff?: Move[];
}

export interface ExplainOutput {
  explanations: Record<string, string[]>;
  summary: string;
}

const ZONE_TEXT = {
  WARM: 'warm zone, near heater',
  STANDARD: 'standard zone',
  DRAUGHT: 'draught zone, by the entrance',
} as const;

const fmt = (d: number): string => String(Math.round(d * 10) / 10);
const surnameOf = (name: string, fallback: string): string => name.split(' ').slice(1).join(' ') || fallback;

export function explain(m: Model, input: ExplainInput): ExplainOutput {
  const { assignment, overflow, warnings, diff } = input;
  const tableById = new Map(m.tables.map((t) => [t.tableId, t]));
  const labelOf = (tid: string) => tableById.get(tid)?.label ?? tid;
  const overflowById = new Map(overflow.map((o) => [o.guestId, o]));
  const moveById = new Map((diff ?? []).map((d) => [d.guestId, d]));
  const splitWarning = new Map(warnings.filter((w) => w.householdId).map((w) => [w.householdId!, w]));

  const explanations: Record<string, string[]> = {};
  for (const g of m.guests) {
    const tid = assignment[g.id];
    if (tid === undefined) continue;
    const t = tableById.get(tid)!;
    const lines: string[] = [];

    lines.push(`At ${t.label} (${ZONE_TEXT[t.zone]})`);
    if (g.warm && t.zone !== 'DRAUGHT') lines.push('Away from the entrance draught (H7)');
    if (g.wheelchair) lines.push('Accessible table with wheelchair space (H2)');
    if (g.mobility) {
      lines.push(t.accessible ? 'Accessible table for reduced mobility (S3)' : 'No accessible seat was available for reduced mobility (S3 penalty applied)');
    }
    if (g.pinnedTableId !== undefined && g.pinnedTableId === tid) lines.push('Pinned here by the family (H6)');

    for (const o of [...(m.incompatible.get(g.id) ?? [])].sort()) {
      const otid = assignment[o];
      if (otid === undefined) continue;
      const ot = tableById.get(otid)!;
      const d = Math.hypot(t.x - ot.x, t.y - ot.y);
      const name = m.byId.get(o)!.name;
      lines.push(
        d > m.cfg.NEIGHBOUR_DIST
          ? `Seated apart from ${name} (H3); tables are ${fmt(d)} apart (S2 satisfied)`
          : `Seated apart from ${name} (H3); tables are ${fmt(d)} apart (neighbouring: S2 penalty applied)`,
      );
    }

    const hh = m.householdById.get(g.householdId)!;
    if (hh.members.length > 1) {
      const span = new Set(hh.members.map((x) => assignment[x.id]).filter((x) => x !== undefined)).size;
      const fam = surnameOf(hh.members[0]!.name, hh.householdId);
      if (span <= 1) {
        lines.push(`With household ${fam} (H4)`);
      } else {
        const why = splitWarning.has(hh.householdId)
          ? hh.internalPair
            ? 'it contains an incompatible pair'
            : `it needs ${hh.units} seat units and the largest table has ${m.maxSeatUnits}`
          : 'see warnings';
        lines.push(`Household ${fam} is split across ${span} tables because ${why} (H4, S6)`);
      }
    }

    const ov = overflowById.get(g.id);
    if (ov?.reason) lines.push(`Not at a warm table: ${ov.reason}`);

    const mv = moveById.get(g.id);
    if (mv) lines.push(`Moved from ${labelOf(mv.from)}: ${mv.reason}`);

    explanations[g.id] = lines;
  }

  // Contention summary (§8). All numbers come from the plan.
  const warmUnits = m.tables.filter((t) => t.zone === 'WARM').reduce((n, t) => n + t.seatUnits, 0);
  const warmGuests = m.guests.filter((g) => g.warm && assignment[g.id] !== undefined);
  const k = warmGuests.filter((g) => tableById.get(assignment[g.id]!)!.zone === 'WARM').length;
  const mOut = warmGuests.length - k;
  const summary =
    `${warmUnits} warm seats; ${warmGuests.length} guests need warmth. Households sit together, so some warm seats go to ` +
    `grandparents' relatives. ${k} guests needing warmth are at warm tables (warm seats go to households bringing the most ` +
    `warmth need per seat; wheelchair households are placed first). The other ${mOut} are at standard tables, all away from the entrance.`;

  return { explanations, summary };
}
