# Mehfil

**The seating chart, solved, for Indian weddings of a few hundred guests.**

Not deployed yet: **local demo instructions below** ([Run it yourself](#run-it-yourself)).

**207 tests passing** · **400 guests seated in 12–35 ms** · **Halls up to 800 seats; tested on 400-guest weddings**

| Judging criterion | Section |
|---|---|
| Idea & impact | [01 · For whom, and why this season](#01--for-whom-and-why-this-season) |
| Built on AWS | [02 · Built on AWS](#02--built-on-aws) |
| Design & usability | [03 · Walk through it](#03--walk-through-it) |
| The execution | [04 · What actually works](#04--what-actually-works) |
| Demo video | [05 · The 3-minute demo](#05--the-3-minute-demo) |

<p align="center">─── ✦ ───</p>

## 01 · For whom, and why this season
*Idea & impact*

Every rishtedar has a reason to sit somewhere specific.

Mehfil is for Indian families, and the planners who work for them, seating a wedding of a few hundred guests. Most of these weddings fall in the winter season, and the seating chart is the hardest kitchen in the house. A household has to sit together. Two brothers who stopped speaking years ago must not share a table, and preferably not neighbouring tables either. Nani is 82 and cannot sit by the door the cold comes through. A cousin's wheelchair needs a step-free table and the room of two chairs. And the RSVPs keep arriving until the morning of the function.

General floor-plan tools give you a canvas and leave the rules in your head. Mehfil holds the rules. It seats every confirmed guest without breaking any of them. It says in plain sentences why each family sits where it does, and who didn't get a warm seat and why. When a family says yes late, it re-seats around them and moves as few people as it can. On the 400-guest demo, a late family of five moves 6 already-seated guests; seating everyone from scratch would have moved 232. The family approves every plan; nothing is final until they do.

<p align="center">─── ✦ ───</p>

## 02 · Built on AWS
*Built on AWS*

| Service | What it does in Mehfil |
|---|---|
| **AWS Lambda** (Node.js 24, arm64) | 10 functions: 8 `/seating/*` route handlers (solve, validate and approve, late RSVP, state, new wedding, import, your weddings, the public demo), the demo seed, and the provider function CDK adds to run that seed during a deploy. |
| **Amazon DynamoDB** (TableV2, on-demand) | 4 tables: `venue_tables`, `guests`, `seating_plans`, `memberships`. Every plan is a new row with its own version, written with a conditional put; an approval writes the plan and its guest changes in one `TransactWriteItems`. |
| **Amazon API Gateway** (HTTP API, v2) | 8 POST routes. 7 sit behind the Cognito JWT authorizer, and the handlers read the caller from `claims.sub`. One, `/seating/demo`, is public: it takes no input, returns only the demo wedding's approved plan, and writes nothing. Throttled to 20 requests a second, burst 40. |
| **Amazon Cognito** | A user pool with self sign-up by email: a six-digit code confirms the account, and password reset works by email. Two demo family accounts (`patil`, `mehta`) are created at deploy. The app's own sign-in page calls Cognito's API directly and sends the ID token on every API call. |
| **AWS Secrets Manager** | Generates the demo accounts' password at deploy. It is never written to git. |
| **AWS Amplify Hosting** | One site: the landing page at `/`, the app at `/app/`, with a rewrite rule so the app's routes load the app. |
| **AWS CloudFormation, through the AWS CDK (TypeScript)** | The whole stack in [`infra/`](infra/lib/infra-stack.ts). It bundles the real handler files with esbuild, seeds the demo wedding through a custom resource, and sets one-week log retention. |
| **Amazon S3** | Holds the CDK's deployment assets (the bundled functions). |
| **AWS SDK for JavaScript v3** | DynamoDB DocumentClient in the handlers; Cognito and Secrets Manager clients in the seed function. |

Locally, the same handlers run unchanged against **DynamoDB Local**, Amazon's published Docker image, through a small dev server that builds the same API Gateway v2 events.

**No AI decides who sits where.** Seating is a deterministic solver in plain TypeScript: the same guests always give the same plan. A Bedrock-based orchestration layer for the wider wedding is planned and not built.

**Deploy status:** the stack is ready and not deployed yet. `cdk synth` passes and the 5 template tests pass; it deploys from `cdk deploy` (see [Run it yourself](#run-it-yourself)).

<p align="center">─── ✦ ───</p>

## 03 · Walk through it
*Design & usability*

Someone new should pick it up in a minute. Here is what they see.

1. **Open the app.** `/app/` offers two doors: **See the demo wedding**, with no account needed, or **Plan your own wedding**. The demo is the Patil reception: 400 confirmed guests, 144 households, 5 feuds and 42 tables, already seated with 0 of 7 rules broken. Each table shows who sits there and why.
2. **Try to break a rule.** Drag a household to another table, or on a phone tap a table and use **Move to table**. Every move is re-checked in the browser by the same validator the server uses. Put Ramesh Verma's household on Suresh Verma's table and the move turns red, says *"H3: Ramesh Verma and Suresh Verma can't share a table"*, and snaps back.
3. **Say yes late.** A family that RSVPs after the plan is approved gets seated around everyone else. Mehfil makes a draft that says how many already-seated guests move and why, and the family approves it or sets it aside. In the browser run, the Mehtas and the Kapoors arrived in one go: 6 guests moved instead of 244, and the approved plan reached 407 guests.

**Your own wedding.** A family makes an account with their email, names the wedding and picks a hall: Small (300 seats), Medium (420), Large (600), Grand (800), or a custom hall of 10–100 tables with 6–16 seats each. **How to add your guests** explains each column and offers a CSV template. Paste the rows from Excel or Google Sheets; every line is checked first, and nothing is half-imported.

**Change anything later.** **Find a guest** edits a guest's details, keeps them apart from someone, seats them with friends, pins them to a table, or takes them off the list. Every change becomes a draft that moves as few people as possible. The seven hard rules themselves are fixed; there is no config file to edit.

**For the venue.** Print the approved plan or save it as a PDF: every table, plus a "Find your table" list in alphabetical order. Or download it as a CSV.

<!-- Screenshots go in screenshots/ (docs/ is not published). Uncomment once the files exist:
![The gate: see the demo wedding, or plan your own](screenshots/gate.png)
![The Patil wedding, seated, with a table open](screenshots/seating.png)
![A refused move: H3 names the two guests](screenshots/refusal.png)
-->

<p align="center">─── ✦ ───</p>

## 04 · What actually works
*The execution*

| What | Measured |
|---|---|
| Seat the demo wedding | 400 of 400 confirmed guests seated, **0 of 7** hard rules broken. 412 invitations: 400 confirmed, 8 pending, 4 declined. |
| Speed | **12–35 ms** for 400 guests on a laptop (35 ms cold, 12 ms median); **18–41 ms** end to end in the app. Not yet timed in Lambda. |
| Honest trade-offs | 80 warm seats, 96 guests who need warmth. The plan names who didn't get a warm seat and why. Nobody who needs warmth is seated by the draughty door. |
| Minimal re-seating | The Mehta family (5, one in a wheelchair) RSVPs late: **6** already-seated guests move, each with a stated reason. A fresh solve would move **232**. |
| Late RSVPs in the browser | Mehtas and Kapoors in one submission: 6 moved vs 244, approved as plan 4 at 407 guests. (The Banerjees were a separate, earlier approval.) |
| Brute-force checked | On 50 small random weddings (seeds 1–50), against exhaustive search: **0 misses** (never "impossible" when a plan existed); the best possible plan on **44 of 45** feasible weddings; mean gap 0.07 points, max 3.00. |
| Tests of the tests | Five bugs planted **by hand**, not with a mutation-testing tool: an off-by-one in the age-for-warmth rule, a capacity off-by-one, dropped feud symmetry, standard tables described as warm, an S2 threshold error. Each made tests fail. One survived at first, which is how a missing test case was found and added. |
| Race-safe approvals | Two family members approving the same draft at once must give one approval and one refusal. The first version returned `201, 201`: it checked staleness against data read at the start but took the new version number from a later read (a TOCTOU gap). Fixed; the test now passes. |
| Independent validator | A second implementation of every rule that shares no code with the solver (a test enforces this). It re-checks every plan in the test suite, in the browser on every drag, and on the server before any approval. |
| Wedding isolation | Every signed-in route checks membership before reading wedding data. Another family gets `403`, the same answer as for a wedding that doesn't exist. |
| Tests | **207 passing**: 87 solver, 66 backend, 49 app, 5 infra (one fresh run of all four suites on 2026-12-20). |

### The rules
| Hard rules (never broken) | Soft rules (scored, lower is better) |
|---|---|
| H1 table capacity · H2 wheelchair access · H3 feuding guests apart · H4 households together · H5 every confirmed guest seated once · H6 family pins respected · H7 guests who need warmth kept off the draughty tables | S1 warmth-needing guests at warm tables · S2 feuding guests not at neighbouring tables · S3 walker users at step-free tables · S5 minimal movement on re-solve · S6 avoid splitting households |

Full specification: [`docs/SEATING_SOLVER_SPEC.md`](docs/SEATING_SOLVER_SPEC.md).

### Known limits
- **Not deployed yet,** so sign-up and sign-in have only been checked against a stubbed Cognito. The real round trip (the code email, the tokens, API Gateway accepting them) is checked after the deploy.
- **Locally there is no sign-in.** The dev server runs every request as one fixed demo user and refuses to start unless the database is local. JWT signatures are checked only in AWS, by API Gateway, before a Lambda runs.
- **Tested on weddings of up to 400 guests.** Halls go up to 800 seats as presets (1,600 as a custom hall), but larger guest lists haven't been timed.
- **The session is kept in the browser's localStorage,** so it survives a reload but is readable by any script on the page. Cognito's built-in email sender is used, which has a small daily limit.
- **Roles are stored but not enforced:** any member of a wedding can approve.
- **Every table in a hall is the same size.** The front row is warm, the back row draughty and the aisle tables step-free.
- **The demo can't be solved or approved without an account;** it shows the plan the solver made at deploy time.
- **"Set draft aside" is remembered per browser.** Rejecting writes nothing to the server, by design, so another browser still shows the draft.
- **New weddings are rate-limited only by API throttling;** there is no per-user cap yet.
- **Explanations are not stored.** They come back with each solve but are not saved with the plan, so they don't appear after a reload.

**Next: a hall editor.** Real venues aren't a uniform grid. The next step is editing single tables (size, position, warm, draughty, step-free) and mixed table sizes in one hall. The solver already takes any list of tables, so this is app and API work only.

<p align="center">─── ✦ ───</p>

## 05 · The 3-minute demo
*Demo video*

**Video:** link coming after upload.

What's in it, for anyone who can't play it:
- **Who it's for:** a family seating a winter wedding of 400, with feuds, grandparents who need warmth and a wheelchair user.
- **Seat everyone:** the Patil wedding, 400 guests at 42 tables in milliseconds, 0 rules broken, each choice explained.
- **Break a rule on purpose:** dragging Ramesh Verma onto Suresh Verma's table snaps back, naming rule H3.
- **Say yes late:** a late family is seated around everyone else; a handful of guests move instead of hundreds, and the family approves the draft.
- **Where AWS fits:** Cognito sign-in, API Gateway, Lambda and DynamoDB behind it, hosted on Amplify, all from one CDK stack.

<p align="center">─── ✦ ───</p>

## Run it yourself

### Locally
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
Then open <http://localhost:5173/app/>: see the demo wedding, or plan your own (locally there is no sign-in, so it goes straight to your weddings). The landing page is static: serve `landing/` with any static server, for example `python -m http.server 5180 --directory landing`.

### Live
Not deployed yet. Once it is, the URL goes here, and the demo accounts' password comes from Secrets Manager:
```powershell
aws secretsmanager get-secret-value --secret-id mehfil/demo-password --query SecretString --output text
```

### In your own AWS account
```powershell
cd infra; npx cdk bootstrap; npx cdk deploy
```
```powershell
npm --prefix infra run deploy:site
```

<p align="center">─── ✦ ───</p>

## Architecture

```mermaid
flowchart TD
  subgraph Browser
    L[Landing page at /]
    A[App at /app/<br/>validator runs on every drag]
  end
  AMP[AWS Amplify Hosting] --> L
  AMP --> A
  A -->|ID token| APIGW[API Gateway HTTP API<br/>Cognito JWT authorizer<br/>/seating/demo is public]
  A -->|sign-up, sign-in| COG[Amazon Cognito]
  COG -. issues tokens checked by .-> APIGW
  APIGW --> FN[Lambda x 8 route handlers]
  FN --> DB[(DynamoDB<br/>venue_tables · guests<br/>seating_plans · memberships)]
  SEED[Lambda: demo seed] --> DB
  SEED --> COG
  SH[shared/seating<br/>solver + independent validator] -. solver and validator .-> FN
  SH -. validator only .-> A
```

Two choices matter most:
- **One validator, everywhere.** The validator is a separate TypeScript implementation of every rule that shares no code with the solver. The same code grades a plan in the browser on every drag and on the server before any approval, so a plan the browser accepts is a plan the server accepts. A test checks that no solver code reaches the browser bundle.
- **Plans are never edited in place.** Every solve, late RSVP or approval writes a new plan version with a conditional put, and the approval goes in one transaction with its guest changes. A second approval of the same draft, or a stale browser, fails cleanly instead of overwriting newer work.

<p align="center">─── ✦ ───</p>

## Decision log and tests

Every non-trivial design choice was logged as it was made, append-only, with the options, the cost, the recommendation and the pick: 66 decisions so far. The log is kept with the private working notes and is not part of this repository.

| Command | Tests | Notes |
|---|---|---|
| `npm --prefix shared/seating test` | 87 | Solver, re-solver, independent validator, brute-force comparison |
| `npm --prefix backend test` | 66 | Handlers, hall sizes, import, public demo. Needs DynamoDB Local running; if it is down the run fails instead of skipping. |
| `npm --prefix app test` | 49 | Bundle guard (no solver code in the browser), rule checklist, trade-offs, drag refusals, late-RSVP headline, list import, guest edits, print and CSV, sign-in against a stubbed Cognito |
| `npm --prefix infra test` | 5 | The synthesized CloudFormation template: routes and authorizer, user pool, hosting rules, throttling |

### Repository
| Folder | What |
|---|---|
| `shared/seating` | Solver, re-solver, independent validator, explanations, fixtures |
| `backend` | Lambda handlers, DynamoDB access, local dev server, AWS seed function |
| `app` | React + Vite app: gate, sign-in, weddings, seating screen, print |
| `landing` | Static landing site |
| `infra` | AWS CDK stack |
| `docs` | The seating solver specification |

<p align="center">─── ✦ ───</p>

## Credit and thanks

Built for **Winter Hacks 2026**, run by **WeMakeDevs** and **AWS Builder Center**. The idea comes from the "Shaadi Seating Solver" in the Winter Hacks project ideas list.

Built solo by **Krupa Himte**.

The demo wedding and all its guests are made up.
