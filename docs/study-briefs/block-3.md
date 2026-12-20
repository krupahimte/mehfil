# Study brief — Block 3 (Phase B: seating API + DynamoDB Local)

**When:** 2026-12-19, ~17:40–18:15 IST · **Branch:** `feat/seating-api` (merged to main)
**Result:** 29/29 backend integration tests pass against DynamoDB Local (green on 5 repeat runs); solver still 87/87; type-check clean. Runs fully locally: no AWS account used yet.

## What was built
- A `/backend` package (#35) whose three handlers import the solver by relative path; esbuild will bundle them at deploy (Phase D).
- **Three endpoints:**
  - `POST /seating/solve`: full solve, saved as a DRAFT version.
  - `POST /seating/validate`: check only, or approve. Approving checks the draft is still current, re-validates against the stored data and writes a NEW APPROVED version.
  - `POST /seating/rsvp-late`: minimal-movement re-solve, saved as a DRAFT that carries `guestChanges`.
- **Family isolation (#11):** one wrapper runs identity (401) → body (400) → membership (403) before any wedding data is read. A missing wedding also gets 403, so the API doesn't reveal which weddings exist.
- **Immutable plan versions (#38):** `000001`, `000002`… Every write is a conditional put of "latest + 1", so concurrent writers get 409 instead of silently overwriting each other.
- **Stored data always matches the approved plan (#40, #21.2):** late-RSVP guests are written only when their draft is approved, in the same DynamoDB transaction as the plan. Reject = do nothing.
- **Tooling:** a seed script (OFFICIAL-400 → `W-DEMO`, plus an outsider in `W-OUTSIDER` for the 403 test) and a local harness that builds the exact HTTP API v2 event API Gateway sends (#36).

## Files touched
| File | One-line summary |
|---|---|
| `backend/package.json`, `tsconfig.json`, `vitest.config.ts` | Package, strict TS, per-run table prefix for tests |
| `src/lib/tables.ts`, `db.ts`, `seating.ts` | Env-driven table names + keys; DocumentClient; the single solver import |
| `src/lib/http.ts`, `handler.ts`, `membership.ts` | Event parsing, caller `sub`, error JSON; the 401→400→403 wrapper; memberships lookup |
| `src/lib/guests.ts`, `plans.ts`, `seed.ts` | Guest input checks + guestChanges; versions, `readSnapshot`, conditional and transactional writes; batch seeding |
| `src/handlers/solve.ts`, `validate.ts`, `rsvpLate.ts` | The three endpoints |
| `src/scripts/*`, `src/harness.ts` | Local table creation, seed, invoke-from-terminal |
| `test/*` (4 test files + setup/helpers) | 403 on every route, refusal of invalid plans, staleness, the approve race, late-RSVP flow |

## Decisions this block
#35 `/backend` + NodejsFunction · #36 HTTP API v2 JWT claims, weddingId in body · #37 SDK v3 DocumentClient, env config · #38 immutable versions · #39 Vitest vs DynamoDB Local, never skipped · #40 rsvp-late drafts carry guestChanges. Plus the Phase B build note (race bug and fix).

## The bug worth remembering
The first approve code checked "is this draft still based on the current approved plan?" with one read, then picked the new version number with a **later** read. Two approvals fired at the same moment both passed: the second request read the version list *after* the first had written, so it took a free number and its staleness check had used old data. Classic **time-of-check vs time-of-use**. The fix is `readSnapshot()`: read the newest version **first**, then everything else. Versions are dense, so any write that lands after that first read makes our own conditional put of latest + 1 fail with 409. The race test went from `201, 201` to `201, 409 VERSION_CONFLICT`.

## Concepts to review before Phase C
1. Optimistic concurrency: conditional writes (`attribute_not_exists`) instead of locks.
2. TOCTOU races, and why the order of reads matters.
3. DynamoDB `TransactWriteItems`: all-or-nothing across tables (100-item limit).
4. Isolation by membership lookup vs trusting client IDs; 403 vs 404 (existence leaks).
5. API Gateway HTTP API v2 + Cognito JWT authorizer: who verifies the token, and what the Lambda sees.
6. Integration tests against a real local database vs mocks.

## Three interview questions
**Q1. How do you stop one family from reading or changing another family's seating plan?**
A: The weddingId from the client is never trusted. One wrapper, used by every handler, looks up (JWT `sub`, weddingId) in a memberships table and returns 403 before any wedding data is read, with the same answer whether the wedding exists or not. A test calls all three endpoints as a signed-in user from another wedding and asserts 403 *and* that nothing was written.

**Q2. Two family members press Approve at the same moment. What happens?**
A: Exactly one wins. Plans are immutable versions. Each approval reads the newest version first and writes version latest + 1 with a conditional put, so DynamoDB accepts one write and the other gets 409. A test fires both requests together. Its first run caught a real bug: the version number was read later than the staleness check, and both approvals succeeded. Fixing the read order closed the gap.

**Q3. Why doesn't adding a late RSVP write the new guests straight away?**
A: Because the family might reject the new layout. If the guests were stored immediately, the guest list would no longer match the approved plan, and the API's own validator would reject the stored data. So the draft carries the guest changes, and approval writes them and the plan in one DynamoDB transaction. Rejecting is then a true no-op, and retrying is safe.
