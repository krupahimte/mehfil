# Session Handoff — Mehfil

**Updated:** 2026-12-19 15:55 IST (end of session 2) · **Time to submission:** ~26h (deadline 2026-12-20 18:00 IST; submit by 17:00)
**Next session starts with:** the SESSION START block (Protocol §7), then **Phase B** on branch `feat/seating-api`.
**Schedule:** Phase A finished ~15:00, 3h ahead of its 18:00 target. Phase B target is 20:00 Dec 19.

---

## Read first in the new chat (in this order)
1. `docs/session-handoff.md` (this file)
2. `docs/CLAUDE_CODE_PROTOCOL.md`
3. `docs/DECISION_LOG.md`: #18–#21 (scope), #22–#26 and #29–#34 (session 2). #27/#28 don't exist (see "NUMBERING GAP NOTE" at the bottom)
4. `docs/SEATING_SOLVER_SPEC.md` **v1.2** (§1.4 storage, §7 validator use, §10 UI contract matter most for B and C)
5. `docs/HANDOVER.md`: the "CURRENT DIRECTION" box at the top
6. `docs/FILE_INDEX.md`
7. Optional: `docs/study-briefs/block-2.md` (Phase A summary in one page)

## Completed
- **Session 1:** planning, decisions #0–#21, spec v1.1, HANDOVER, CDK skeleton in `infra/`.
- **Session 2, Phase A (solver core), all in `/shared/seating`, pure TypeScript, no AWS:**
  - Package (`package.json`, strict tsconfig, Vitest 5.1.2, TypeScript 7.1.2, tsx); zero runtime dependencies
  - Seeded fixtures: `fixtures/official-400.json`, `fixtures/late-rsvp.json` (committed; regenerate-and-compare test), plus in-code variants for T5/T6/T16
  - `src/validator.ts`: independent oracle (H1–H7, S1–S6), imports only types + config
  - `src/model.ts`, `src/precheck.ts` (P1–P6), `src/solver.ts` (blocks → greedy by warmth per seat → repair → local search), `src/resolve.ts` (lexicographic late-RSVP re-solve), `src/explain.ts` (fact-based explanations + contention summary), `src/index.ts` (public API: `solve`, `validate`, types, config)
  - **87/87 tests pass, type-check clean**

## Phase A results (real output)
| Case | Result |
|---|---|
| T1 | OFFICIAL-400 OK, 0 hard violations; soft score 518.4; converged at 16,329 evaluations; ~20 ms |
| T2 | 53/96 needs-warmth guests at warm tables (80/80 warm units used); 0 in the draught; 43 overflow, each with a validator-checked reason (19 NO_ROOM, 24 OUTRANKED) |
| T3–T9 | Uncles 2.83 apart; wheelchairs OK; P2/P3 infeasibility with numbers; 142 households together; oversize and conflict households split in 2; pins honoured / P5 rejection |
| T10 | Byte-identical on repeat and shuffled input |
| T11–T14 | Easy late household: 0 moves · Mehtas: 6 moves = cheapest option by independent enumeration (fresh solve would move 232; "≤ 4" proven impossible, #34) · decline: 0 moves · new incompatibility: one block moves (the smaller) |
| T15 | Solve ~20 ms; re-solve ~30–45 ms |
| T16 | 50 seeds: 0 misses; optimal on 44/45 feasible; gap mean 0.07, max 3.00 |
| T17 | ~950 explanation lines per plan re-checked as claims; summary numbers match; mutation-checked |
| A7 | validator imports only types + config; no clock or randomness on the solver side |

## Public API Phase B will call (`shared/seating/src/index.ts`)
```ts
solve(request: SolveRequest): SolveResult      // full solve; with request.previous → minimal-movement re-solve
validate(request: SolveRequest, assignment: Assignment): ValidationResult  // { hardViolations, softScore, breakdown }
// types: VenueTable, Guest, SolveRequest, Assignment, SolveResult (status, assignment, breakdown, warnings,
//        contention{warmUnits, warmthDemand, overflow[], summary}, diff[], movement{moved, movedByFullSolve},
//        explanations, stats{evaluations, ms, stoppedBy}), Violation, HARD_RULE_NAMES
// fixtures: loadOfficial400(), loadLateRsvp() from shared/seating/fixtures/generate.ts (reuse for the seed script)
```
Import by relative path (DECISION #1, no workspaces). The package is ESM (`"type": "module"`).

## Git state (Krupa runs every git command, including status and branches)
- `main`: Phase A complete (A1–A5 commits, A6 merged from `feat/seating-resolve`, explanations + A7 merged from `feat/seating-explain`).
  - ⚠ In session 2 the first `feat/seating-explain` commit didn't happen (files were staged, not committed, and carried to main). Recovery commands were given. **At the start of the new chat, ask Krupa to paste `git log --oneline -8` and confirm the explain commit and its merge are on main** before writing Phase B code.
- Current branch: **`feat/seating-api`** (created from main for Phase B).
- Workflow: before each unit of work give the branch commands and wait; after it give `git add` / `git status` / `git commit -m … -m "WHY: …" -m "TRADEOFF: …"` / merge commands. No Claude co-author lines. `node_modules/` is ignored by `shared/seating/.gitignore`.

## Phase B — what to build (DECISION #18, #21)
- Three handlers: `POST /seating/solve`, `POST /seating/validate`, `POST /seating/rsvp-late`
- DynamoDB Local in Docker; tables per spec §1.4: `venue_tables` (PK weddingId, SK tableId), `guests` (PK weddingId, SK guestId), `seating_plans` (PK weddingId, SK zero-padded planVersion; `assignment`, `softScore`, `breakdown`, `status` DRAFT|APPROVED, `createdBy`, `basedOnVersion`, `diff`; approval sets `approvedBy`, `approvedAt`), `memberships` (PK userSub, SK weddingId, `role`)
- **Membership check on every handler** before any read or write (#11); a second account exists only for the backend 403 smoke test (#21.10)
- The API **refuses to store or approve a plan the validator rejects** (#21.2); re-validate on Approve
- Node harness to invoke handlers locally (no SAM CLI available)
- Seed script reusing the fixture loaders (OFFICIAL-400 into one demo wedding)
- Phase B checkpoint: real output for each endpoint, the 403 test, and the refusal of an invalid plan

### Decisions to ask at the start of B (DECISION NEEDED format; none decided yet)
1. Lambda code location (e.g. `/backend` vs `infra/lambda`) and bundling (CDK `NodejsFunction`/esbuild vs other); must import `/shared/seating/src` by relative path
2. How the local harness supplies the caller identity (fake API Gateway event with JWT claims `sub`) and how that maps to production (Cognito JWT authorizer)
3. DynamoDB access library (AWS SDK v3 `DynamoDBDocumentClient` vs alternatives) and local endpoint config
4. Plan versioning and approval flow (zero-padded version, conditional writes to avoid overwriting)
5. Handler test runner and location (Vitest, per #21.8, against DynamoDB Local)
6. Whether `/seating/rsvp-late` writes new guests and creates a DRAFT plan in one request

## Open questions for Krupa
1. **AWS status:** profile name, us-east-1, plan and credits. Phase B runs locally but the deploy (after the B checkpoint, or Phase D) needs it. No AWS CLI or SAM CLI on the machine yet.
2. **Demo choice:** Uncle Ramesh (72) is one of the 43 needs-warmth guests at a standard table (reason: outranked). Pin him warm for the video, or show the honest trade-off?

## Environment facts
- Windows 11, Node 24.19, npm 11, Docker 29, Java 21.
- `/shared/seating`: `npm test`, `npm run typecheck`, `npm run gen:fixtures`.
- `infra/`: CDK TypeScript skeleton (empty stack, `cdk synth` passes, Jest from cdk init).
- Memory notes: Krupa runs all git; no Claude attribution; build protocol (ask before deciding, log first, pre-flight + FILE_INDEX per file, SESSION START).

---

## Prompt to paste into the new chat
```
We're continuing Mehfil (AWS Winter Hacks 2026, submission 2026-12-20 18:00 IST, submit by 17:00).
Phase A (seating solver core) is complete: 87/87 tests. This chat builds Phase B.

Read these first, in order, before doing anything:
1. docs/session-handoff.md   ← exact resume point, Phase B scope, decisions to ask
2. docs/CLAUDE_CODE_PROTOCOL.md
3. docs/DECISION_LOG.md       ← #18–#21 and #22–#34 (#27/#28 don't exist; see the gap note)
4. docs/SEATING_SOLVER_SPEC.md (v1.2)
5. docs/HANDOVER.md           ← the "CURRENT DIRECTION" box
6. docs/FILE_INDEX.md

Then open with the SESSION START block (Protocol §7) and wait for my "yes".

Scope: Stage 1 = Winter Seating Solver only. Phase B = the 3 seating endpoints + DynamoDB Local +
membership check on every handler + local Node harness + seed script. Do NOT touch Hero 1, Bedrock,
Connect, Step Functions, WebSocket or multi-family UI (#18, #19).

Rules:
- Ask before every non-trivial decision (DECISION NEEDED format); log it before writing code.
- Decision log is append-only. Pre-flight note before every new file; FILE_INDEX entry after.
- I run ALL git commands, including status and branches. Give me the exact commands and wait.
  Commit messages: "type(scope): what" + WHY + TRADEOFF lines. No Claude co-author lines.
- First, ask me to paste `git log --oneline -8` to confirm Phase A is fully merged on main.
  I'm on branch feat/seating-api.
- Honesty: never skip, disable or fake a test; report real output at every checkpoint.
- Stop and ask if stuck 15–30 min, or if the spec is ambiguous or conflicts with a decision.

AWS status: <fill in>
```
