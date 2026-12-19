// Deterministic full solve (SEATING_SOLVER_SPEC.md §5; Phase A4).
//
//   precheck (P1–P6) → placement blocks (§5.2) → hardest-first greedy (§5.3)
//   → ejection-chain repair, depth ≤ 2 (§5.4) → move/swap local search (§5.5)
//
// DETERMINISM RULES (DECISION #21.6, Krupa's A4 instruction). This file uses no randomness and
// no clock: no Math.random, no PRNG, no Date.now, no performance.now. Timing is measured by the
// caller (src/index.ts). Every iteration is over canonical order (tables by tableId, guests by
// guestId, blocks by blockId), and every tie is broken by a stable, documented rule:
//   - greedy table choice: lower added penalty → fewer free units left (best fit) → lower tableId
//   - block order: the §5.3 keys, then lower blockId
//   - repair: target tables by lower added penalty, then lower tableId; ejected blocks by lower blockId
//   - local search: first strictly-improving candidate in scan order (blocks by blockId, tables by
//     tableId, swap pairs by (lower blockId, higher blockId)); "strictly" means by more than EPS,
//     so floating-point noise can never cause a cycle.
//
// The solver keeps its own incremental checks; it does NOT import the validator. Tests judge its
// output with the independent validator (§7).

import { explain } from './explain.js';
import { buildModel, type GuestInfo, type HouseholdInfo, type Model } from './model.js';
import { precheck } from './precheck.js';
import type {
  Assignment,
  GuestRef,
  HardRuleId,
  InfeasibilityReason,
  OverflowReasonCode,
  SoftBreakdown,
  SolveRequest,
  SolveResult,
  Warning,
} from './types.js';

/** Penalties closer than this are treated as equal (ties) and improvements must exceed it. */
const EPS = 1e-9;

export interface Block {
  /** householdId, or householdId#k for the k-th piece of a household that must split. */
  id: string;
  householdId: string;
  members: GuestInfo[];
  units: number;
  wheelchairs: number;
  warmCount: number;
  /** Highest S1 priority among members who need warmth (0 if none). */
  maxPriority: number;
  /** Σ S1 priority of needs-warmth members ÷ seat units: greedy key 3 (DECISION #32). */
  warmPerSeat: number;
  /** Pinned table index, or -1. */
  pin: number;
  /** Incompatible guestIds outside this block, sorted. */
  ext: string[];
}

const byStr = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

// ---------------------------------------------------------------------------
// §5.2 Placement blocks
// ---------------------------------------------------------------------------

/**
 * Split a household that can't sit together into the fewest groups (H4, DECISION #29).
 * Exact backtracking (households are small). Members are placed largest first into the
 * least-loaded group, so pieces come out balanced, which packs more easily.
 * Members pinned to different tables are treated like an incompatible pair.
 */
function partitionHousehold(m: Model, h: HouseholdInfo): GuestInfo[][] {
  const members = h.members.slice().sort((a, b) => b.units - a.units || byStr(a.id, b.id));
  const clash = (a: GuestInfo, b: GuestInfo): boolean =>
    (m.incompatible.get(a.id)?.has(b.id) ?? false) ||
    (a.pinnedTableId !== undefined && b.pinnedTableId !== undefined && a.pinnedTableId !== b.pinnedTableId);
  const cap = m.maxSeatUnits;

  for (let k = Math.max(1, Math.ceil(h.units / cap)); k <= members.length; k++) {
    const groups: GuestInfo[][] = Array.from({ length: k }, () => []);
    const load = new Array<number>(k).fill(0);
    const place = (i: number): boolean => {
      if (i === members.length) return true;
      const g = members[i]!;
      // Least-loaded group first (tie: lower index); only one empty group is ever tried.
      const order = groups.map((_, j) => j).sort((a, b) => load[a]! - load[b]! || a - b);
      let triedEmpty = false;
      for (const j of order) {
        if (groups[j]!.length === 0) {
          if (triedEmpty) continue;
          triedEmpty = true;
        }
        if (load[j]! + g.units > cap) continue;
        if (groups[j]!.some((o) => clash(o, g))) continue;
        groups[j]!.push(g);
        load[j] = load[j]! + g.units;
        if (place(i + 1)) return true;
        groups[j]!.pop();
        load[j] = load[j]! - g.units;
      }
      return false;
    };
    if (place(0)) {
      return groups
        .map((grp) => grp.slice().sort((a, b) => byStr(a.id, b.id)))
        .sort((a, b) => byStr(a[0]!.id, b[0]!.id));
    }
  }
  return members.map((g) => [g]); // unreachable for valid input (every guest fits a table)
}

export function buildBlocks(m: Model): Block[] {
  const blocks: Block[] = [];
  for (const h of m.households) {
    const groups = h.together ? [h.members] : partitionHousehold(m, h);
    groups.forEach((members, k) => {
      const ids = new Set(members.map((g) => g.id));
      const ext = new Set<string>();
      for (const g of members) for (const o of m.incompatible.get(g.id) ?? []) if (!ids.has(o)) ext.add(o);
      const pinned = members.find((g) => g.pinnedTableId !== undefined && m.tableIndex.has(g.pinnedTableId));
      const units = members.reduce((n, g) => n + g.units, 0);
      blocks.push({
        id: groups.length === 1 ? h.householdId : `${h.householdId}#${k + 1}`,
        householdId: h.householdId,
        members,
        units,
        warmPerSeat: members.reduce((p, g) => (g.warm ? p + g.priority : p), 0) / units,
        wheelchairs: members.filter((g) => g.wheelchair).length,
        warmCount: members.filter((g) => g.warm).length,
        maxPriority: members.reduce((p, g) => (g.warm ? Math.max(p, g.priority) : p), 0),
        pin: pinned ? (m.tableIndex.get(pinned.pinnedTableId as string) as number) : -1,
        ext: [...ext].sort(byStr),
      });
    });
  }
  return blocks.sort((a, b) => byStr(a.id, b.id));
}

// ---------------------------------------------------------------------------
// Search state with incremental bookkeeping
// ---------------------------------------------------------------------------

export class SeatingState {
  readonly m: Model;
  readonly blocks: Block[];
  readonly tableOf: Int32Array;
  readonly used: number[];
  readonly wheel: number[];
  /** guestId -> table index, for placed guests. */
  readonly guestTable = new Map<string, number>();
  /** householdId -> (table index -> number of that household's blocks there). */
  readonly hhTables = new Map<string, Map<number, number>>();
  /** S1 + S3 for block b at table t (independent of other blocks). */
  readonly staticCost: Float64Array;
  evaluations = 0;

  constructor(m: Model, blocks: Block[]) {
    this.m = m;
    this.blocks = blocks;
    const T = m.tables.length;
    this.tableOf = new Int32Array(blocks.length).fill(-1);
    this.used = new Array<number>(T).fill(0);
    this.wheel = new Array<number>(T).fill(0);
    this.staticCost = new Float64Array(blocks.length * T);
    blocks.forEach((b, bi) => {
      m.tables.forEach((t, ti) => {
        let c = 0;
        for (const g of b.members) {
          if (g.warm && t.zone !== 'WARM') c += m.cfg.W_WARM * g.priority; // S1
          if (g.mobility && !t.accessible) c += m.cfg.W_ACCESS; // S3
        }
        this.staticCost[bi * T + ti] = c;
      });
    });
  }

  place(bi: number, ti: number): void {
    const b = this.blocks[bi]!;
    this.tableOf[bi] = ti;
    this.used[ti] = this.used[ti]! + b.units;
    this.wheel[ti] = this.wheel[ti]! + b.wheelchairs;
    for (const g of b.members) this.guestTable.set(g.id, ti);
    let hh = this.hhTables.get(b.householdId);
    if (!hh) {
      hh = new Map();
      this.hhTables.set(b.householdId, hh);
    }
    hh.set(ti, (hh.get(ti) ?? 0) + 1);
  }

  remove(bi: number): number {
    const b = this.blocks[bi]!;
    const ti = this.tableOf[bi]!;
    if (ti < 0) return -1;
    this.tableOf[bi] = -1;
    this.used[ti] = this.used[ti]! - b.units;
    this.wheel[ti] = this.wheel[ti]! - b.wheelchairs;
    for (const g of b.members) this.guestTable.delete(g.id);
    const hh = this.hhTables.get(b.householdId)!;
    const n = (hh.get(ti) ?? 0) - 1;
    if (n <= 0) hh.delete(ti);
    else hh.set(ti, n);
    return ti;
  }

  /** Hard rules H1, H2, H3, H6, H7 for block bi at table ti, given the CURRENT state (bi not placed). */
  fits(bi: number, ti: number): boolean {
    const b = this.blocks[bi]!;
    const t = this.m.tables[ti]!;
    if (b.pin >= 0 && b.pin !== ti) return false; // H6
    if (this.used[ti]! + b.units > t.seatUnits) return false; // H1
    if (b.wheelchairs > 0 && (!t.accessible || this.wheel[ti]! + b.wheelchairs > t.wheelchairSlots)) return false; // H2
    if (b.warmCount > 0 && t.zone === 'DRAUGHT') return false; // H7
    for (const e of b.ext) if (this.guestTable.get(e) === ti) return false; // H3
    return true;
  }

  /**
   * Penalty block bi would contribute at table ti given the CURRENT state (bi not placed):
   * S1 + S3 (static) + S2 (incompatible guests at neighbouring tables) + S6 (adds a table to
   * an already-placed household). Every pairwise term is counted once, from the moving side.
   */
  cost(bi: number, ti: number): number {
    const b = this.blocks[bi]!;
    let c = this.staticCost[bi * this.m.tables.length + ti]!;
    const nb = this.m.neighbour[ti]!;
    for (const e of b.ext) {
      const te = this.guestTable.get(e);
      if (te !== undefined && nb[te]) c += this.m.cfg.W_NEIGHBOUR;
    }
    const hh = this.hhTables.get(b.householdId);
    if (hh && hh.size > 0 && !hh.has(ti)) c += this.m.cfg.W_SPLIT;
    return c;
  }

  /** Best feasible table for bi under the greedy rule, excluding `exclude`; -1 if none. */
  bestTable(bi: number, exclude = -1): number {
    const b = this.blocks[bi]!;
    let best = -1;
    let bestCost = Infinity;
    let bestFree = Infinity;
    for (let ti = 0; ti < this.m.tables.length; ti++) {
      if (ti === exclude || !this.fits(bi, ti)) continue;
      const c = this.cost(bi, ti);
      const free = this.m.tables[ti]!.seatUnits - this.used[ti]! - b.units;
      // Tie-break: lower penalty, then fewer free units left (best fit), then lower tableId (ti order).
      if (c < bestCost - EPS || (Math.abs(c - bestCost) <= EPS && free < bestFree)) {
        best = ti;
        bestCost = c;
        bestFree = free;
      }
    }
    return best;
  }

  blocksAt(ti: number): number[] {
    const out: number[] = [];
    for (let bi = 0; bi < this.blocks.length; bi++) if (this.tableOf[bi] === ti) out.push(bi);
    return out; // already in blockId order (blocks are sorted by id)
  }

  /** Full soft score from scratch (the solver's own scoring; the validator re-scores independently). */
  breakdown(): SoftBreakdown {
    const { m } = this;
    const out: SoftBreakdown = { S1: 0, S2: 0, S3: 0, S5: 0, S6: 0 };
    for (const g of m.guests) {
      const ti = this.guestTable.get(g.id);
      if (ti === undefined) continue;
      const t = m.tables[ti]!;
      if (g.warm && t.zone !== 'WARM') out.S1 += m.cfg.W_WARM * g.priority;
      if (g.mobility && !t.accessible) out.S3 += m.cfg.W_ACCESS;
    }
    for (const g of m.guests) {
      for (const o of m.incompatible.get(g.id) ?? []) {
        if (o <= g.id) continue;
        const a = this.guestTable.get(g.id);
        const b = this.guestTable.get(o);
        if (a !== undefined && b !== undefined && m.neighbour[a]![b]) out.S2 += m.cfg.W_NEIGHBOUR;
      }
    }
    for (const hh of [...this.hhTables.keys()].sort(byStr)) {
      const span = this.hhTables.get(hh)!.size;
      if (span > 1) out.S6 += m.cfg.W_SPLIT * (span - 1);
    }
    return out;
  }

  assignment(): Assignment {
    const out: Assignment = {};
    for (const g of this.m.guests) {
      const ti = this.guestTable.get(g.id);
      if (ti !== undefined) out[g.id] = this.m.tables[ti]!.tableId;
    }
    return out;
  }
}

// ---------------------------------------------------------------------------
// §5.3 Greedy order and §5.4 repair
// ---------------------------------------------------------------------------

/**
 * §5.3 (v1.2): pinned first, wheelchairs desc, warmth per seat desc (DECISION #32), units desc,
 * incompatibility links desc, then lower blockId (stable tie-break).
 */
export function greedyOrder(blocks: Block[], subset?: number[]): number[] {
  const idx = subset ?? blocks.map((_, i) => i);
  return idx.slice().sort((i, j) => {
    const a = blocks[i]!;
    const b = blocks[j]!;
    return (
      Number(b.pin >= 0) - Number(a.pin >= 0) ||
      b.wheelchairs - a.wheelchairs ||
      (b.warmPerSeat - a.warmPerSeat > EPS ? 1 : a.warmPerSeat - b.warmPerSeat > EPS ? -1 : 0) ||
      b.units - a.units ||
      b.ext.length - a.ext.length ||
      byStr(a.id, b.id)
    );
  });
}

/**
 * §5.4: block bi fits nowhere. Try ejection chains: move one already-placed block off a target
 * table to make room (depth 1), then two (depth 2). Target tables are tried in order of lower
 * added penalty for bi, then lower tableId; ejected blocks in blockId order. Returns true and
 * leaves the state changed on success; on failure the state is exactly as before.
 * `movable(ci)` lets re-solve restrict which blocks may be ejected.
 */
export function repair(s: SeatingState, bi: number, movable: (ci: number) => boolean = () => true): boolean {
  const T = s.m.tables.length;
  const b = s.blocks[bi]!;
  const targets = [...Array(T).keys()]
    .filter((ti) => b.pin < 0 || b.pin === ti)
    .map((ti) => ({ ti, c: s.cost(bi, ti) }))
    .sort((x, y) => (Math.abs(x.c - y.c) <= EPS ? x.ti - y.ti : x.c - y.c))
    .map((x) => x.ti);

  // Depth 1
  for (const ti of targets) {
    for (const ci of s.blocksAt(ti)) {
      if (s.blocks[ci]!.pin >= 0 || !movable(ci)) continue;
      s.remove(ci);
      if (s.fits(bi, ti)) {
        s.place(bi, ti);
        const t2 = s.bestTable(ci, ti);
        if (t2 >= 0) {
          s.place(ci, t2);
          return true;
        }
        s.remove(bi);
      }
      s.place(ci, ti);
    }
  }
  // Depth 2
  for (const ti of targets) {
    const here = s.blocksAt(ti).filter((ci) => s.blocks[ci]!.pin < 0 && movable(ci));
    for (let x = 0; x < here.length; x++) {
      for (let y = x + 1; y < here.length; y++) {
        const c1 = here[x]!;
        const c2 = here[y]!;
        s.remove(c1);
        s.remove(c2);
        if (s.fits(bi, ti)) {
          s.place(bi, ti);
          const t1 = s.bestTable(c1, ti);
          if (t1 >= 0) {
            s.place(c1, t1);
            const t2 = s.bestTable(c2, ti);
            if (t2 >= 0) {
              s.place(c2, t2);
              return true;
            }
            s.remove(c1);
          }
          s.remove(bi);
        }
        s.place(c1, ti);
        s.place(c2, ti);
      }
    }
  }
  return false;
}

/** Why block bi fits nowhere: the first rule (H6, H2, H7, H3, H1) that eliminates the last tables. */
export function explainNoFit(s: SeatingState, bi: number): InfeasibilityReason {
  const b = s.blocks[bi]!;
  const { tables } = s.m;
  const surname = b.members[0]!.name.split(' ').slice(1).join(' ') || b.householdId;
  const parts = [`${b.members.length} guest${b.members.length === 1 ? '' : 's'}`, `${b.units} seat units`];
  if (b.wheelchairs > 0) parts.push(`${b.wheelchairs} wheelchair`);
  if (b.warmCount > 0) parts.push('needs warmth');
  const who = `${surname} household${b.id !== b.householdId ? ` (part ${b.id.split('#')[1]})` : ''} (${parts.join(', ')})`;

  let cands = [...tables.keys()];
  const steps: [HardRuleId, (ti: number) => boolean, string][] = [
    ['H6', (ti) => b.pin < 0 || b.pin === ti, 'pinned'],
    ['H2', (ti) => b.wheelchairs === 0 || (tables[ti]!.accessible && s.wheel[ti]! + b.wheelchairs <= tables[ti]!.wheelchairSlots), 'accessible'],
    ['H7', (ti) => b.warmCount === 0 || tables[ti]!.zone !== 'DRAUGHT', 'non-draught'],
    ['H3', (ti) => b.ext.every((e) => s.guestTable.get(e) !== ti), 'conflict-free'],
    ['H1', (ti) => s.used[ti]! + b.units <= tables[ti]!.seatUnits, ''],
  ];
  const adjectives: string[] = [];
  for (const [rule, ok, adj] of steps) {
    const next = cands.filter(ok);
    if (next.length === 0) {
      const kind = [...adjectives, ...(rule === 'H1' ? [] : [adj])].filter(Boolean).join(' ');
      return {
        check: rule,
        message: `${who}: no ${kind ? `${kind} ` : ''}table has ${b.units} free seat units`,
        needed: b.units,
        available: Math.max(0, ...cands.map((ti) => tables[ti]!.seatUnits - s.used[ti]!)),
        guestIds: b.members.map((g) => g.id),
      };
    }
    cands = next;
    if (adj && rule !== 'H6' && (rule !== 'H2' || b.wheelchairs > 0) && (rule !== 'H7' || b.warmCount > 0) && (rule !== 'H3' || b.ext.length > 0)) {
      adjectives.push(adj);
    }
  }
  return { check: 'H1', message: `${who}: could not be placed`, guestIds: b.members.map((g) => g.id) };
}

// ---------------------------------------------------------------------------
// §5.5 Local search
// ---------------------------------------------------------------------------

export interface LocalSearchOptions {
  /** Blocks allowed to move (default: all non-pinned). */
  movable?: (bi: number) => boolean;
  /**
   * Acceptance rule for a candidate with soft-score delta `delta` (default: delta < −EPS).
   * Re-solve (A6) supplies its own rule for the lexicographic objective.
   */
  accept?: (delta: number, moved: { bi: number; from: number; to: number }[]) => boolean;
}

/**
 * First-improvement local search over (a) moving one block, (b) swapping two blocks on different
 * tables. Scan order is canonical; after each accepted change the scan restarts from the top (§5.5).
 * Stops when a full scan finds no strict improvement, or at MAX_EVALUATIONS (one evaluation =
 * one candidate move or swap examined, feasible or not).
 */
export function localSearch(s: SeatingState, opts: LocalSearchOptions = {}): 'CONVERGED' | 'EVALUATION_CAP' {
  const B = s.blocks.length;
  const T = s.m.tables.length;
  const max = s.m.cfg.MAX_EVALUATIONS;
  const canMove = (bi: number) => s.blocks[bi]!.pin < 0 && s.tableOf[bi]! >= 0 && (opts.movable ? opts.movable(bi) : true);
  const accept = opts.accept ?? ((d: number) => d < -EPS);

  for (;;) {
    let changed = false;

    // (a) moves
    for (let bi = 0; bi < B && !changed; bi++) {
      if (!canMove(bi)) continue;
      const from = s.remove(bi);
      const c0 = s.cost(bi, from);
      for (let ti = 0; ti < T; ti++) {
        if (ti === from) continue;
        if (s.evaluations >= max) {
          s.place(bi, from);
          return 'EVALUATION_CAP';
        }
        s.evaluations++;
        if (!s.fits(bi, ti)) continue;
        const d = s.cost(bi, ti) - c0;
        if (accept(d, [{ bi, from, to: ti }])) {
          s.place(bi, ti);
          changed = true;
          break;
        }
      }
      if (!changed) s.place(bi, from);
    }
    if (changed) continue;

    // (b) swaps
    for (let i = 0; i < B && !changed; i++) {
      if (!canMove(i)) continue;
      for (let j = i + 1; j < B; j++) {
        if (!canMove(j) || s.tableOf[i] === s.tableOf[j]) continue;
        if (s.evaluations >= max) return 'EVALUATION_CAP';
        s.evaluations++;
        const ti = s.remove(i);
        const tj = s.remove(j);
        if (s.fits(i, tj) && s.fits(j, ti)) {
          const d = s.cost(i, tj) + s.cost(j, ti) - s.cost(i, ti) - s.cost(j, tj);
          if (accept(d, [{ bi: i, from: ti, to: tj }, { bi: j, from: tj, to: ti }])) {
            s.place(i, tj);
            s.place(j, ti);
            changed = true;
            break;
          }
        }
        s.place(i, ti);
        s.place(j, tj);
      }
    }
    if (!changed) return 'CONVERGED';
  }
}

// ---------------------------------------------------------------------------
// Result helpers
// ---------------------------------------------------------------------------

const ZERO: SoftBreakdown = { S1: 0, S2: 0, S3: 0, S5: 0, S6: 0 };

export function warmUnitsOf(m: Model): number {
  return m.tables.filter((t) => t.zone === 'WARM').reduce((n, t) => n + t.seatUnits, 0);
}

/**
 * A5: needs-warmth guests not at a WARM table, highest priority first (ties: lower guestId), each
 * with a reason derived from facts of the final plan (spec §8, T2):
 *   PINNED    the family pinned their block to this table
 *   TRADE_OFF their block could move to a warm table, or swap with a warm-table block in a way
 *             that lowers S1, but local search rejected it because the total soft score
 *             (accessibility, split household, neighbouring conflict) would not improve
 *   NO_ROOM   no warm table can take their block, and no swap with any warm-table block is feasible
 *   OUTRANKED swaps are feasible, but every warm-table block they could swap with has at least
 *             as much total warmth priority (so swapping would not lower S1)
 * T2 re-derives each code independently through the validator.
 */
export function overflowOf(s: SeatingState): GuestRef[] {
  const { m } = s;
  const blockOfGuest = new Map<string, number>();
  s.blocks.forEach((b, bi) => b.members.forEach((g) => blockOfGuest.set(g.id, bi)));
  const warmTables = [...m.tables.keys()].filter((ti) => m.tables[ti]!.zone === 'WARM');
  const warmSum = (bi: number) => s.blocks[bi]!.members.reduce((p, g) => (g.warm ? p + g.priority : p), 0);

  const codeOf = new Map<number, OverflowReasonCode>();
  const codeFor = (bi: number): OverflowReasonCode => {
    const cached = codeOf.get(bi);
    if (cached) return cached;
    const b = s.blocks[bi]!;
    const tb = s.tableOf[bi]!;
    let code: OverflowReasonCode;
    if (b.pin >= 0) {
      code = 'PINNED';
    } else {
      s.remove(bi);
      const moveFeasible = warmTables.some((w) => s.fits(bi, w));
      s.place(bi, tb);
      let swapFeasible = false;
      let swapHelpsWarmth = false;
      for (const w of warmTables) {
        for (const ci of s.blocksAt(w)) {
          if (s.blocks[ci]!.pin >= 0) continue;
          s.remove(bi);
          s.remove(ci);
          if (s.fits(bi, w) && s.fits(ci, tb)) {
            swapFeasible = true;
            if (m.cfg.W_WARM * (warmSum(ci) - warmSum(bi)) < -EPS) swapHelpsWarmth = true;
          }
          s.place(ci, w);
          s.place(bi, tb);
        }
      }
      code = moveFeasible || swapHelpsWarmth ? 'TRADE_OFF' : swapFeasible ? 'OUTRANKED' : 'NO_ROOM';
    }
    codeOf.set(bi, code);
    return code;
  };

  return m.guests
    .filter((g) => g.warm && m.tables[s.guestTable.get(g.id) ?? -1]?.zone !== 'WARM')
    .sort((a, b) => (Math.abs(b.priority - a.priority) > EPS ? b.priority - a.priority : byStr(a.id, b.id)))
    .map((g) => {
      const bi = blockOfGuest.get(g.id)!;
      const b = s.blocks[bi]!;
      const t = m.tables[s.tableOf[bi]!]!;
      const code = codeFor(bi);
      const where = `seated away from the draught at ${t.label}`;
      const group = b.id === b.householdId ? `Household of ${b.members.length}` : `This part of the household (${b.members.length})`;
      const reason =
        code === 'PINNED'
          ? `Pinned by the family to ${t.label}; ${where}`
          : code === 'NO_ROOM'
            ? `${group} (${b.units} seat units${b.wheelchairs ? `, ${b.wheelchairs} wheelchair` : ''}) doesn't fit the remaining warm space; ${where}`
            : code === 'OUTRANKED'
              ? `Every warm-table household it could swap with brings at least as much warmth need; ${where}`
              : `A warm seat would cost more elsewhere (accessible seating, keeping the household together, or distance from an incompatible guest); ${where}`;
      return { guestId: g.id, name: g.name, priority: Math.round(g.priority * 100) / 100, reason, reasonCode: code };
    });
}

export function infeasibleResult(m: Model, reasons: InfeasibilityReason[], warnings: Warning[], evaluations = 0): SolveResult {
  return {
    status: 'INFEASIBLE',
    hardViolations: [],
    softScore: 0,
    breakdown: { ...ZERO },
    infeasibility: reasons,
    warnings,
    contention: { warmUnits: warmUnitsOf(m), warmthDemand: m.guests.filter((g) => g.warm).length, overflow: [] },
    explanations: {},
    stats: { evaluations, ms: 0 },
  };
}

// ---------------------------------------------------------------------------
// Full solve
// ---------------------------------------------------------------------------

/**
 * Deterministic full solve. stats.ms is always 0 here; src/index.ts measures time around it,
 * so this function's output is byte-identical for identical input (T10).
 */
export function solveFull(request: SolveRequest): SolveResult {
  const m = buildModel(request);
  const pre = precheck(m);
  if (pre.infeasible.length > 0) return infeasibleResult(m, pre.infeasible, pre.warnings);

  const blocks = buildBlocks(m);
  const s = new SeatingState(m, blocks);

  for (const bi of greedyOrder(blocks)) {
    const ti = s.bestTable(bi);
    if (ti >= 0) {
      s.place(bi, ti);
      continue;
    }
    if (!repair(s, bi)) return infeasibleResult(m, [explainNoFit(s, bi)], pre.warnings, s.evaluations);
  }

  const stoppedBy = localSearch(s);
  const breakdown = s.breakdown();
  const assignment = s.assignment();
  const overflow = overflowOf(s);
  const ex = explain(m, { assignment, overflow, warnings: pre.warnings });
  return {
    status: 'OK',
    assignment,
    hardViolations: [],
    softScore: breakdown.S1 + breakdown.S2 + breakdown.S3 + breakdown.S5 + breakdown.S6,
    breakdown,
    warnings: pre.warnings,
    contention: { warmUnits: warmUnitsOf(m), warmthDemand: m.guests.filter((g) => g.warm).length, overflow, summary: ex.summary },
    explanations: ex.explanations,
    stats: { evaluations: s.evaluations, ms: 0, stoppedBy },
  };
}
