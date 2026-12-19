# Session Handoff — Mehfil

**Updated:** 2026-12-19 ~15:00 IST (session 2, Phase A checkpoint) · **Time to submission:** ~27h (deadline 2026-12-20 18:00 IST; submit by 17:00)
**Next step:** Phase B, after Krupa merges `feat/seating-explain` and creates the Phase B branch. Start with the SESSION START block (Protocol §7).

---

## Completed
- **Session 1:** planning, decisions #0–#21, SEATING_SOLVER_SPEC v1.1, HANDOVER, CDK skeleton.
- **Session 2, Phase A (seating solver core), all in `/shared/seating`:** package setup, seeded fixtures (OFFICIAL-400, LATE-RSVP), independent validator, pre-checks P1–P6, solver, soft-score breakdown and overflow reasons, minimal-movement re-solve, fact-based explanations, independence/determinism guard. **87/87 tests pass, type-check clean.** Spec now v1.2.
- Decisions #22–#26, #29–#34 logged (#27/#28 unassigned, see "NUMBERING GAP NOTE" in the log). Study brief: `docs/study-briefs/block-2.md`.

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
| T17 | ~950 explanation lines per plan re-checked as claims; summary numbers match |
| A7 | validator imports only types + config; no clock or randomness on the solver side |

## Git state (Krupa runs all git)
- `main`: through A5.
- `feat/seating-resolve`: A6, to be merged into main by Krupa (commands given in chat).
- `feat/seating-explain`: explanations + A7 + docs, **to be committed and merged** (commands given in chat).
- Proposed next branch: `feat/seating-api` for Phase B.

## Phase B (next) — target was 20:00 IST Dec 19
`POST /seating/solve`, `/seating/validate`, `/seating/rsvp-late`; DynamoDB Local (Docker); tables `venue_tables`, `guests`, `seating_plans`, `memberships`; membership check on every handler (#11); Node harness for invocation (no SAM CLI); API refuses to store a plan the validator rejects (#21.2).
Decisions likely needed at the start of B (ask, don't assume): Lambda code location and bundling (esbuild via CDK NodejsFunction vs other), how the local harness fakes the Cognito JWT `sub`, DynamoDB client (AWS SDK v3 DocumentClient), seed script reusing `fixtures/` loaders, plan versioning format.

## Open questions for Krupa
1. AWS status (profile, region us-east-1, plan/credits): needed before the Phase B deploy and Phase D.
2. Demo: Uncle Ramesh (72) is one of the 43 not at a warm table (reason: outranked). Pin him warm for the video, or show the honest trade-off?

## Environment facts
- Windows 11, Node 24.19, npm 11, Docker 29, Java 21. No AWS CLI or SAM CLI yet.
- `/shared/seating`: TypeScript 7.1.2 (native), Vitest 5.1.2, tsx 4.23. `npm test`, `npm run typecheck`, `npm run gen:fixtures`.
- Git repo exists; Krupa runs every git command, including branches and status. No Claude co-author lines.
