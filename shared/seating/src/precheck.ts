// Feasibility pre-checks P1–P6 (SEATING_SOLVER_SPEC.md §4).
// Necessary, not sufficient: failing any of P1–P5 proves no valid plan exists, so the solver
// returns INFEASIBLE immediately with the numbers. P6 is a warning: the household will be split.

import type { Model } from './model.js';
import type { InfeasibilityReason, Warning } from './types.js';

export interface PrecheckResult {
  infeasible: InfeasibilityReason[];
  warnings: Warning[];
}

const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);

export function precheck(m: Model): PrecheckResult {
  const infeasible: InfeasibilityReason[] = [];
  const warnings: Warning[] = [];
  const { tables, guests, households } = m;

  // P1: total seat units
  const needed = sum(guests.map((g) => g.units));
  const available = sum(tables.map((t) => t.seatUnits));
  if (needed > available) {
    infeasible.push({
      check: 'P1',
      message: `${needed} seat units needed, ${available} available: add ${Math.ceil((needed - available) / (m.maxSeatUnits || 1))} table(s)`,
      needed,
      available,
    });
  }

  // P2: wheelchair users vs wheelchair slots at accessible tables
  const wheelchairs = guests.filter((g) => g.wheelchair);
  const slots = sum(tables.filter((t) => t.accessible).map((t) => t.wheelchairSlots));
  if (wheelchairs.length > slots) {
    infeasible.push({
      check: 'P2',
      message: `${wheelchairs.length} wheelchair guests, ${slots} accessible wheelchair slots`,
      needed: wheelchairs.length,
      available: slots,
    });
  }

  // P3: needs-warmth guests (+ their households when kept together) vs non-draught units
  let warmUnits = 0;
  for (const h of households) {
    const warmMembers = h.members.filter((g) => g.warm);
    if (warmMembers.length === 0) continue;
    warmUnits += h.together ? h.units : sum(warmMembers.map((g) => g.units));
  }
  const nonDraught = sum(tables.filter((t) => t.zone !== 'DRAUGHT').map((t) => t.seatUnits));
  const warmGuests = guests.filter((g) => g.warm).length;
  if (warmUnits > nonDraught) {
    infeasible.push({
      check: 'P3',
      message: `${warmGuests} guests must be away from the draught (${warmUnits} seat units with their households); only ${nonDraught} non-draught seat units`,
      needed: warmUnits,
      available: nonDraught,
    });
  }

  // P4: wheelchair + needs-warmth guests vs wheelchair slots at accessible non-draught tables
  const warmWheel = wheelchairs.filter((g) => g.warm).length;
  const warmSlots = sum(tables.filter((t) => t.accessible && t.zone !== 'DRAUGHT').map((t) => t.wheelchairSlots));
  if (warmWheel > warmSlots) {
    infeasible.push({
      check: 'P4',
      message: `${warmWheel} wheelchair guests need warmth; only ${warmSlots} wheelchair slots at accessible non-draught tables`,
      needed: warmWheel,
      available: warmSlots,
    });
  }

  // P5: pins consistent with H1–H3, H7 (and with H4 for households that sit together)
  const pinned = guests.filter((g) => g.pinnedTableId !== undefined);
  const pinOf = new Map<string, number>(); // guestId -> table index, for valid pins
  for (const g of pinned) {
    const tid = g.pinnedTableId as string;
    const ti = m.tableIndex.get(tid);
    if (ti === undefined) {
      infeasible.push({ check: 'P5', message: `Pin rejected: ${g.name} pinned to unknown table "${tid}"`, guestIds: [g.id] });
      continue;
    }
    const t = m.tables[ti]!;
    if (g.warm && t.zone === 'DRAUGHT') {
      infeasible.push({ check: 'P5', message: `Pin rejected: ${g.name} needs warmth but is pinned to ${t.label} in the draught zone (H7)`, guestIds: [g.id] });
      continue;
    }
    if (g.wheelchair && !t.accessible) {
      infeasible.push({ check: 'P5', message: `Pin rejected: ${g.name} uses a wheelchair but is pinned to non-accessible ${t.label} (H2)`, guestIds: [g.id] });
      continue;
    }
    pinOf.set(g.id, ti);
  }
  // Incompatible pair pinned to the same table (H3)
  for (const g of pinned) {
    const ti = pinOf.get(g.id);
    if (ti === undefined) continue;
    for (const o of [...(m.incompatible.get(g.id) ?? [])].sort()) {
      if (o <= g.id) continue; // report each pair once
      if (pinOf.get(o) === ti) {
        const other = m.byId.get(o)!;
        infeasible.push({
          check: 'P5',
          message: `Pin rejected: ${g.name} pinned to ${m.tables[ti]!.tableId} where ${other.name} is pinned (incompatible, H3)`,
          guestIds: [g.id, o],
        });
      }
    }
  }
  // Households that sit together: all pins must agree; the whole household then counts at that table.
  const pinnedUnits = new Array<number>(tables.length).fill(0);
  const pinnedWheel = new Array<number>(tables.length).fill(0);
  for (const h of households) {
    const pins = [...new Set(h.members.map((g) => pinOf.get(g.id)).filter((x): x is number => x !== undefined))].sort((a, b) => a - b);
    if (h.together) {
      if (pins.length > 1) {
        infeasible.push({
          check: 'P5',
          message: `Pin rejected: household ${h.householdId} must sit together but is pinned to ${pins.map((i) => m.tables[i]!.tableId).join(' and ')} (H4)`,
          guestIds: h.members.map((g) => g.id),
        });
        continue;
      }
      if (pins.length === 1) {
        const ti = pins[0]!;
        if (h.members.some((g) => g.warm) && m.tables[ti]!.zone === 'DRAUGHT') {
          infeasible.push({
            check: 'P5',
            message: `Pin rejected: household ${h.householdId} is pinned to ${m.tables[ti]!.label} in the draught zone but includes a guest who needs warmth (H7)`,
            guestIds: h.members.map((g) => g.id),
          });
        }
        if (h.members.some((g) => g.wheelchair) && !m.tables[ti]!.accessible) {
          infeasible.push({
            check: 'P5',
            message: `Pin rejected: household ${h.householdId} is pinned to non-accessible ${m.tables[ti]!.label} but includes a wheelchair user (H2)`,
            guestIds: h.members.map((g) => g.id),
          });
        }
        pinnedUnits[ti] = pinnedUnits[ti]! + h.units;
        pinnedWheel[ti] = pinnedWheel[ti]! + h.members.filter((g) => g.wheelchair).length;
      }
    } else {
      for (const g of h.members) {
        const ti = pinOf.get(g.id);
        if (ti === undefined) continue;
        pinnedUnits[ti] = pinnedUnits[ti]! + g.units;
        if (g.wheelchair) pinnedWheel[ti] = pinnedWheel[ti]! + 1;
      }
    }
  }
  tables.forEach((t, ti) => {
    if (pinnedUnits[ti]! > t.seatUnits) {
      infeasible.push({
        check: 'P5',
        message: `Pin rejected: ${pinnedUnits[ti]} seat units are pinned to ${t.label}, which has ${t.seatUnits} (H1)`,
        needed: pinnedUnits[ti]!,
        available: t.seatUnits,
      });
    }
    if (pinnedWheel[ti]! > t.wheelchairSlots && t.accessible) {
      infeasible.push({
        check: 'P5',
        message: `Pin rejected: ${pinnedWheel[ti]} wheelchair users are pinned to ${t.label}, which has ${t.wheelchairSlots} wheelchair slots (H2)`,
        needed: pinnedWheel[ti]!,
        available: t.wheelchairSlots,
      });
    }
  });

  // P6: households that can't sit together -> warning; they are split per H4 and penalised by S6
  for (const h of households) {
    if (h.together) continue;
    const why = h.internalPair
      ? 'contains an incompatible pair'
      : `needs ${h.units} seat units but the largest table has ${m.maxSeatUnits}`;
    warnings.push({
      check: 'P6',
      message: `Household ${h.householdId} ${why}; it will be split across the fewest tables possible`,
      householdId: h.householdId,
      guestIds: h.members.map((g) => g.id),
    });
  }

  return { infeasible, warnings };
}
