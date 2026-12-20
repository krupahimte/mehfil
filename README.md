# Mehfil

**The orchestrator for India's weddings.** Built for AWS Winter Hacks 2026.

An Indian winter wedding seats hundreds of guests in a cold hall. Grandparents need the warm tables by the heaters, wheelchair users need step-free tables, households sit together, and two uncles who have not spoken in years must not share a table, and ideally not even sit at neighbouring ones. Families do this by hand on a spreadsheet, and redo it every time someone RSVPs late. Mehfil seats every guest by those rules in milliseconds, explains why each person sits where they do, and when a late family says yes, re-seats them while moving as few people as possible. The family approves every plan; nothing is final until they do.

The idea comes from the **"Shaadi Seating Solver"** suggested on the AWS Winter Hacks site. Mehfil is our take on it.

---

## Hero 2: the Winter Seating Solver

This is what the submission ships. ("Hero 1", the wider wedding orchestration, is planned and not part of this submission.)

### What it does
- **Seats a whole wedding.** The demo wedding has 412 invitations: 400 confirmed, 8 pending, 4 declined. It has 144 households, 5 feuds and 42 tables (8 warm, 26 standard, 8 by the draughty entrance; 10 step-free). All 400 confirmed guests are seated with **0 of 7 hard rules broken**.
- **Fast.** The 400-guest solve takes **12–35 ms** on a laptop: 35 ms on a cold first run, then a 12 ms median. The test suite logged 22 ms, and the app showed 18–41 ms end to end. It has not yet been timed in Lambda.
- **Honest about trade-offs.** 80 warm seats, 96 guests who need warmth. The plan says exactly who didn't get a warm seat and why. Nobody who needs warmth is ever seated by the door.
- **Minimal re-seating.** When the 5-person Mehta family RSVPs late (one in a wheelchair), the re-solve moves **6** already-seated guests, each with a stated reason. A fresh solve would have moved **232**.
- **Hand edits, checked live.** Drag a household to another table and the rules are re-checked instantly in the browser. A move that breaks a rule turns red, names the rule (for example *"H3: Ramesh Verma and Suresh Verma can't share a table"*) and snaps back.
- **Real families, not just the demo.** "Start a new wedding" gives you an empty hall: Small (30 tables), Medium (42, the demo's hall), Large (60), Grand (80), or a custom hall of 10–100 tables with 6–16 seats each. You add guests a household at a time: age, grandparent, warm seat, wheelchair, walker, and who to keep them apart from. You approve each batch.

### The rules
| Hard rules (never broken) | Soft rules (scored, lower is better) |
|---|---|
| H1 table capacity · H2 wheelchair access · H3 feuding guests apart · H4 households together · H5 every confirmed guest seated once · H6 family pins respected · H7 guests who need warmth kept off the draughty tables | S1 warmth-needing guests at warm tables · S2 feuding guests not at neighbouring tables · S3 walker users at step-free tables · S5 minimal movement on re-solve · S6 avoid splitting households |

Full specification: [`docs/SEATING_SOLVER_SPEC.md`](docs/SEATING_SOLVER_SPEC.md).

### Why you can trust a plan
- **Deterministic solver, no AI.** It is plain TypeScript (`shared/seating`): the same guests always give the same plan. No language model decides who sits where.
- **An independent validator.** A second implementation of every rule shares no code with the solver (a test enforces this). It re-checks every plan in three places: in the test suite, in the browser on every drag, and on the server before any approval.
- **Brute-force checked.** On 50 small random weddings (seeds 1–50), the solver was compared against exhaustive search:
  - **0 misses**: it never said "impossible" when a valid plan existed.
  - On 44 of the 45 feasible weddings it found the best possible plan.
  - The mean gap from the best plan was 0.07 points (max 3.00).
- **Tests of the tests (mutation-checked by hand).** We planted bugs to confirm the tests catch them. This was done by hand, not with a mutation-testing tool:
  - an off-by-one in the age-for-warmth rule
  - a capacity off-by-one
  - dropping feud symmetry
  - mis-describing standard tables as warm in explanations
  - an S2 threshold error

  Each one made tests fail. One planted bug survived at first, which is how a missing test case was found and added.
- **Race-condition test, and the bug it caught.** Two family members approving the same draft at the same moment must produce one approval and one refusal, never two.
  - The first version failed this test: it returned `201, 201`. It checked staleness against data read at the start, but took the new version number from a later read (a time-of-check/time-of-use, or TOCTOU, gap).
  - The fix reads the newest version first. Every write is then a conditional put of exactly version + 1. Now the test returns `201` and `409 VERSION_CONFLICT`.
- **Immutable plan versions.** Every solve, late RSVP and approval writes a new version, and nothing is overwritten. Late guests are stored only when their plan is approved, so the stored guest list always agrees with the approved plan.

### Test counts (real runs)
| Package | Tests | Runs against |
|---|---|---|
| `shared/seating` (solver + validator) | **87** passing | Vitest |
| `backend` (handlers + hall sizes) | **55** passing | Vitest on DynamoDB Local; never skipped. If DynamoDB Local is down, the run fails instead of skipping. The hall tests solve a real guest list in every hall size, from 10 tables of 6 to 100 tables of 16, with 0 broken rules. |
| `app` (bundle guard + rule checklist + trade-offs + drag refusals + late-RSVP headline) | **27** passing | Builds the production bundle and fails if solver code reaches the browser; checks the checklist's, the trade-off card's, the drag-refusal toast's and the late-RSVP headline's names, tables and counts against the plan, the real validator and a real re-solve |
| `infra` (CDK template) | **5** passing | Jest on the synthesized CloudFormation template |

---

## Architecture

```
Browser (React + Vite)                 landing page at /, app at /app/
   │  validator runs here on every drag
   ▼
Amazon API Gateway (HTTP API, v2)      Cognito user pool JWT authorizer → claims.sub
   ▼
AWS Lambda × 5 (Node.js 24, arm64)     solve · validate (+approve) · rsvp-late · state · wedding
   ▼
Amazon DynamoDB × 4                    venue_tables · guests · seating_plans · memberships
```

Every handler checks that the caller is a member of the wedding before it reads any wedding data. Another family gets `403`, the same answer as for a wedding that doesn't exist.

### AWS services and tools used
- **AWS SDK for JavaScript v3**: DynamoDB DocumentClient, with conditional writes and `TransactWriteItems` for approvals. The seed function also uses the Cognito and Secrets Manager clients.
- **AWS Lambda**: the handlers are standard Lambda functions that take API Gateway HTTP API (v2) events. Locally they run unchanged against DynamoDB Local, through a small dev server that builds the same v2 events.
- **Amazon API Gateway HTTP API (v2)**: the handlers read the caller from `requestContext.authorizer.jwt.claims.sub`, the structure API Gateway's Cognito JWT authorizer produces.
- **Amazon Cognito**: a user pool with two demo family accounts (`patil`, `mehta`) and no self sign-up.
- **Amazon DynamoDB**: 4 on-demand tables. Development uses **DynamoDB Local**, Amazon's published Docker image.
- **AWS Secrets Manager**: the demo password is generated here, never written to git.
- **AWS Amplify Hosting**: one site, with the landing at `/` and the app at `/app/`.
- **AWS CDK (TypeScript)**: the whole stack in [`infra/`](infra/lib/infra-stack.ts). It bundles the real handler files with esbuild, includes a custom-resource seed function, throttles the API (20 req/s, burst 40) and sets one-week log retention.

## Deployment status

**Runs locally. The Phase D deploy is prepared as a CDK stack and not yet deployed.** `cdk synth` passes and the 5 template tests pass. All 6 functions (5 routes + the seed) are bundled. When it is deployed, this section will give the URL and the demo sign-in.

Deploy steps (once AWS credentials are set):
```powershell
cd infra; npx cdk bootstrap; npx cdk deploy
```
```powershell
npm --prefix infra run deploy:site
```
```powershell
aws secretsmanager get-secret-value --secret-id mehfil/demo-password --query SecretString --output text
```

## Run it locally

Needs Node 24 and Docker Desktop.
```powershell
cd backend; npm install; npm run db:up; npm run db:init; npm run seed
```
```powershell
npm --prefix backend run dev
```
```powershell
npm --prefix app install; npm --prefix app run dev
```
Then open <http://localhost:5173/app/> for the Patil wedding, or <http://localhost:5173/app/new> to start a new wedding. The landing page is static: serve `landing/` with any static server, for example `python -m http.server 5180 --directory landing`.

Tests: `npm test` in `shared/seating`, `backend` (DynamoDB Local must be running), `app` and `infra`.

## Known limits
- **Locally there is no sign-in.** The dev server runs every request as one fixed demo user, and it refuses to start unless the database is local. JWT signatures are checked only in AWS, by API Gateway, before a Lambda runs.
- **The app does not sign in to Cognito yet.** The Amplify sign-in screen and the bearer token on API calls are the remaining Phase D app work. Until then the deployed API answers `401`.
- **Roles are stored but not enforced:** any member of a wedding can approve.
- **Every table in a hall is the same size.** You pick the number of tables and seats per table; the front row is warm, the back row draughty and the aisle tables step-free. Mixed table sizes and editing single tables are Phase 2.
- **"Set draft aside" is remembered per browser.** Rejecting writes nothing to the server, by design, so another browser still shows the draft.
- **New weddings are rate-limited only by API throttling;** there is no per-user cap yet.
- **Explanations are not stored.** They come back with each solve but are not saved with the plan, so they don't appear after a reload.

## Phase 2: spreadsheet (CSV) import
Families keep guest lists in Excel or Google Sheets. Today guests are added household by household in the app. Bulk import is the next step, with this schema (one row per guest):

| Column | Required | Values | Maps to |
|---|---|---|---|
| `name` | yes | text | `name` |
| `family` | yes | any label; same label = same household | `householdId` |
| `side` | yes | `bride` / `groom` / `both` | `side` |
| `age` | no | 0–120 | `age` (≥ 70 needs warmth) |
| `grandparent` | no | `yes` / blank | `role = GRANDPARENT` (needs warmth) |
| `needs_warm_seat` | no | `yes` / blank | `needsWarmth` |
| `wheelchair` | no | `yes` / blank | `wheelchair` (takes 2 seat units, step-free table) |
| `walker` | no | `yes` / blank | `mobilityLimited` (prefers step-free) |
| `rsvp` | yes | `coming` / `pending` / `declined` | `rsvp` |
| `keep_apart_from` | no | names, separated by `;` | `incompatibleWith` (symmetric) |

The import would be validated row by row ("Row 37: *keep_apart_from* names Suresh Varma; no such guest"). It would then go through the same draft → approve flow as everything else.

## Repository
| Folder | What |
|---|---|
| `shared/seating` | Solver, re-solver, independent validator, explanations, fixtures |
| `backend` | Lambda handlers, DynamoDB access, local dev server, AWS seed function |
| `app` | React + Vite app (Seating screen) |
| `landing` | Static landing site |
| `infra` | AWS CDK stack |
| `docs` | The seating solver specification |

The demo wedding and all its guests are made up.
