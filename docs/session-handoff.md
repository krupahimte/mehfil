# Session Handoff — Mehfil

**Session 1 ended:** 2026-12-19 ~13:15 IST · **Time to submission:** ~28h45m (deadline 2026-12-20 18:00 IST; submit by 17:00)
**Next session starts with:** the SESSION START block (Protocol §7), then Phase A1.

---

## Completed this session
- Planning: 22 decisions logged (#0–#21). Scope is locked to the **Winter Seating Solver** first, then real orchestration (#18, #19).
- `docs/SEATING_SOLVER_SPEC.md` **v1.1**: rules H1–H7 / S1–S6, data model, deterministic algorithm, lexicographic re-solve, independent validator, tests T1–T17.
- `docs/HANDOVER.md`: full onboarding doc for a newcomer.
- `infra/`: CDK TypeScript skeleton (empty stack, `cdk synth` passes; generated without git).
- Current-direction boxes added to the top of `BUILD_PLAN.md` and `HANDOVER.md`.
- DECISION #0's rename text corrected (logged in #21.11).

## In progress / exact next step
**Phase A1:** pre-flight note for `/shared/seating/`, plus FILE_INDEX entries for every file to be created. Confirm with Krupa first:
- fixture data is synthetic (no real names)
- where the fixture generator lives (proposal: `/shared/seating/fixtures/`)
- folder layout (proposal: `types.ts`, `config.ts`, `validator.ts`, `solver.ts`, `resolve.ts`, `explain.ts`, `fixtures/`, `test/`)
- `package.json` for `/shared/seating` (Vitest, TypeScript), which is a new package with its own dependencies

Then, in order:
- **A3** independent validator first, with a unit test per hard rule
- **A4** solver
- **A5** soft-score breakdown
- **A6** re-solve
- **A7** confirm the validator shares no code with the solver
- **Phase A checkpoint:** T1–T17 on their own fixtures, real output reported

## Phase targets (DECISION #18)
| Phase | Target (IST) | Contents |
|---|---|---|
| A | Dec 19 18:00 | Solver core + validator + T1–T17 |
| B | Dec 19 20:00 | `POST /seating/solve`, `/seating/validate`, `/seating/rsvp-late`; DynamoDB Local (Docker 29 present); tables `venue_tables`, `guests`, `seating_plans`, `memberships`; membership check on every handler; Node harness for invocation (no SAM CLI) |
| C | Dec 20 01:00 | `/app` scaffold (Vite + React + TS + Tailwind v4 + shadcn), Seating only at full width, venue map, drag + snap-back, trade-off panel + rule checklist, late-RSVP diff + Approve; backup recording |
| D | Dec 20 12:00 | Landing page with demo credentials, Amplify + Cognito deploy, 403 smoke test, Reset demo, rate limits + AWS Budget alarm, honest README |
| Video | Dec 20 14:00–16:00 | Record + edit (#17 b) |
| Stage 2 | After seating is fully functional | Real orchestration (#19) |

## Open questions for Krupa
1. Phase A1 items above (fixture data, generator location, folder layout, `/shared/seating` package.json).
2. AWS setup status: profile name, us-east-1, free or paid plan and credits. Bedrock and Connect aren't needed for Stage 1.
3. When to `git init` and make the first commit (drafts below).

## Draft commit messages (Krupa runs these; no Claude co-author)
```
docs: add planning docs, decision log #0–#21, seating spec v1.1, handover

WHY: Decisions and scope recorded before any code; seating solver specified against the official problem.
TRADEOFF: Several plan revisions kept in docs/archive, which adds reading load.
```
```
chore(infra): add CDK TypeScript skeleton

WHY: Monorepo layout (DECISION #1); infra-as-code from the start.
TRADEOFF: Stack name is a placeholder until stack layout is decided.
```

## New files since session start (all in FILE_INDEX.md)
`infra/` skeleton · `docs/archive/BUILD_PLAN_section10_rev1.md` · `docs/archive/BUILD_PLAN_section10_rev2.md` · `docs/SEATING_SOLVER_SPEC.md` · `docs/HANDOVER.md` · `docs/session-handoff.md`

## Decisions since session start
#1–#21. The ones that govern the next session: **#18** (scope lock), **#19** (seating first, then orchestration), **#20** (UI staging), **#21** (11 conflict resolutions), **#10/#11** (tables + membership isolation), **#13** (Vite SPA), **#9** (Tailwind + shadcn).

## Environment facts
- Windows 11, Node 24, npm 11, Docker 29, Java 21. **No AWS CLI or SAM CLI** in the shell yet.
- Not a git repo. Claude never runs git.
- Memory notes saved: no git actions / no Claude attribution; build protocol.
