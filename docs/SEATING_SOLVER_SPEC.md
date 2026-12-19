# Mehfil — Winter Seating Solver Specification

**Status:** v1.2, approved scope (DECISION #16; amended by #18–#21, #29–#33). Implementation must match this spec. Changes need a logged decision.
**v1.2 changes:** greedy key 3 = warmth per seat (#32, §5.3); MAX_EVALUATIONS 500,000 (#33, §1.3); H4 minimum split is exact (#29); malformed input reported under H5/H6 (#30); `warnings` field on the result.
**v1.1 changes (DECISION #21):** lexicographic re-solve (§6), browser validator + snap-back + server re-validate on Approve (§7, §10), `memberships` table, no `events` table (§1.4), no Bedrock phrasing (§5.7, §8), Vitest (§11), per-test fixtures (§9).
**Code home (planned):** `/shared/seating/`. Pure TypeScript with no AWS dependencies. It runs in Lambda (solve / re-solve API) and in the browser (live validation while dragging).

---

## 0. The official problem

From the Winter Hacks 2026 suggested idea "Shaadi Seating Solver" (as provided by Krupa):

> Seat 400 guests at a winter wedding. Give grandparents a spot away from the draught, leave space for wheelchairs, and keep those two uncles at separate tables.
> The hard part: Finding a workable seating plan when everyone wants the same warm tables, then adjusting it when a family RSVPs at the last minute.

### Requirements traceability
| Official phrase | Rule(s) | Tests |
|---|---|---|
| "Seat 400 guests" | H1 capacity, H5 everyone seated once | T1, T15 |
| "grandparents a spot away from the draught" | H7 never at a DRAUGHT table; S1 prefer WARM | T2, T6 |
| "leave space for wheelchairs" | H2 accessible table, slot limit, wheelchair uses 2 seat units | T4, T5 |
| "keep those two uncles at separate tables" | H3 incompatible pairs apart; S2 not at neighbouring tables either | T3, T14 |
| "everyone wants the same warm tables" | S1 priority-weighted warmth + contention report | T2, T17 |
| "adjusting it when a family RSVPs at the last minute" | Re-solve with S5 movement penalty, pins kept | T11, T12, T13, T14 |
| *(implicit: families sit together)* | H4 households together; S6 split penalty for oversize households | T7, T8 |

---

## 1. Data model

### 1.1 TypeScript types (shared by solver, validator, API, UI)
```ts
type Zone = 'WARM' | 'STANDARD' | 'DRAUGHT';   // WARM = near heaters, away from doors; DRAUGHT = by entrance / open side

interface VenueTable {
  tableId: string;          // canonical sort key, e.g. "T01"
  label: string;            // "Table 1"
  seatUnits: number;        // default 10
  zone: Zone;
  accessible: boolean;      // step-free route + floor space for wheelchairs
  wheelchairSlots: number;  // max wheelchair users at this table (0 if !accessible)
  x: number; y: number;     // position on the venue map (also used for S2 neighbour distance)
}

interface Guest {
  guestId: string;          // canonical sort key, e.g. "G0231"
  name: string;
  householdId: string;      // guests sharing it sit together (H4)
  side: 'BRIDE' | 'GROOM' | 'BOTH';
  age?: number;
  role?: 'GRANDPARENT' | 'PARENT' | 'OTHER';
  needsWarmth?: boolean;    // explicit flag; see derivation rule below
  warmthPriority?: number;  // optional manual override of S1 priority (family decides)
  wheelchair: boolean;
  mobilityLimited: boolean; // walker/cane: prefers accessible table (S3), not a hard rule
  incompatibleWith: string[]; // guestIds; treated as symmetric
  rsvp: 'CONFIRMED' | 'PENDING' | 'DECLINED';
  pinnedTableId?: string;   // family's manual pin (H6)
}

interface SolveRequest {
  tables: VenueTable[];
  guests: Guest[];
  config?: Partial<SolverConfig>;
  previous?: Assignment;    // present only for re-solve (late RSVP / changes)
}

type Assignment = Record<string /*guestId*/, string /*tableId*/>;

interface SolveResult {
  status: 'OK' | 'INFEASIBLE';
  assignment?: Assignment;          // only when OK; never a plan that breaks a hard rule
  hardViolations: Violation[];      // must be [] when OK
  softScore: number;                // total penalty, lower is better
  breakdown: Record<'S1'|'S2'|'S3'|'S5'|'S6', number>;
  infeasibility?: InfeasibilityReason[];   // when INFEASIBLE: which pre-check/rule and the numbers
  contention: { warmUnits: number; warmthDemand: number; overflow: GuestRef[] }; // who wanted WARM and didn't get it
  diff?: Move[];                    // re-solve only: guests whose table changed, with reason
  explanations: Record<string, string[]>;  // per guest, generated from facts (§8)
  stats: { evaluations: number; ms: number };
}
```

### 1.2 Derivation rules
- `needsWarmth` = explicit flag **or** `role === 'GRANDPARENT'` **or** `age >= WARMTH_AGE` (default 70).
- Seat units: a wheelchair user uses `WHEELCHAIR_UNITS` (default 2): one place plus the space of a removed chair. Everyone else uses 1.
- Only `CONFIRMED` guests are seated. `PENDING` and `DECLINED` guests are not placed, and the UI shows the pending count.
- `incompatibleWith` is made symmetric before solving (A lists B ⇒ B is treated as listing A).

### 1.3 Config (defaults)
```ts
interface SolverConfig {
  WARMTH_AGE: 70; WHEELCHAIR_UNITS: 2;
  W_WARM: 10;          // S1 base penalty per needs-warmth guest not at WARM
  W_NEIGHBOUR: 3;      // S2 incompatible pair at neighbouring tables
  NEIGHBOUR_DIST: 1.5; // in table-grid units
  W_ACCESS: 4;         // S3 mobility-limited guest not at an accessible table
  W_MOVE: 6;           // S5 per moved guest (re-solve); ×2 for needs-warmth or wheelchair guests
  W_SPLIT: 8;          // S6 per extra table a household is split across
  MAX_EVALUATIONS: 500000; // deterministic stop for local search (no wall-clock limits); was 20000 until DECISION #33
}
```

### 1.4 Storage (DynamoDB, per DECISION #10, partitioned by `weddingId` for isolation per #11)
- `venue_tables`: PK `weddingId`, SK `tableId`
- `guests`: PK `weddingId`, SK `guestId`
- `seating_plans`: PK `weddingId`, SK `planVersion` (zero-padded). Attributes: `assignment`, `softScore`, `breakdown`, `status` (`DRAFT` | `APPROVED`), `createdBy`, `basedOnVersion`, `diff`. One plan of 400 entries is ~15 KB, well under the 400 KB item limit.
- `memberships`: PK `userSub`, SK `weddingId`, attribute `role`. Every handler checks it before any read or write (DECISION #11, #21.3).
- Approval: sets `status = APPROVED`, `approvedBy`, `approvedAt` on the `seating_plans` item. *(The `events` audit table, with SeatingPlanProposed / Approved / Rejected, GuestAddedLate etc., is deferred until orchestration adds it; DECISION #21.3.)*

---

## 2. Hard constraints (never violated; a plan breaking any of these is never returned or approved)

| ID | Rule | Precise definition |
|---|---|---|
| H1 | Capacity | For every table t: Σ seat units of guests at t ≤ `t.seatUnits` |
| H2 | Wheelchair access | Every wheelchair guest sits at a table with `accessible = true`, and the number of wheelchair guests at t ≤ `t.wheelchairSlots` |
| H3 | Incompatible guests apart | For every pair (a, b) with b ∈ a.incompatibleWith: table(a) ≠ table(b) |
| H4 | Households together | All seated members of a household sit at one table, **if** the household's total units ≤ the largest table's `seatUnits` **and** it contains no H3 pair. Otherwise the household is split into the fewest tables needed (penalised by S6) and flagged to the family |
| H5 | Everyone seated once | Every CONFIRMED guest has exactly one table; no non-CONFIRMED guest is seated |
| H6 | Pins respected | A guest with `pinnedTableId` sits at that table. A pin that itself breaks H1–H3 or H7 is rejected at input with a reason (never silently ignored) |
| H7 | Away from the draught | No needs-warmth guest sits at a `DRAUGHT` table |

**Why H7 is hard and WARM is soft:** the official problem says grandparents must be "away from the draught" (a requirement) while "everyone wants the same warm tables" (a contested preference). So the draught rule is never broken, and warm seats are shared out by priority (S1), with the trade-off shown openly.

---

## 3. Soft constraints (minimised as a weighted penalty)

| ID | Preference | Penalty |
|---|---|---|
| S1 | Needs-warmth guests at WARM tables, eldest / most vulnerable first | For each needs-warmth guest not at WARM: `W_WARM × priority(g)`, where `priority(g) = warmthPriority ?? (1 + 0.02 × max(0, age − 70) + 0.3 × mobilityLimited + 0.3 × wheelchair)` |
| S2 | Incompatible guests not at neighbouring tables either | `W_NEIGHBOUR` per incompatible pair whose tables are within `NEIGHBOUR_DIST` |
| S3 | Mobility-limited guests at accessible tables | `W_ACCESS` per mobility-limited (non-wheelchair) guest at a non-accessible table |
| S5 | Minimal movement on re-solve | `W_MOVE` per guest whose table differs from `previous`, doubled for needs-warmth or wheelchair guests |
| S6 | Avoid splitting households | `W_SPLIT` per extra table a household spans |

**Weight rationale (for the interview):** S1 dominates the full solve, so warm seats go to whoever needs them most. In a **re-solve** (§6) movement is not traded against warmth at all: the objective is lexicographic, fewest (weighted) moves first, and only then the best soft score (DECISION #21.1). `W_MOVE` (6, doubled for needs-warmth or wheelchair guests) defines the move cost, so an elder counts as two moves and is moved last. All weights live in config, are covered by tests, and are shown in the README.

`softScore = S1 + S2 + S3 + S5 + S6`. Lower is better. The solver never trades a hard rule for a soft one.

---

## 4. Feasibility pre-checks (run before solving; fail fast with numbers)

| ID | Check | Message example |
|---|---|---|
| P1 | Σ units of confirmed guests ≤ Σ table units | "412 seat units needed, 400 available: add 2 tables" |
| P2 | Wheelchair guests ≤ Σ `wheelchairSlots` of accessible tables | "25 wheelchair guests, 20 accessible slots" |
| P3 | Units of needs-warmth guests (+ their households, when kept together) ≤ units of non-DRAUGHT tables | "96 guests must be away from the draught; only 80 non-draught seats" |
| P4 | Wheelchair + needs-warmth guests ≤ wheelchair slots at accessible non-DRAUGHT tables | |
| P5 | Each pin is consistent with H1–H3, H7 | "Pin rejected: Uncle Ramesh pinned to T05 where Uncle Suresh is pinned" |
| P6 | Household conflicts: H3 pair inside one household, or a household larger than any table → flagged, then split per H4 | "Household H-017 contains an incompatible pair; it will be split" |

These checks are necessary but **not sufficient**: passing them doesn't guarantee a plan exists. Bin packing with conflicts is NP-hard. If the solver fails after passing them, it returns `INFEASIBLE` with the block it couldn't place and the rule that blocked it (§5.4). It never returns a plan that breaks a hard rule.

---

## 5. Algorithm (deterministic)

### 5.1 Canonicalise
Sort tables by `tableId` and guests by `guestId`. Make `incompatibleWith` symmetric and derive `needsWarmth` and units. **Output depends only on the content of the input, not its order** (tested by T10).

### 5.2 Build placement blocks
A block = a household, or a piece of one that has to be split (H4/P6). Each block carries: units, wheelchairCount, needsWarmth priorities, the set of incompatible guestIds outside the block, and pin (if any member is pinned, the whole block is pinned to that table).

### 5.3 Greedy construction: hardest first
Order blocks by:
1. pinned first
2. wheelchair count (descending)
3. warmth per seat (descending): Σ S1 priority of the block's needs-warmth members ÷ block seat units (DECISION #32; was "highest needs-warmth priority" in v1.1)
4. units (descending)
5. number of incompatibility links (descending)
6. blockId (ascending; tie-break)

For each block, consider every table where adding it keeps H1, H2, H3, H7 true. Choose the one with the lowest **added** soft penalty; ties go to fewer remaining free units (best-fit packing, which saves big gaps for big families), then tableId.

### 5.4 Repair when a block fits nowhere
Try ejection chains of depth ≤ 2 in deterministic order: move one already-placed block to another feasible table to make room; if that fails, move two. If nothing works, return `INFEASIBLE` naming the block and the binding rule ("Mehta household (5 units, 1 wheelchair, needs warmth): no accessible non-draught table has 6 free units").

### 5.5 Local search: improve the soft score
Neighbourhood, scanned in fixed canonical order:
- **(a) move** one non-pinned block to another table
- **(b) swap** two non-pinned blocks on different tables

Accept a candidate only if all hard rules still hold **and** softScore strictly decreases (first-improvement). Restart the scan after each accepted move. Stop when a full scan finds no improvement or after `MAX_EVALUATIONS`. Penalties are updated incrementally (only the two affected tables), so each evaluation is O(table size).

No randomness and no time limits, so the same input always gives byte-identical output.

### 5.6 Complexity and expected runtime
About 150 household blocks × 42 tables means ~6.3k moves and ~11k swaps per scan, each O(10). We expect well under 1 s in Node 20 on Lambda (1024 MB, arm64). T15 measures it; we don't assume it.

### 5.7 What we claim and don't claim
- ✅ Every returned plan satisfies every hard rule; this is checked by an independent validator (§7).
- ✅ The plan is **locally optimal** for the move/swap neighbourhood, deterministic and explainable.
- ❌ We do **not** claim global optimality. On tiny instances T16 measures the gap against brute force, and the README reports it.
- ❌ No LLM is involved in seating at all: placement, scoring and explanations are deterministic code (DECISION #21.7).

---

## 6. Re-solve after a late RSVP (minimal movement)

**Input:** `previous` (an approved plan) plus changes: added guests or households (`GuestAddedLate`), declines, changed needs, new incompatibilities, new pins.

**Algorithm:**
1. Start from `previous`. Remove declined guests (this frees seats without moving anyone).
2. Approved pins stay fixed. **Objective is lexicographic (DECISION #21.1):** primary = move cost (`W_MOVE` per moved guest, ×2 for needs-warmth or wheelchair guests); secondary = soft score S1 + S2 + S3 + S6.
3. Place new or changed blocks with §5.3 (hardest first). If a block fits nowhere, §5.4 repair tries ejection chains in order of increasing move cost and takes the first that works.
4. Run §5.5 local search **only on the new or changed blocks** and on moves that lower move cost or keep it equal while lowering the soft score. Existing guests are never moved just to improve warmth; the family can run a full "Solve seating" for that.
5. If the previous plan is now invalid because of the change (e.g. a new incompatibility at the same table), repair moves the **smallest** block that fixes it.
6. Output a `diff`: each moved guest with from → to and a **reason** (e.g. "moved to free an accessible slot for Mehta household").
7. The result is a `DRAFT`. The family sees the diff and approves (event logged) or rejects (previous plan stays).

**Reported metric (demo + README):** "Mehfil moved *k* guests; a full re-solve from scratch would have moved *n*." Both numbers come from running the code. The claim is "fewest moves found by the search", not a proven minimum.

---

## 7. Independent validator

`validate(request, assignment) → { hardViolations, softScore, breakdown }`
- **Separate code path:** it shares only the types and config with the solver, not its penalty helpers. If the solver has a bug, the validator should catch it instead of repeating it.
- **Used by:**
  - every test (assertions are made through the validator, not by trusting the solver's own report)
  - the API (refuses to save or approve any plan with violations)
  - the browser on drop: the guest's move is checked instantly; on a hard-rule break the UI shows the rule ID and name in red, then **snaps the guest back** (DECISION #21.2)
  - `POST /seating/validate`: the server re-validates the whole plan on Approve and refuses to store an invalid one
- **Build order (DECISION #21.4):** the validator is written **first** (Phase A3), before the solver, so it is the test oracle from the start. A7 verifies it imports nothing from the solver except types and config.

---

## 8. Explanations (facts first, prose optional)

- **Per-guest reasons** are produced from rule facts only. Templates:
  - "At Table 4 (warm zone, near heater)"
  - "Away from the entrance draught (H7)"
  - "Accessible table with wheelchair space (H2)"
  - "Seated apart from Uncle Suresh (H3); tables are 3 apart (S2 satisfied)"
  - "With household Patil (H4)"
- **Contention summary:** "80 warm seats; 96 guests need warmth. Households sit together, so some warm seats go to grandparents' relatives. *k* guests needing warmth are at warm tables (warm seats go to households bringing the most warmth need per seat, DECISION #32; wheelchair households are placed first). The other *m* are at standard tables, all away from the entrance:" followed by the list with each person's priority and reason. *k* and *m* come from the actual run.
- T17 checks that every reason string matches the assignment (e.g. "warm zone" only if the table's zone is `WARM`).

---

## 9. Test plan

All tests run against the **validator** and check rules, not one exact "pretty" layout. Each case runs on **the fixture listed for it** (OFFICIAL-400, LATE-RSVP, the infeasible variants for T5/T6, seeds 1–50 for T16), not all on OFFICIAL-400 (DECISION #21.5). The solver uses no randomness; only the fixture generator has a fixed seed (#21.6). Runner: Vitest (#21.8).

### 9.1 Fixtures
- **OFFICIAL-400** (generated once by a committed generator script with a fixed seed, plus hand-placed key people; regenerated if anyone asks):
  - **42 tables × 10 units = 420 units:** 8 WARM, 26 STANDARD, 8 DRAUGHT. 10 accessible tables (2 WARM, 6 STANDARD, 2 DRAUGHT) with 2 wheelchair slots each, so 20 slots.
  - **400 confirmed guests** in ~150 households of size 1–8, plus one household of 12 (oversize).
  - **96 needs-warmth guests** (grandparents and age ≥ 70) **for 80 warm units:** real contention.
  - **6 wheelchair users**: 3 of them also need warmth, and only 2 accessible WARM tables exist.
  - **The two uncles:** Ramesh (72, needs warmth) and Suresh (68), different households, incompatible. Both want the warm side.
  - **A household containing an incompatible pair** (forced split).
  - **8 mobility-limited** (non-wheelchair) guests.
  - Units needed = 400 + 6 extra wheelchair units = **406 of 420**, so packing is tight.
- **LATE-RSVP set:** the Mehta household (5): Dadaji 82, wheelchair, needs warmth; Dadi 78, needs warmth; 3 adults. It arrives after the OFFICIAL-400 plan is approved, needing 6 more units (412 of 420).
- **Generator seeds 1–50:** random small venues (3–8 tables) for property tests.

### 9.2 Cases
| ID | Case | Pass condition |
|---|---|---|
| T1 | OFFICIAL-400 solve | status OK; validator: 0 hard violations; all 400 confirmed seated exactly once |
| T2 | Warm-table contention | 0 needs-warmth guests at DRAUGHT. Every overflow guest (needs warmth, not at WARM) has a stated reason that the validator can check: either lower priority than every needs-warmth guest seated warm in a comparable block, or "household of N doesn't fit the remaining warm space" (households travel together, so relatives of grandparents also use warm seats). Warm-allocation ratio reported, not hard-coded |
| T3 | The two uncles | Different tables; S2: not neighbouring, unless the report shows it was unavoidable |
| T4 | Wheelchairs | All 6 at accessible tables; ≤ slots per table; units counted as 2 (H1 still holds) |
| T5 | Wheelchair overflow (25 users, 20 slots) | status INFEASIBLE with reason P2 and both numbers; no assignment returned |
| T6 | Warmth overflow (non-draught units < demand) | INFEASIBLE with P3 and numbers |
| T7 | Household integrity | Every household that fits and has no H3 pair sits at one table |
| T8 | Oversize household (12) and household with incompatible pair | Split into the minimum number of tables; S6 applied; flagged in result |
| T9 | Pins | A valid pin is honoured; a conflicting pin (both uncles pinned to the same table) is rejected at input with P5 |
| T10 | Determinism | Same input 3× gives byte-identical output; shuffled input order gives identical output |
| T11 | Late RSVP, easy (household of 4, free seats exist) | 0 existing guests moved |
| T12 | Late RSVP, official (Mehta family) | Hard rules all hold; Mehtas together at an accessible non-draught table; move cost (S5) ≤ the minimum found by an independent enumeration of every accessible non-draught table and every set of whole households that could be cleared and re-seated (DECISION #34; replaces "moved guests ≤ 4", which the fixture's approved plan makes impossible); every move has a reason; no existing guest moved purely for warmth; metric: moves vs full re-solve reported |
| T13 | Late decline | Nobody else moves; freed seats reflected |
| T14 | Late new incompatibility at the same table | Exactly one block moves (the smaller one), with a reason |
| T15 | Performance | OFFICIAL-400 solve < 2 s; re-solve < 1 s (measured in CI and in Lambda, reported) |
| T16 | Property tests, seeds 1–50 (tiny instances, brute-forced) | Solver OK ⇒ validator clean; brute force finds a feasible plan ⇒ solver doesn't return INFEASIBLE (target: 0 misses, real count reported); optimality gap vs brute force reported |
| T17 | Explanation truthfulness | Every per-guest reason matches assignment facts; the contention summary's numbers match the validator |

These 17 cases join the cascade cases in the eval harness (BUILD_PLAN P1 #19). The README publishes the actual pass count, not a target.

### 9.3 README metrics (from real runs)
Hard violations (must be 0) · warm-seat allocation ratio · overflow count with reason · guests moved on late RSVP vs full re-solve · solve / re-solve time · T16 miss count and optimality gap.

---

## 10. UI contract (Seating tab)
- **Venue map:** tables drawn at (x, y), coloured by zone (warm = marigold glow, draught = blue-grey edge with a door icon), ♿ marker and free wheelchair slots on accessible tables, seat-unit fill bar.
- **"Solve seating"** shows the plan, a **trade-off panel** (contention summary + overflow list) and a rule checklist (H1–H7 ✅ with counts).
- **Drag a guest:** the validator runs instantly in the browser. A hard violation shows red with the rule ID, name and reason (e.g. "H3: Uncle Ramesh and Uncle Suresh can't share a table"), then the guest **snaps back**. The server re-validates on Approve (DECISION #21.2).
- **Stage 1 (DECISION #20):** the app opens straight into Seating at full width; Plan/History tabs are hidden. In Stage 2 a **Focus** button restores full width by hiding chat and the agent feed.
- **"Add late RSVP"** form (household, ages, wheelchair, needs warmth, incompatibleWith) runs the re-solve and shows the **diff** ("3 guests moved", from → to, reasons), with Approve or Reject.
- **Per-guest popover:** the explanation strings from §8.

---

## 11. Decisions still to ask before or while implementing (protocol)
- ~~Test runner~~ → **Vitest** (DECISION #21.8).
- ~~Where solve runs~~ → solve and re-solve in Lambda (source of truth); validator in the browser and on the server (DECISION #21.2).
- **Fixture data:** names and household composition generated synthetically (no real people). Still to confirm at Phase A1 together with the fixture generator's location.
