# Study brief — Block 2 (Phase A: Winter Seating Solver core)

**When:** 2026-12-19, ~13:15–15:00 IST · **Branches:** main (A1–A5), `feat/seating-resolve` (A6), `feat/seating-explain` (explanations + A7)
**Result:** 87/87 tests pass, type-check clean. Pure TypeScript in `/shared/seating`, no AWS.

## What was built
- A self-contained package (`/shared/seating`) with zero runtime dependencies, shared later by Lambda (Phase B) and the browser (Phase C).
- **Seeded fixtures:** OFFICIAL-400 (42 tables, 400 confirmed synthetic guests, 96 needing warmth for 80 warm seats, 6 wheelchair users, two incompatible uncles, an oversize household) and LATE-RSVP (the Mehtas), committed as JSON with a "regenerate and compare" test.
- **Independent validator** (the test oracle): hard rules H1–H7 and soft rules S1–S6, sharing only types and config with the solver.
- **Solver:** pre-checks P1–P6 → household blocks → hardest-first greedy (warmth per seat) → ejection-chain repair → move/swap local search to a local optimum (~20 ms for 400 guests).
- **Late-RSVP re-solve:** lexicographic (fewest weighted moves, then soft score); diff with reasons; Mehtas cost 6 moves vs 232 for a fresh solve.
- **Explanations** from facts only, each line checked as a claim (T17).

## Files touched
| File | One-line summary |
|---|---|
| `src/types.ts`, `src/config.ts` | Data model and weights, the only shared code |
| `src/validator.ts` | Independent oracle, own derivations |
| `src/model.ts`, `src/precheck.ts` | Solver-side canonical model; P1–P6 with numbers |
| `src/solver.ts` | Full solve + overflow reasons |
| `src/resolve.ts` | Minimal-movement re-solve |
| `src/explain.ts` | Template explanations + contention summary |
| `src/index.ts` | Public API; timing measured outside the deterministic core |
| `fixtures/*` | PRNG, generator, committed JSON, in-code variants |
| `test/*` (7 files) | Validator, fixtures, solver T1–T10/T15, property T16, re-solve T11–T15, explanations T17, independence A7 |

## Decisions this block
#22 synthetic names · #23 committed fixtures · #24 layout · #25 own package.json · #26 validator re-derives rules · #29 exact minimum split · #30 malformed input → H5/H6 · #31 fixture extras · #32 warmth-per-seat order · #33 500k evaluation cap · #34 T12 minimality by enumeration. (#27/#28 unassigned, see the numbering gap note.)

## Concepts to review before Phase B
1. Hard vs soft constraints; why "away from the draught" is hard and "warm table" is soft.
2. Greedy + local search for NP-hard packing; local vs global optimality (T16 gap).
3. Lexicographic objectives vs weighted sums (re-solve).
4. Test oracles, golden files, property tests, mutation checks.
5. Determinism: canonical order, documented tie-breaks, no clock or randomness in the core.

## Three interview questions
**Q1. How do you know your solver's output is correct?**
A: A separate validator, written first and sharing no logic with the solver, checks every plan; it is itself unit-tested on boundaries and mutation-checked (planted bugs make tests fail). 50 tiny venues are brute-forced: the solver never missed a feasible plan and hit the optimum 44/45 times.

**Q2. Why did you change the greedy order from the spec?**
A: Measurement. Households sit together, so ranking by the oldest member let big families fill warm tables with relatives (35/96 vulnerable guests warm). Ranking by warmth need per seat gave 53/96, and every displaced elder is still away from the draught. I logged it as a decision with both numbers.

**Q3. Your spec said a late RSVP moves at most 4 guests; you moved 6. Explain.**
A: The bound was an estimate written before the data existed. All accessible warm-side tables were full, so freeing 6 seats needs at least 5 departures even with free re-seating. I replaced the magic number with an independent enumeration of every option; the re-solve matches the cheapest one exactly.
