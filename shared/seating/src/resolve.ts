// Late-RSVP re-solve with minimal movement (SEATING_SOLVER_SPEC.md §6; DECISION #21.1; Phase A6).
//
// Objective is LEXICOGRAPHIC, not weighted:
//   primary   = move cost: W_MOVE per guest whose table differs from `previous`,
//               ×2 for needs-warmth or wheelchair guests (elders are moved last)
//   secondary = soft score S1 + S2 + S3 + S6
// Existing guests are never moved just to improve warmth (a full "Solve seating" does that).
// The claim is "fewest moves found by the search", not a proven minimum.
//
// Steps:
//   1. Keep every block whose members were all at one (still existing) table in `previous`.
//      Declined guests simply disappear, freeing seats without moving anyone.
//      New blocks, and blocks whose membership changed, are "pending".
//   2. Repair what the change broke, moving the SMALLEST block each time (§6 step 5):
//      per-block rules first (pin H6, draught H7, accessibility H2), then per table: H3 pairs,
//      wheelchair slots (H2), capacity (H1).
//   3. Place pending blocks hardest-first (§5.3 order). Table choice: lower move cost, then lower
//      soft penalty, then best fit, then lower tableId. If a block fits nowhere, ejection chains
//      (depth ≤ 2) are tried in order of increasing move cost; the first that works is taken.
//   4. Local search only on pending / displaced blocks, accepting a change only if it lowers move
//      cost, or keeps it equal while lowering the soft score.
//   5. Diff: every moved guest with from → to and a reason.
//
// Deterministic like solver.ts: no randomness, no clock; ties broken as documented inline.

import { explain } from './explain.js';
import { buildModel } from './model.js';
import { precheck } from './precheck.js';
import {
  SeatingState,
  buildBlocks,
  explainNoFit,
  greedyOrder,
  infeasibleResult,
  localSearch,
  overflowOf,
  solveFull,
  warmUnitsOf,
} from './solver.js';
import type { Assignment, Move, SolveRequest, SolveResult } from './types.js';

const EPS = 1e-9;

export function resolve(request: SolveRequest): SolveResult {
  const prev: Assignment = request.previous ?? {};
  const m = buildModel(request);
  const pre = precheck(m);
  if (pre.infeasible.length > 0) return infeasibleResult(m, pre.infeasible, pre.warnings);

  const blocks = buildBlocks(m);
  const s = new SeatingState(m, blocks);
  const { tables, cfg } = m;
  const label = (ti: number) => tables[ti]!.label;

  const blockOfGuest = new Map<string, number>();
  blocks.forEach((b, bi) => b.members.forEach((g) => blockOfGuest.set(g.id, bi)));

  /** S5 weight of one guest. */
  const weight = (bi: number, gid: string) => {
    const g = m.byId.get(gid)!;
    return cfg.W_MOVE * (g.warm || g.wheelchair ? 2 : 1);
  };
  /** Move cost of block bi if seated at table ti. */
  const mc = (bi: number, ti: number): number => {
    let c = 0;
    const tid = tables[ti]!.tableId;
    for (const g of blocks[bi]!.members) {
      const p = prev[g.id];
      if (p !== undefined && p !== tid) c += weight(bi, g.id);
    }
    return c;
  };
  /** Extra move cost incurred by taking block bi off table ti (members whose previous table is ti). */
  const leaveCost = (bi: number, ti: number): number => {
    let c = 0;
    const tid = tables[ti]!.tableId;
    for (const g of blocks[bi]!.members) if (prev[g.id] === tid) c += weight(bi, g.id);
    return c;
  };

  const reasons = new Map<number, string>();
  const pending: number[] = [];
  const movable = new Set<number>();
  const markPending = (bi: number, reason?: string) => {
    pending.push(bi);
    movable.add(bi);
    if (reason && !reasons.has(bi)) reasons.set(bi, reason);
  };

  // ---- 1. Keep blocks that were together at one existing table ----
  blocks.forEach((b, bi) => {
    const prevTables = b.members.map((g) => prev[g.id]);
    const known = prevTables.filter((p): p is string => p !== undefined && m.tableIndex.has(p));
    if (known.length === b.members.length && known.every((p) => p === known[0])) {
      s.place(bi, m.tableIndex.get(known[0]!)!); // forced: checked in step 2
    } else if (known.length === 0) {
      markPending(bi); // entirely new guests
    } else {
      markPending(bi, 'household changed (new or re-grouped members); re-seated together (H4)');
    }
  });

  // ---- 2. Repair what the change broke, evicting the smallest block each time ----
  // Eviction preference: lower cost-to-move first; then fewer seat units; then the HIGHER blockId
  // is evicted (stable rule: the lower blockId keeps its seat). Pinned blocks are never evicted.
  const evictFirst = (a: number, b: number, ti: number): number => {
    const ca = leaveCost(a, ti);
    const cb = leaveCost(b, ti);
    if (ca !== cb) return ca - cb;
    const ua = blocks[a]!.units;
    const ub = blocks[b]!.units;
    if (ua !== ub) return ua - ub;
    return blocks[b]!.id < blocks[a]!.id ? -1 : 1;
  };
  const evict = (bi: number, reason: string) => {
    s.remove(bi);
    markPending(bi, reason);
  };

  for (let bi = 0; bi < blocks.length; bi++) {
    const ti = s.tableOf[bi]!;
    if (ti < 0) continue;
    const b = blocks[bi]!;
    const t = tables[ti]!;
    if (b.pin >= 0 && b.pin !== ti) evict(bi, `pinned by the family to ${label(b.pin)} (H6)`);
    else if (b.warmCount > 0 && t.zone === 'DRAUGHT') evict(bi, 'now needs warmth; moved away from the draught (H7)');
    else if (b.wheelchairs > 0 && !t.accessible) evict(bi, 'now uses a wheelchair; moved to an accessible table (H2)');
  }

  for (let ti = 0; ti < tables.length; ti++) {
    const t = tables[ti]!;
    // H3: incompatible pair at the same table
    for (;;) {
      let pair: [number, number, string] | undefined;
      for (const bi of s.blocksAt(ti)) {
        for (const e of blocks[bi]!.ext) {
          if (s.guestTable.get(e) === ti) {
            pair = [bi, blockOfGuest.get(e)!, e];
            break;
          }
        }
        if (pair) break;
      }
      if (!pair) break;
      const [a, b] = pair;
      const aPinned = blocks[a]!.pin >= 0;
      const bPinned = blocks[b]!.pin >= 0;
      const loser = aPinned ? b : bPinned ? a : evictFirst(a, b, ti) < 0 ? a : b;
      const winner = loser === a ? b : a;
      const partner = blocks[winner]!.members.find((g) => blocks[loser]!.ext.includes(g.id))!;
      evict(loser, `moved apart from ${partner.name} (incompatible, H3)`);
    }
    // H2: wheelchair slots
    while (s.wheel[ti]! > t.wheelchairSlots) {
      const cands = s.blocksAt(ti).filter((bi) => blocks[bi]!.wheelchairs > 0 && blocks[bi]!.pin < 0);
      if (cands.length === 0) break;
      cands.sort((a, b) => evictFirst(a, b, ti));
      evict(cands[0]!, `moved to free a wheelchair slot at ${t.label} (H2)`);
    }
    // H1: capacity
    while (s.used[ti]! > t.seatUnits) {
      const over = s.used[ti]! - t.seatUnits;
      const cands = s.blocksAt(ti).filter((bi) => blocks[bi]!.pin < 0);
      if (cands.length === 0) break;
      cands.sort((a, b) => evictFirst(a, b, ti));
      const enough = cands.find((bi) => blocks[bi]!.units >= over);
      evict(enough ?? cands[0]!, `moved to free seats at ${t.label} (H1)`);
    }
  }

  // ---- 3. Place pending blocks, hardest first ----
  /** Lexicographic table choice: move cost → soft penalty → best fit → lower tableId. */
  const bestTableLex = (bi: number, exclude = -1): number => {
    let best = -1;
    let key: [number, number, number] = [Infinity, Infinity, Infinity];
    for (let ti = 0; ti < tables.length; ti++) {
      if (ti === exclude || !s.fits(bi, ti)) continue;
      const k: [number, number, number] = [mc(bi, ti), s.cost(bi, ti), tables[ti]!.seatUnits - s.used[ti]! - blocks[bi]!.units];
      const better =
        k[0] < key[0] - EPS ||
        (Math.abs(k[0] - key[0]) <= EPS && (k[1] < key[1] - EPS || (Math.abs(k[1] - key[1]) <= EPS && k[2] < key[2])));
      if (better) {
        best = ti;
        key = k;
      }
    }
    return best;
  };

  /** Ejection chains (depth ≤ 2) ordered by move cost of the ejected blocks (§6 step 3). */
  const repairLex = (bi: number): boolean => {
    const b = blocks[bi]!;
    type Cand = { ti: number; ej: number[]; cost: number; soft: number };
    const cands: Cand[] = [];
    for (let ti = 0; ti < tables.length; ti++) {
      if (b.pin >= 0 && b.pin !== ti) continue;
      const here = s.blocksAt(ti).filter((ci) => blocks[ci]!.pin < 0);
      const soft = s.cost(bi, ti);
      for (const c of here) cands.push({ ti, ej: [c], cost: leaveCost(c, ti), soft });
      for (let x = 0; x < here.length; x++) {
        for (let y = x + 1; y < here.length; y++) {
          cands.push({ ti, ej: [here[x]!, here[y]!], cost: leaveCost(here[x]!, ti) + leaveCost(here[y]!, ti), soft });
        }
      }
    }
    // Order: move cost → depth → soft penalty for the block → tableId → ejected blockIds.
    cands.sort(
      (p, q) =>
        p.cost - q.cost ||
        p.ej.length - q.ej.length ||
        (Math.abs(p.soft - q.soft) > EPS ? p.soft - q.soft : 0) ||
        p.ti - q.ti ||
        (p.ej.join(',') < q.ej.join(',') ? -1 : p.ej.join(',') > q.ej.join(',') ? 1 : 0),
    );
    for (const { ti, ej } of cands) {
      for (const c of ej) s.remove(c);
      if (!s.fits(bi, ti)) {
        for (const c of ej) s.place(c, ti);
        continue;
      }
      s.place(bi, ti);
      const placed: number[] = [];
      let ok = true;
      for (const c of ej) {
        const t2 = bestTableLex(c, ti);
        if (t2 < 0) {
          ok = false;
          break;
        }
        s.place(c, t2);
        placed.push(c);
      }
      if (ok) {
        const who = b.members[0]!.name.split(' ').slice(1).join(' ') || b.householdId;
        for (const c of ej) {
          movable.add(c);
          if (!reasons.has(c)) reasons.set(c, `moved to free space at ${label(ti)} for the ${who} household`);
        }
        return true;
      }
      for (const c of placed) s.remove(c);
      s.remove(bi);
      for (const c of ej) s.place(c, ti);
    }
    return false;
  };

  for (const bi of greedyOrder(blocks, pending)) {
    if (s.tableOf[bi]! >= 0) continue;
    const ti = bestTableLex(bi);
    if (ti >= 0) {
      s.place(bi, ti);
      continue;
    }
    if (!repairLex(bi)) return infeasibleResult(m, [explainNoFit(s, bi)], pre.warnings, s.evaluations);
  }

  // ---- 4. Local search on pending / displaced blocks only, lexicographic acceptance ----
  const stoppedBy = localSearch(s, {
    movable: (bi) => movable.has(bi),
    accept: (delta, moved) => {
      let dm = 0;
      for (const { bi, from, to } of moved) dm += mc(bi, to) - mc(bi, from);
      return dm < -EPS || (Math.abs(dm) <= EPS && delta < -EPS);
    },
  });

  // ---- 5. Result ----
  const assignment = s.assignment();
  const diff: Move[] = [];
  let s5 = 0;
  for (const g of m.guests) {
    const p = prev[g.id];
    const now = assignment[g.id];
    if (p === undefined || now === undefined || p === now) continue;
    const bi = blockOfGuest.get(g.id)!;
    s5 += weight(bi, g.id);
    diff.push({ guestId: g.id, from: p, to: now, reason: reasons.get(bi) ?? 'moved by repair' });
  }
  const breakdown = { ...s.breakdown(), S5: s5 };

  // Overflow reasons: blocks the re-solve kept in place were never candidates for a warmth move.
  const overflow = overflowOf(s).map((o) => {
    const bi = blockOfGuest.get(o.guestId)!;
    if (movable.has(bi) || o.reasonCode === 'PINNED') return o;
    return {
      ...o,
      reasonCode: 'KEPT_IN_PLACE' as const,
      reason: `Kept at their approved seat at ${tables[s.tableOf[bi]!]!.label}, away from the draught (a late-RSVP re-solve moves nobody just for warmth; run Solve seating to rebalance)`,
    };
  });

  // Metric (§6): how many existing guests a full solve from scratch would have moved.
  const full = solveFull({ tables: request.tables, guests: request.guests, ...(request.config ? { config: request.config } : {}) });
  let movedByFullSolve: number | null = null;
  if (full.status === 'OK' && full.assignment) {
    movedByFullSolve = m.guests.filter((g) => prev[g.id] !== undefined && full.assignment![g.id] !== prev[g.id]).length;
  }

  const ex = explain(m, { assignment, overflow, warnings: pre.warnings, diff });
  return {
    status: 'OK',
    assignment,
    hardViolations: [],
    softScore: breakdown.S1 + breakdown.S2 + breakdown.S3 + breakdown.S5 + breakdown.S6,
    breakdown,
    warnings: pre.warnings,
    contention: { warmUnits: warmUnitsOf(m), warmthDemand: m.guests.filter((g) => g.warm).length, overflow, summary: ex.summary },
    diff,
    movement: { moved: diff.length, movedByFullSolve },
    explanations: ex.explanations,
    stats: { evaluations: s.evaluations, ms: 0, stoppedBy },
  };
}
