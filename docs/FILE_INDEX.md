# File Index — Mehfil

> **Note:** Features F1–F4, F7 planned (Decision #5), plus G1, G3, G4 (Decision #6) and R1–R3 (Decision #7). File entries will be added as files are created in Blocks 2–5.

Every file in this project is listed here with its purpose, prerequisites to understand it, and a key takeaway Krupa should be able to speak to in an interview.

Format:
```
## <path>
Created: block N
Purpose: <one sentence>
Reads / imports: <list>
Written because of: <decision IDs>
Key concepts to study:
  - <bullet>
Interview Q/A this file supports:
  - Q: <...>
    A: <...>
```

---

## docs/BUILD_PLAN.md
Created: block 0
Purpose: The authoritative strategy document — idea, impact, features, UI direction, 36-hour hour-by-hour plan.
Reads / imports: none
Written because of: DECISION #0
Key concepts to study:
  - MoSCoW prioritisation (P0 must / P1 should / P2 nice)
  - Risk-based cut-lines
  - Mapping AWS services to resume signals
Interview Q/A:
  - Q: How did you scope a 24h hackathon?
    A: MoSCoW with explicit cut-lines; P0 is the "cannot cut" demo path; everything above P0 is a cost-benefit judgement against remaining hours.

---

## docs/CLAUDE_CODE_PROTOCOL.md
Created: block 0
Purpose: Rules by which Claude Code must build — ask before deciding, log every decision, narrate tradeoffs, write study briefs.
Reads / imports: none
Written because of: Krupa's explicit requirement that she wants to learn the project as if she wrote it
Key concepts to study:
  - Human-in-the-loop AI development
  - Decision logs as engineering practice (ADRs — Architecture Decision Records)
Interview Q/A:
  - Q: How do you work with AI coding assistants?
    A: I keep an explicit decision log and require the AI to surface tradeoffs for each non-trivial choice. I review every option set, and the AI commits only after approval. This keeps me the architect.

---

## docs/DECISION_LOG.md
Created: block 0
Purpose: Append-only log of every architectural, library, or scope decision with rationale and tradeoff.
Reads / imports: none
Written because of: Principle B of CLAUDE_CODE_PROTOCOL.md
Key concepts to study:
  - Architecture Decision Records (ADRs) — the industry pattern for this
  - Why reversibility matters in system design
Interview Q/A:
  - Q: Walk me through one key decision you made in this project.
    A: [pull any entry from DECISION_LOG.md and recite]

---

<!-- Claude Code appends new file entries below this line -->

## infra/ (CDK skeleton: bin/infra.ts, lib/infra-stack.ts, cdk.json, package.json, tsconfig.json, jest.config.js, test/)
Created: block 1
Purpose: The CDK TypeScript app that will define all AWS infrastructure. For now it is an empty stack that synthesises cleanly.
Reads / imports: aws-cdk-lib, constructs
Written because of: DECISION #1 (monorepo, /infra folder)
Notes: Generated with `cdk init app --language typescript --generate-only`, so no git repo and no auto "Initial commit" (Krupa makes all commits). Stack name `InfraStack` is a placeholder until stack layout is decided.
Key concepts to study:
  - CDK hierarchy: App → Stack → Construct; `cdk synth` makes CloudFormation locally, `cdk deploy` creates real resources
  - cdk.json `app` command: how the CLI runs bin/infra.ts
  - Environment-agnostic vs environment-specific stacks (`env: { account, region }`)
Interview Q/A this file supports:
  - Q: Why CDK over raw CloudFormation or Terraform?
    A: Same language as the app (TypeScript), real abstractions (loops, shared types, L2 constructs with safe defaults like least-privilege grants), and it still compiles to CloudFormation, so deploys are transactional with automatic rollback.

---

## docs/archive/BUILD_PLAN_section10_rev1.md
Created: block 1
Purpose: Archived copy of BUILD_PLAN §10 as revised for Decisions #5–#7 (block-by-block feature allocation with the capacity table), superseded by Decision #8's dependency-ordered schedule.
Reads / imports: none
Written because of: DECISION #8 (preserve history when replacing the schedule)
Key concepts to study:
  - Capacity planning: hours of work vs hours of clock time
  - Why "feature count" plans fail under fixed deadlines
Interview Q/A this file supports:
  - Q: Tell me about a time you had to cut scope.
    A: Mid-planning we added 11 features; I added up the hours (32.5h of work vs 15h available), defined a Minimum Viable Demo, moved 7 features to stretch, and set time-boxed checkpoints with pre-agreed cuts. Both the old and new plans are kept in the repo.

---

---

## docs/SEATING_SOLVER_SPEC.md
Created: block 1
Purpose: Authoritative spec for Hero 2, the Winter Seating Solver: official problem traceability, data model, hard rules H1–H7, soft rules S1–S6, feasibility pre-checks, deterministic algorithm, late-RSVP re-solve, independent validator, explanations, tests T1–T17, UI contract.
Reads / imports: none (spec); implemented later in /shared/seating
Written because of: DECISION #16
Key concepts to study:
  - Constraint satisfaction: hard vs soft constraints; why "away from draught" is hard but "warm table" is soft
  - Bin packing with conflicts (NP-hard), so greedy + local search with honest "locally optimal" claims
  - Determinism (canonical ordering, no randomness, evaluation caps instead of time caps)
  - Minimal-disruption re-optimisation (movement penalty in the objective)
  - Independent validators as test oracles
Interview Q/A this file supports:
  - Q: How did you seat 400 guests with conflicting constraints?
    A: Separated hard rules (capacity, wheelchair access, feuding uncles apart, households together, no grandparent in the draught) from weighted soft preferences (warm tables by priority, minimal movement). Placed the hardest households first with best-fit, repaired dead-ends with short ejection chains, then improved with deterministic move/swap local search. An independent validator checks every plan; 17 tests run against the official problem.
  - Q: How do you handle a last-minute RSVP without reshuffling the whole room?
    A: Re-solve from the approved plan with a per-guest movement penalty in the objective (higher for elders and wheelchair users), so guests move only when it pays for itself. The family sees a diff with reasons and approves it.

---

## docs/archive/BUILD_PLAN_section10_rev2.md
Created: block 1
Purpose: Archived §10–§11 from Decision #8 (single demo path schedule and checkpoints), superseded by Decision #16's two-hero schedule.
Reads / imports: none
Written because of: DECISION #16 (preserve history)
Key concepts to study:
  - Re-planning under new information (official problem statement discovered mid-planning)
Interview Q/A this file supports:
  - Q: Did your plan change during the hackathon?
    A: Yes, three times, each logged with the reason. The biggest change was promoting the seating solver to a hero feature once we confirmed it was an official suggested problem, and cutting orchestration features to pay for it.

---

## docs/HANDOVER.md
Created: block 1
Purpose: Single-document onboarding for someone with no context: what Mehfil is, judging criteria, current status, working rules, locked scope, user experience, UI direction, architecture, all decisions, schedule, MVD, video storyline, risks, repo map, next steps, glossary.
Reads / imports: summarises BUILD_PLAN.md, DECISION_LOG.md, SEATING_SOLVER_SPEC.md, CLAUDE_CODE_PROTOCOL.md
Written because of: Krupa's request for a full handover before moving forward (after DECISION #17)
Key concepts to study:
  - Explaining a system to a newcomer: problem → scope → experience → architecture → plan
  - Being explicit about what is real, simulated, or planned
Interview Q/A this file supports:
  - Q: Walk me through your project end to end.
    A: Follow sections 1 → 5 → 6 → 8 of this file: the problem, the two hero flows, what a user sees, and how AWS powers each step, ending with the honest status of what shipped.

---

## docs/session-handoff.md
Created: block 1
Purpose: The resume point between chat sessions (Protocol §8): what was completed, the exact next step, phase targets, open questions, draft commit messages, environment facts.
Reads / imports: refers to DECISION_LOG #18–#21, SEATING_SOLVER_SPEC.md v1.1
Written because of: CLAUDE_CODE_PROTOCOL.md §8 (end-of-session handoff); Krupa's plan to start execution in a new chat
Key concepts to study:
  - Handoffs as engineering practice: making work resumable by someone (or some session) with no memory of it
Interview Q/A this file supports:
  - Q: How did you keep continuity across many AI-assisted sessions?
    A: Every session ended with a handoff file (state, exact next step, open questions) and every session started from it, alongside an append-only decision log.

---

## shared/seating/ package setup (package.json, package-lock.json, tsconfig.json, vitest.config.ts, .gitignore)
Created: block 2 (Phase A1)
Purpose: Makes /shared/seating a self-contained TypeScript package: ES modules, strict type-checking, Vitest, zero runtime dependencies.
Reads / imports: devDependencies only: typescript 7.1.2 (native compiler), vitest 5.1.2, tsx 4.23.16, @types/node 24
Written because of: DECISION #24 (layout), #25 (own package.json), #21.8 (Vitest)
Notes: Scripts: `npm test` (vitest run), `npm run typecheck` (tsc --noEmit), `npm run gen:fixtures` (tsx fixtures/generate.ts). tsc only type-checks (`noEmit`); Vitest, the Lambda bundler and Vite each compile TS themselves. `noUncheckedIndexedAccess` is on, so every `record[key]` lookup must handle `undefined`.
Key concepts to study:
  - Why a library shared by Lambda and the browser should have zero runtime dependencies
  - package-lock.json: exact, reproducible installs
  - tsconfig `strict`, `moduleResolution: Bundler`, `verbatimModuleSyntax` (type-only imports stay explicit)
Interview Q/A this file supports:
  - Q: How did you share one solver between your backend and frontend without a monorepo tool?
    A: It's a plain TypeScript package with no runtime dependencies, imported by relative path from both the Lambda and the Vite app; each bundler compiles it. No workspaces, so nothing Windows- or Amplify-specific to debug.

---

## shared/seating/src/types.ts
Created: block 2 (Phase A1)
Purpose: The seating data model (spec §1.1): VenueTable, Guest, SolveRequest, Assignment, SolveResult, Violation, InfeasibilityReason, Warning, Move, ValidationResult, plus display names for rules H1–H7 and S1–S6.
Reads / imports: config.ts (type only)
Written because of: SEATING_SOLVER_SPEC.md §1.1; DECISION #26 (types + config are the only shared code)
Notes: Two small additions beyond the spec text, both needed to report what the spec asks for: `Warning[]` on SolveResult (the spec requires split households to be "flagged to the family", H4/T8/P6) and concrete shapes for Violation / InfeasibilityReason / Move / GuestRef, which the spec names but doesn't define. There is no S4: the spec numbers soft rules S1, S2, S3, S5, S6.
Key concepts to study:
  - String-literal unions as closed enums
  - The shared contract: a type file both sides compile against, with no logic in it
Interview Q/A this file supports:
  - Q: What's the shape of a solve result and why?
    A: Status, assignment only when OK, hard violations (always empty when OK), soft score with per-rule breakdown, infeasibility reasons with numbers, a contention report (who wanted warm and didn't get it), a diff for re-solves, and per-guest explanations. Everything the UI shows comes from facts in this object.

---

## shared/seating/src/config.ts
Created: block 2 (Phase A1)
Purpose: Solver weights and thresholds (spec §1.3) with defaults and a pure `resolveConfig(overrides)` merge.
Reads / imports: none
Written because of: SEATING_SOLVER_SPEC.md §1.3; DECISION #26
Notes: NEIGHBOUR_DIST is read as Euclidean distance between table centres in grid units, so with a 1-unit grid, 1.5 counts the 8 surrounding tables (incl. diagonals, √2 ≈ 1.41) as neighbours.
Key concepts to study:
  - Weights as config, not constants buried in code
  - Lexicographic vs weighted objectives (W_MOVE defines the re-solve's primary objective, #21.1)
Interview Q/A this file supports:
  - Q: How did you choose the weights?
    A: S1 (warmth × priority) dominates a full solve so warm seats go to whoever needs them most; re-solve is lexicographic (moves first, then soft score) so warmth is never bought with moves. All weights live in one config file and are covered by tests.

---

## shared/seating/ — planned files (Phase A, entries completed as each file is written)
Created: block 2 (Phase A1, planning entry)
Purpose: Map of the remaining Phase A files and the step that creates each.
  - fixtures/prng.ts, fixtures/generate.ts, fixtures/official-400.json, fixtures/late-rsvp.json (#22, #23)
  - src/validator.ts + test/validator.test.ts (A3; independent oracle, own derivations per #26)
  - src/precheck.ts, src/solver.ts (A4) · soft-score breakdown (A5) · src/resolve.ts (A6) · src/explain.ts
  - src/index.ts (public exports)
  - test/solver.test.ts, resolve.test.ts, property.test.ts, explain.test.ts, fixtures.test.ts, independence.test.ts (A7)
Written because of: DECISION #24

---

## shared/seating/fixtures/prng.ts
Created: block 2 (Phase A, fixtures)
Purpose: mulberry32 seeded pseudo-random generator with int / chance / pick / shuffle / weighted helpers, for the fixture generator only.
Reads / imports: none
Written because of: DECISION #21.6 (only fixtures use randomness, with a fixed seed), #23 (no dependency)
Key concepts to study:
  - A PRNG is a pure function of its seed, so seeded generation is reproducible
  - Fisher–Yates shuffle
Interview Q/A this file supports:
  - Q: Your solver is deterministic, so where does randomness appear?
    A: Only in fixture generation, behind a fixed seed, so the test data is varied but reproducible. The solver itself has no randomness and no time limits.

---

## shared/seating/fixtures/generate.ts (+ official-400.json, late-rsvp.json)
Created: block 2 (Phase A, fixtures)
Purpose: Builds OFFICIAL-400 (42-table venue, 400 confirmed synthetic guests + 8 pending + 4 declined) and LATE-RSVP (Mehta household) to the exact §9.1 targets; writes them as committed JSON (one table/guest per line); exports loaders used by tests and, later, Phase B seeding.
Reads / imports: src/types.ts (types only), fixtures/prng.ts, node:fs/path/url. Never imports the solver or validator.
Written because of: SEATING_SOLVER_SPEC.md §9.1; DECISIONS #22 (synthetic names), #23 (committed JSON + match test)
Notes: Seed 20261220. Venue is a 7×6 grid: row 0 = heater wall (WARM), row 5 = entrance (DRAUGHT), accessible tables on the side aisles. Builds to targets (e.g. picks exactly 90 elder slots so 4 key elders + 90 + 2 explicit flags = 96 needs warmth) and throws if any target is missed. Beyond the spec's minimum it adds 8 PENDING / 4 DECLINED guests (exercises H5) and 3 one-sided incompatible pairs between random households (exercises symmetry). Key IDs (uncles, split household, oversize household, Mehta) are in `meta.key`. Regenerate: `npm run gen:fixtures`.
Key concepts to study:
  - Building fixtures to exact targets vs sampling and hoping
  - Committed generated data + a "regenerate and compare" test to prevent drift
Interview Q/A this file supports:
  - Q: How do you know your test data actually represents the official problem?
    A: The generator builds to the spec's exact numbers (400 guests, 96 needing warmth for 80 warm seats, 6 wheelchair users, the two uncles, a 12-person household) and throws if any is missed; a separate test re-derives every count from the committed JSON with its own code.

---

## shared/seating/src/validator.ts
Created: block 2 (Phase A3)
Purpose: The independent test oracle: `validate(request, assignment)` returns all hard-rule violations (H1–H7, each with rule ID, rule name, guest names, table) and the soft-score breakdown (S1, S2, S3, S5, S6).
Reads / imports: src/types.ts, src/config.ts only (DECISION #26; enforced in A7 by test/independence.test.ts)
Written because of: SEATING_SOLVER_SPEC.md §2, §3, §7; DECISIONS #21.2 (browser + server use), #21.4 (built first), #26 (own derivations)
Notes: Interpretations made while implementing (see DECISION_LOG build note after #26): H4 for a household that must split requires span ≤ the exact minimum number of groups (brute-forced over the household, using the largest table's capacity and internal incompatible pairs); S2 uses Euclidean distance between table centres ≤ NEIGHBOUR_DIST; S1 is still counted for a guest who also breaks H7; unknown tables / unknown or duplicate guests are reported under H5; a pin to an unknown table is H6. Output is sorted by id, so it never depends on input order.
Key concepts to study:
  - Test oracles and why they must not share code with the system under test
  - Turning a rule table into precise, boundary-aware checks (>= 70, used > seatUnits)
  - Mutation testing as a check on the tests themselves
Interview Q/A this file supports:
  - Q: How do you know the validator itself is right?
    A: 38 unit tests with a pass and a fail case per rule plus boundary cases, and I mutation-checked it: planting an off-by-one in the age rule, the capacity rule, or dropping incompatibility symmetry each made tests fail.

---

## shared/seating/test/validator.test.ts
Created: block 2 (Phase A3)
Purpose: 38 tests for the validator: pass + fail per hard rule H1–H7, derivation edges (age 69/70, grandparent under 70, explicit flag, wheelchair = 2 units, config overrides), exact soft-rule values (S1, S2, S3, S5, S6, sum), determinism under shuffled input, and an OFFICIAL-400 smoke check (empty plan → exactly 400 H5 violations).
Reads / imports: vitest, src/validator.ts, src/types.ts, fixtures/generate.ts (loader)
Written because of: Phase A3 (unit test per hard rule)
Key concepts to study:
  - Boundary-value testing
  - Small hand-built venues with known distances for exact soft-score assertions
Interview Q/A this file supports:
  - Q: What's a test you wrote that caught a real mistake?
    A: The determinism test initially expected an H1 capacity violation that wasn't there; the validator was right (4 units at a 4-unit table is legal) and the test's arithmetic was wrong, so the fixture in the test was fixed, not the validator.

---

## shared/seating/test/fixtures.test.ts
Created: block 2 (Phase A, fixtures)
Purpose: 13 tests: committed JSON is byte-identical to a fresh regeneration; every §9.1 number re-derived independently from the JSON (venue zones/accessibility, 400 confirmed, ~150 households + one of 12, 96 needs warmth vs 80 warm units, 6 wheelchair / 3 warm, 8 mobility-limited, 406 units, the uncles, the split household, P2/P3 sanity, referential integrity); LATE-RSVP Mehta facts.
Reads / imports: vitest, node:fs, fixtures/generate.ts, src/types.ts
Written because of: DECISION #23
Key concepts to study:
  - Golden-file tests (compare generated output to a committed file), with CRLF normalised for Windows/git
Interview Q/A this file supports:
  - Q: What stops someone hand-editing the fixture to make a test pass?
    A: A test regenerates the fixture from the seed and requires the committed JSON to match byte for byte.

---

## shared/seating/src/model.ts
Created: block 2 (Phase A4)
Purpose: The solver side's canonical model: confirmed guests sorted by id with its own §1.2 derivations (needsWarmth, units, S1 priority, mobility), symmetric incompatibilities, households (with `together` = fits one table and no internal pair), largest table size, neighbour matrix.
Reads / imports: config.ts, types.ts
Written because of: SEATING_SOLVER_SPEC.md §1.2, §5.1; DECISION #26 (solver-side derivations, never imported by the validator)
Notes: One file more than #24's layout. It's internal to the solver side (precheck, solver, resolve); A7 will check the validator never imports it.
Key concepts to study:
  - Canonicalisation: sorting inputs by ID makes output independent of input order (T10)
Interview Q/A this file supports:
  - Q: How do you guarantee the same output for the same guest list in a different order?
    A: The first thing the solver does is canonicalise: tables by ID, guests by ID, incompatibilities made symmetric. Every loop runs over that order and every tie breaks on IDs.

---

## shared/seating/src/precheck.ts
Created: block 2 (Phase A4)
Purpose: Fail-fast feasibility checks P1–P6 (spec §4) with numbers in every message; P1–P5 make the solve INFEASIBLE immediately, P6 yields "household will be split" warnings.
Reads / imports: model.ts, types.ts
Written because of: SEATING_SOLVER_SPEC.md §4
Notes: P5 covers pins to unknown tables, pins that break H7/H2, an incompatible pair pinned together, conflicting pins inside a household that must sit together, and pinned units/wheelchairs exceeding a table.
Key concepts to study:
  - Necessary vs sufficient conditions in constraint problems
Interview Q/A this file supports:
  - Q: What happens when the problem has no solution?
    A: Cheap counting checks run first and fail with numbers ("25 wheelchair guests, 20 accessible slots"). If those pass but search still can't place a household, the result names the household and the rule that blocked it. A plan that breaks a hard rule is never returned.

---

## shared/seating/src/solver.ts
Created: block 2 (Phase A4/A5)
Purpose: Deterministic full solve: placement blocks (households, or minimal pieces of households that must split) → hardest-first greedy with best-fit → ejection-chain repair (depth ≤ 2) → first-improvement move/swap local search; plus the A5 result pieces (own soft-score breakdown, contention report, overflow reasons).
Reads / imports: model.ts, precheck.ts, types.ts. No validator, no randomness, no clock.
Written because of: SEATING_SOLVER_SPEC.md §5, §8; DECISIONS #21.6, #29, #32 (warmth-per-seat order), #33 (500k cap)
Notes: `SeatingState` keeps incremental bookkeeping (units, wheelchairs, guest→table, household→tables) so each candidate costs O(block size). Tie-breaks are documented at the top of the file. Overflow reason codes: PINNED, TRADE_OFF, NO_ROOM, OUTRANKED (defined in types.ts; T2 re-derives each through the validator). `repair`, `localSearch`, `greedyOrder`, `buildBlocks` are exported for the A6 re-solve. `stats.stoppedBy` reports CONVERGED or EVALUATION_CAP.
Measured on OFFICIAL-400: converges after 16,329 evaluations, ~19–28 ms; soft score 518.4; 53/96 needs-warmth guests at warm tables (80/80 warm units used).
Key concepts to study:
  - Greedy construction + local search for NP-hard packing
  - Incremental (delta) evaluation; why each pairwise penalty is counted once, from the moving block
  - Local optimality vs global optimality (T16 measures the gap)
Interview Q/A this file supports:
  - Q: Walk me through your solver.
    A: Pre-checks with numbers, then households become placement blocks. Hardest blocks go first: pinned, wheelchair users, then the most warmth need per seat. Each takes the feasible table with the lowest added penalty, best-fit on ties. If a block fits nowhere, short ejection chains make room. Then move/swap local search runs until no single change helps, about 20 ms for 400 guests. An independent validator checks every plan.
  - Q: Why warmth per seat?
    A: Households sit together, so ranking by the single oldest member let big families fill warm tables with relatives. Ranking by warmth need per seat put 53 of 96 vulnerable guests in warm seats instead of 35, and everyone else is still away from the draught.

---

## shared/seating/src/index.ts
Created: block 2 (Phase A4)
Purpose: Public entry point: `solve()` (times the deterministic core from outside it), `validate`, config and types. A request with `previous` throws "not implemented yet: Phase A6" rather than silently ignoring it.
Reads / imports: solver.ts, validator.ts, config.ts, types.ts
Written because of: Krupa's A4 instruction (no clock in solver.ts); DECISION #24
Key concepts to study:
  - Keeping measurement outside pure code so determinism tests stay byte-exact
Interview Q/A this file supports:
  - Q: Your result has a timing field, so how is it byte-identical?
    A: The core never reads a clock; the wrapper fills `stats.ms` afterwards. Determinism tests compare the core's output.

---

## shared/seating/test/solver.test.ts
Created: block 2 (Phase A4/A5)
Purpose: T1, T2, T3, T4, T5, T6, T7, T8, T9, T10, T15 on their assigned fixtures, plus the A5 checks (solver breakdown = validator breakdown; contention numbers match the plan). T2 re-derives every overflow guest's reason code by trying every move to a warm table and every swap with a warm-table household group through the validator, and also asserts no single move/swap would lower the soft score.
Reads / imports: vitest, src/index.ts, src/solver.ts, src/validator.ts, src/types.ts, fixtures/generate.ts
Written because of: SEATING_SOLVER_SPEC.md §9.2; DECISION #21.5
Key concepts to study:
  - Verifying explanations against facts, not against the code that produced them
Interview Q/A this file supports:
  - Q: How do you know your "why not a warm seat" explanations are true?
    A: The test independently tries every move and swap that would put that guest at a warm table and asks the validator what happens. The explanation's category must match, and no such change may improve the plan.

---

## shared/seating/test/property.test.ts
Created: block 2 (Phase A4)
Purpose: T16: 50 tiny seeded venues; exhaustive brute force over household → table assignments (own pruning and scoring, cross-checked with the validator); asserts 0 misses, solver-OK ⇒ validator clean, brute-infeasible ⇒ solver INFEASIBLE; reports the optimality gap.
Reads / imports: vitest, src/index.ts, src/validator.ts, fixtures/generate.ts (buildTinyFixture)
Written because of: SEATING_SOLVER_SPEC.md §9.2 T16, §5.7
Measured: 45 feasible / 5 infeasible seeds; 0 misses; optimal on 44/45; gap mean 0.07, max 3.00.
Key concepts to study:
  - Property-based testing; brute force as ground truth on small instances
Interview Q/A this file supports:
  - Q: You claim local optimality, so how far from optimal is it?
    A: On 50 tiny brute-forced venues it found the true optimum 44 times out of 45 feasible ones; the one miss was off by 3 penalty points (one neighbouring-table penalty). It never missed a feasible plan.

---

## shared/seating/fixtures/generate.ts — update (Phase A4)
Added in-code variants (not committed, per #23): `withWheelchairOverflow` (T5), `withWarmthOverflow` (T6), `buildTinyFixture(seed)` (T16). The committed JSON is unchanged (fixtures.test.ts still passes byte-for-byte).

---

## shared/seating/src/resolve.ts
Created: block 2 (Phase A6, branch feat/seating-resolve)
Purpose: Late-RSVP re-solve with minimal movement (spec §6). Keeps every block that can stay; repairs what the change broke by evicting the smallest block (lower move cost → fewer units → higher blockId); places new/changed blocks hardest-first with a lexicographic table choice (move cost → soft penalty → best fit → tableId); ejection chains ordered by move cost; local search only on new/changed/displaced blocks, accepting only lower move cost or equal move cost with lower soft score. Outputs a diff with reasons, S5, and the `movement` metric (moved vs a full solve from scratch).
Reads / imports: model.ts, precheck.ts, solver.ts (blocks, SeatingState, greedyOrder, localSearch, overflowOf, solveFull), types.ts
Written because of: SEATING_SOLVER_SPEC.md §6; DECISION #21.1 (lexicographic objective)
Notes: Overflow guests whose block the re-solve kept in place get reason code KEPT_IN_PLACE ("a late-RSVP re-solve moves nobody just for warmth; run Solve seating to rebalance"). Measured: Mehta re-solve moves 6 guests (two non-warmth wheelchair households from T08 to the empty accessible T42), equal to the cheapest option an independent enumeration finds; a full solve would have moved 232; ~30–45 ms including the comparison solve.
Key concepts to study:
  - Lexicographic objectives vs weighted sums
  - Minimal-disruption re-planning; "smallest block moves" repair rule
Interview Q/A this file supports:
  - Q: A family RSVPs the night before. What happens?
    A: The approved plan is the starting point. Declines free seats without moving anyone. The new household goes where it fits; if nowhere, the cheapest ejection is chosen, measured in weighted moves so elders and wheelchair users move last. Nobody is moved for warmth. The family sees a diff with a reason per move: for the Mehtas, 6 guests moved instead of the 232 a fresh solve would move.

---

## shared/seating/test/resolve.test.ts
Created: block 2 (Phase A6, branch feat/seating-resolve)
Purpose: Re-solve tests: no-change sanity, determinism, T11 (easy late household: 0 moves), T12 (Mehtas: together at an accessible non-draught table; every move has a non-warmth reason; move cost ≤ the cheapest option from an independent enumeration per DECISION #34; logs the "≤ 4 impossible" lower bound), T13 (decline: 0 moves, seats freed), T14 (new incompatibility: exactly one block moves, the one the documented rule picks, with an H3 reason), T15 (re-solve < 1 s).
Reads / imports: vitest, src/index.ts, src/resolve.ts, src/validator.ts, fixtures/generate.ts
Written because of: SEATING_SOLVER_SPEC.md §9.2 T11–T15; DECISION #34
Key concepts to study:
  - Replacing a guessed numeric bound with an independent minimality check
Interview Q/A this file supports:
  - Q: How do you know the re-solve moved as few guests as possible?
    A: The test independently tries clearing every accessible warm-side table of every combination of households, re-seats them wherever they legally fit, and asks the validator. The cheapest option it finds costs exactly what the re-solve chose (6 guests). Even ignoring re-seating, no option moves fewer than 5, so the spec's original "≤ 4" guess was impossible.

---

## shared/seating/src/explain.ts
Created: block 2 (branch feat/seating-explain)
Purpose: Per-guest explanation lines and the contention summary (spec §8), template text from facts only (#21.7): zone, H7, H2, S3, pin, incompatible partners with distance and S2 status, household together/split, overflow reason, re-solve move.
Reads / imports: model.ts, types.ts
Written because of: SEATING_SOLVER_SPEC.md §8; T17
Key concepts to study:
  - Explanations as checkable claims rather than free text
Interview Q/A this file supports:
  - Q: Where do your explanations come from, an LLM?
    A: No. Deterministic templates filled from facts of the plan, and a test parses every line as a claim and re-checks it.

---

## shared/seating/test/explain.test.ts
Created: block 2 (branch feat/seating-explain)
Purpose: T17: parses every explanation line (full solve, Mehta re-solve, and a 2-table venue that forces a neighbouring incompatible pair) and re-checks it against the plan; unknown line formats fail; checks completeness and the summary's numbers.
Reads / imports: vitest, src/index.ts, src/validator.ts, fixtures/generate.ts
Written because of: SEATING_SOLVER_SPEC.md §9.2 T17
Notes: Mutation-checked: describing standard tables as warm, an S2 threshold error, and an off-by-one in the summary each fail it. The S2 case initially survived (no neighbouring pair exists in OFFICIAL-400), which is why the 2-table case was added.

---

## shared/seating/test/independence.test.ts
Created: block 2 (branch feat/seating-explain)
Purpose: A7: validator.ts imports only types and config; no solver-side file imports the validator; every src file is classified; no Math.random / Date.now / new Date / performance.now / crypto randomness in solver-side files or the validator.
Reads / imports: vitest, node:fs/path/url
Written because of: DECISIONS #21.4, #26, #21.6; Krupa's A4 determinism instruction
Key concepts to study:
  - Architecture rules as tests (fitness functions)

---

## docs/study-briefs/block-2.md
Created: block 2
Purpose: Protocol Principle E study brief for Phase A: what was built, files, decisions, concepts, three interview Q&As.
Written because of: CLAUDE_CODE_PROTOCOL.md §1 Principle E

---

## backend/ package setup (package.json, package-lock.json, tsconfig.json, vitest.config.ts, .gitignore)
Created: block 3 (Phase B, branch feat/seating-api)
Purpose: The Phase B package (#35). Scripts are the local workflow: db:up → db:init → seed → invoke / test. Runtime deps: @aws-sdk/client-dynamodb, @aws-sdk/lib-dynamodb only.
Reads: shared/seating/src (relative import via src/lib/seating.ts)
Written because of: DECISIONS #35, #37, #39
Key concepts to study:
  - vitest.config.ts sets a per-run TABLE_PREFIX in the main process so globalSetup and workers use the same fresh tables
Interview questions this file could answer:
  - Q: Why not npm workspaces?
    A: DECISION #1: relative imports, bundled by esbuild at deploy; no workspace tooling quirks on Windows/Amplify.

---

## backend/src/lib/tables.ts, db.ts, seating.ts
Created: block 3
Purpose: Table names (env-driven, so CDK and tests can inject them) and key schemas; local-only createTables; the DocumentClient (DYNAMODB_ENDPOINT locally, unset in Lambda) and a paginating queryAll; the single re-export of the solver package.
Reads: @aws-sdk/*, shared/seating/src/index.ts
Written because of: DECISIONS #10, #37; spec §1.4
Key concepts to study:
  - Zero-padded sort keys make string order equal version order
  - removeUndefinedValues for optional fields

---

## backend/src/lib/http.ts, handler.ts, membership.ts
Created: block 3
Purpose: HTTP API v2 parsing (caller `sub` from the JWT authorizer claims, JSON body, id checks, HttpError → JSON); the seatingHandler wrapper every endpoint uses: 401 → 400 → 403 before any wedding data is read; the memberships lookup (same 403 for "not yours" and "doesn't exist").
Reads: aws-lambda types, lib/db.ts, lib/tables.ts
Written because of: DECISIONS #11, #36
Key concepts to study:
  - Enforcing isolation in one wrapper instead of trusting each handler to remember
  - Why a missing wedding returns 403, not 404 (no existence leak)
Interview questions this file could answer:
  - Q: How do you stop one family reading another's seating plan?
    A: The weddingId from the client is never trusted: every handler first looks up (JWT sub, weddingId) in memberships and returns 403 if absent. A test calls all three endpoints as a user from another wedding and asserts 403 and that nothing was written.

---

## backend/src/lib/guests.ts, plans.ts, seed.ts
Created: block 3
Purpose: guests.ts checks guest input field by field and applies guestChanges; plans.ts loads wedding data, reads plan versions, readSnapshot (ordered reads), putPlan (conditional) and putApprovedPlan (TransactWriteItems: plan + guest changes); seed.ts resets a wedding and batch-writes tables, guests and memberships with UnprocessedItems retry.
Reads: lib/db.ts, lib/tables.ts, lib/http.ts, solver types
Written because of: DECISIONS #38, #40; the race-test build note
Key concepts to study:
  - Optimistic concurrency with dense versions + attribute_not_exists
  - Time-of-check vs time-of-use: why the read ORDER in readSnapshot matters
  - TransactWriteItems for cross-table all-or-nothing writes
Interview questions this file could answer:
  - Q: Two people press Approve at the same time. What happens?
    A: Both compute version latest + 1 from a snapshot read newest-version-first; DynamoDB's conditional put lets exactly one succeed and the other gets 409. A test fires both at once and asserts one 201 and one 409. An earlier version read the version number later than the staleness check and let both succeed; the test caught it.

---

## backend/src/handlers/solve.ts, validate.ts, rsvpLate.ts
Created: block 3
Purpose: POST /seating/solve (full solve → DRAFT); POST /seating/validate (check only, or approve: staleness check, re-validate against current data + pending guestChanges, new APPROVED version + guest writes in one transaction); POST /seating/rsvp-late (re-solve on the approved plan → DRAFT carrying guestChanges; guests untouched until approval).
Reads: lib/*, shared/seating solve + validate
Written because of: DECISIONS #18, #21.2, #38, #40; spec §6, §7
Key concepts to study:
  - The independent validator gates every write (#21.2)
  - A draft is only approvable on top of the approved plan it was based on (STALE_PLAN)
Interview questions this file could answer:
  - Q: Why doesn't rsvp-late write the new guests immediately?
    A: If the family rejects the draft, stored guests would no longer match the approved plan, which the validator would reject. The draft carries the changes; approval writes them and the plan atomically.

---

## backend/src/scripts/createTables.ts, seed.ts; backend/src/harness.ts
Created: block 3
Purpose: Local-only table creation; seeding OFFICIAL-400 into W-DEMO (owner local-demo-user) plus local-outsider in an empty W-OUTSIDER for the 403 test; the harness, which builds the exact HTTP API v2 event API Gateway sends (sub in requestContext.authorizer.jwt.claims) and invokes a handler, with helpers --assignment-from and --late-rsvp.
Reads: shared/seating/fixtures/generate.ts, lib/*, handlers/*
Written because of: DECISIONS #36, #21.10; no SAM CLI on the machine
Key concepts to study:
  - Locally the JWT signature is not verified (README "known limits")

---

## backend/test/ (globalSetup.ts, helpers.ts, membership / solve / validate / rsvpLate .test.ts)
Created: block 3
Purpose: 29 integration tests against DynamoDB Local; the run FAILS (never skips) if DynamoDB Local is unreachable. Covers 401/400/403 on every route with nothing written, solve + determinism + infeasible + not seeded, check-only vs approve, refusal of an invalid plan (422), staleness (409), the concurrent-approve race, the late-RSVP draft → reject → approve flow, decline, bad input.
Reads: src/harness.ts, src/lib/*, shared/seating/fixtures/generate.ts
Written because of: DECISION #39; Phase B checkpoint
Key concepts to study:
  - Tests asserting on stored data, not just on the HTTP response

---

## docs/study-briefs/block-3.md
Created: block 3
Purpose: Protocol Principle E study brief for Phase B: what was built, files, decisions #35–#40, the TOCTOU race bug and fix, concepts to review, three interview Q&As.
Written because of: CLAUDE_CODE_PROTOCOL.md §1 Principle E

---

## landing/index.html, landing/site.css, landing/site.js
Created: Phase D (landing page, pulled forward)
Purpose: One-page demo site for judges. Static, no build step. site.css carries the Hallmark stamp, then imports tokens.css and base.css; site.js runs Lenis (smooth scroll) and Atropos (the hero's 3D tilt), both off under "reduce motion".
Reads: vendor/*.js, images/*.jpg; numbers come from running shared/seating on fixtures/official-400.json and late-rsvp.json
Written because of: DECISION #41
Key concepts to study:
  - Progressive enhancement: the page is complete with scripts off; motion is a layer on top
  - Atropos depth layers (data-atropos-offset) and why its stock CSS was replaced by token-based rules

---

## landing/tokens.css, landing/base.css
Created: Phase D
Purpose: Generated by Hallmark's scaffold for the Spore theme: colour, type and spacing tokens, and base rules (focus rings, overflow clip, reduced-motion fallback, photo slots).
Written because of: DECISION #41

---

## landing/vendor/ (lenis.min.js, lenis.css, atropos.min.js, LICENSE-*)
Created: Phase D
Purpose: Vendored copies of Lenis 1.3.32 and Atropos 2.0.2 (both MIT) as browser globals, so the page has no CDN or bundler dependency.
Written because of: DECISION #41

---

## landing/images/ (two Wikimedia Commons photographs)
Created: Phase D
Purpose: Stand-in photographs (CC BY-SA 4.0, credited in the footer) until Krupa supplies her own winter wedding photos. Swap by replacing the file or calling hallmarkSlots({ hero: 'your.jpg' }).
Written because of: DECISION #41

---

## landing/seating.html, landing/late.html, landing/demo.html
Created: Phase D (landing page)
Purpose: The three inner pages of the four-page site (#42): How it seats (pinned plan, four rules, the warm-seat squeeze), Late RSVPs (6 moved vs 232), Try the demo (demo address and login blanks, the demo wedding's contents, how plans are checked). Every number is the solver's output on the fixtures.
Written because of: DECISION #42

---

## .unslop-anything/ (visits/, wiring.json), .claude/launch.json
Created: Phase D
Purpose: Design review records (before 19/24, after 22/24) and the link record used to prove no link was lost; launch.json serves landing/ on 127.0.0.1:5180 for previews.

---

## landing/app.js, landing/vendor/mehfil-solver.js
Created: Phase D (landing page, DECISION #43)
Purpose: "Try Mehfil" runs the real solver in the visitor's browser. mehfil-solver.js is shared/seating/src bundled once with `npx esbuild` (IIFE global MehfilSolver: solve, validate, rule names, and the OFFICIAL-400 and LATE-RSVP fixtures); rebuild it after any solver change. app.js drives seat → draft → approve (re-checked by validate) → late family / change one guest / rebalance → approve or reject, with table detail, explanations, guest search and the warm-seat overflow list.
Written because of: DECISION #43

## landing/seats.js, landing/hall3d.js
Created: Phase D (landing page, DECISION #44)
Purpose: seats.js turns a solver assignment into chairs around round tables (10 seat units a table; a wheelchair is one wide chair; chairs coloured grandparent, wheelchair, feud, guest or moved), shared by the Home hall and Try Mehfil. hall3d.js builds the Home page's 3D hall from MehfilSolver (plan 1, then the Mehtas' minimal-movement re-solve) and flies a scroll-driven camera over it in five stops; with reduced motion it stands still, and without JS the static plan shows instead.
Written because of: DECISION #44

---

## backend/src/handlers/state.ts, backend/test/state.test.ts
Created: Block 4 (Phase C)
Purpose: POST /seating/state { weddingId } — one read for the Seating screen: weddingName, role, tables, every guest (all RSVPs), the current APPROVED plan, the newest DRAFT newer than it, and a light version list (no assignments) for History. Same membership wrapper; ordered snapshot read. 5 tests (401/403, seeded state, solve → draft → approve, pending guestChanges, superseded draft hidden).
Written because of: DECISION #45

## backend/src/handlers/createWedding.ts, backend/src/lib/venue.ts, backend/test/createWedding.test.ts
Created: Block 4 (Phase C)
Purpose: POST /seating/wedding { name? } — "Start a new wedding": one transaction writes the caller's OWNER membership (with weddingName), the standard 42-table hall (venue.ts, from OFFICIAL-400's tables via a JSON import) and an empty APPROVED v000001 (source CREATE), so rsvp-late adds the first households unchanged. The only route without a membership check (the wedding doesn't exist yet); it can only create a fresh random W-<16 hex> id. 5 tests incl. two households in one submission (browser-made ids, a cross-household feud) → approve → stored and valid, and a next household moving nobody.
Written because of: DECISION #50

## backend/src/devServer.ts (+ "dev" script; harness routes state, wedding)
Created: Block 4 (Phase C)
Purpose: node:http on 127.0.0.1:3001; POST /seating/* → apiEvent() → the real handlers → DynamoDB Local, always as sub local-demo-user. Refuses to start unless DYNAMODB_ENDPOINT is this machine. 404 unknown route, 405 non-POST, 413 over 1 MB.
Written because of: DECISION #46, #47

## Edits to Phase B files (no new file)
Purpose: membership.ts returns { role, weddingName }; handler.ts gains apiHandler (shared error boundary) under seatingHandler; plans.ts adds source CREATE and listVersions(); seed.ts / scripts/seed.ts store weddingName ("The Patil wedding" for W-DEMO).
Written because of: DECISION #45, #50

## app/ (package.json, tsconfig.json, vite.config.ts, index.html, .gitignore)
Created: Block 4 (Phase C)
Purpose: The Phase C web app: Vite 8 + React 19 + TS 7, Tailwind v4 (@tailwindcss/vite), React Router 8, @dnd-kit/core (drag, next step), clsx + tailwind-merge + cva (shadcn pattern). Vite proxies /seating → devServer :3001; server.fs.allow reaches ../shared/seating/src. `npm run dev` (:5173), `npm test`, `npm run typecheck`.
Written because of: DECISION #48, #49

## app/src/styles.css, app/src/lib/{seating,api,seats,cn}.ts
Created: Block 4 (Phase C)
Purpose: styles.css ports landing/tokens.css into Tailwind @theme (same names: bg-paper, text-ink, font-display…) plus the chair geometry from landing/site.css. seating.ts is the only browser door into shared/seating: validator.ts, config.ts, types.ts (never index.ts, which defines solve). api.ts: post() with ApiError, typed WeddingState, VITE_API_BASE for Phase D. seats.ts: TS port of landing/seats.js chair layout.
Written because of: DECISION #48

## app/src/{main,App}.tsx, app/src/pages/SeatingPage.tsx, app/src/components/{Hall,Button}.tsx
Created: Block 4 (Phase C)
Purpose: / → /w/W-DEMO; /w/:weddingId loads /seating/state and shows the wedding name, RSVP counts, plan status card, and the hall (42 tables at their x/y, heaters top, entrance bottom, chairs coloured by guest type, step-free rings) with a legend; 403 → "This wedding isn't yours to open." Button = shadcn-style cva, gold fill / hairline pill like landing's .btn.
Written because of: DECISION #48, #49, #50

## app/test/bundle.test.ts
Created: Block 4 (Phase C)
Purpose: Builds the production bundle and fails if solver-only text (resolve.ts, precheck.ts, explain.ts, solver.ts) or node:fs appears. Proven by planting `import { solve }` in main.tsx: the test failed, then passed after reverting.
Written because of: DECISION #48, #21.2

## .claude/launch.json (edited)
Purpose: added "app" (npm --prefix app run dev, :5173) beside "landing".
