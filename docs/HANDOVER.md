# Mehfil — Project Handover

**For:** anyone joining with no prior context (teammate, reviewer, future Krupa).
**As of:** 2026-12-19, 12:40 IST, about 29h before submission.
**Owner:** Krupa Himte (solo builder). Claude Code assists under a written protocol.

Read this first. It points to the detailed docs wherever more depth exists.

> ## ⚑ CURRENT DIRECTION — Decisions #18–#21 (2026-12-19 13:20 IST)
> **This box overrides anything below that conflicts with it.** Older sections are kept for history and for Stage 2.
> - **Stage 1, Winter Seating Solver only** (#18, #19), built in phases:
>   - **A** solver core by 18:00 Dec 19
>   - **B** 3 Lambdas (`/seating/solve`, `/seating/validate`, `/seating/rsvp-late`) + DynamoDB Local (`venue_tables`, `guests`, `seating_plans`, `memberships`) by 20:00
>   - **C** venue map UI by 01:00 Dec 20
>   - **D** landing page, Amplify + Cognito deploy, reset demo, cost guardrails, README (06:30–12:00 Dec 20)
>
>   Nothing from Hero 1 starts before seating is fully functional and tested.
> - **Stage 2, real orchestration** (Hero 1 as designed in #16/#17) comes after seating, with no scripted-only limit (#19). Anything not working by video recording (14:00 Dec 20) is neither shown nor claimed.
> - **Out of scope while Stage 1 is built (#18):** Bedrock, Amazon Connect, Step Functions, WebSocket, multi-family UI, all stretch items. Backend membership checks stay on every Lambda; a second account exists only for the 403 smoke test (#21.10).
> - **UI (#20):** Stage 1 opens straight into Seating at full width; Plan/History tabs hidden. Stage 2 is three-pane, with a Seating **Focus** mode.
> - **Seating rules:** `docs/SEATING_SOLVER_SPEC.md` v1.1 (#21): lexicographic re-solve, browser validator + snap-back + server re-validate, Vitest, no LLM in seating.
> - **Video:** 14:00–16:00 Dec 20 (#17 b), plus a backup recording at the end of Phase C (#21.9).
> - **Resume / README:** count only deployed services; no AI claims unless Stage 2 actually ships.

---

## 1. What Mehfil is, in one paragraph

**Mehfil: the orchestrator for India's weddings.** A web app where an Indian family runs its wedding with AI help. It focuses on two hard problems:

1. **The muhurat moves.** When the auspicious time changes, every vendor's timing must shift. Mehfil re-times the vendors, gets the caterer's commitment by phone, asks the family to approve, and tells the elders in Hindi.
2. **Seating 400 guests in winter.** Grandparents away from the draught, space for wheelchairs, the two feuding uncles at separate tables, warm tables that everyone wants, and a family that RSVPs the night before.

It's being built for **AWS Winter Hacks 2026** (WeMakeDevs × AWS Builder Center). **Submission: 20 Dec 2026, ~18:00 IST.** The project was called "Shaadi Sutra" until Decision #4 renamed it. The local folder is still `Desktop/shaadi-sutra`.

---

## 2. The hackathon: what judges look at

| Criterion | What it means for us |
|---|---|
| Idea and impact | Who is it for and why this season. Indian families, Nov–Feb wedding season, winter-specific seating |
| Built on AWS | Mandatory. New accounts get up to $200 in credits, so cost matters |
| Design and usability | Someone outside the team must know what to do: landing page, demo credentials, 3 simple tabs |
| Execution | "One feature that runs beats five that almost do." Working beats breadth |
| Demo video | **3 minutes, recorded. There is no live demo, so the video is what judges see** |

The **seating problem is an official suggested idea** on the Winter Hacks site ("Shaadi Seating Solver"). That's why it's one of our two hero features.

---

## 3. Where things stand right now

| Exists | Doesn't exist yet |
|---|---|
| Planning docs in `docs/` (this file, plan, decisions, spec, protocol, file index) | Any app code (`/app`) |
| `infra/`: empty CDK TypeScript skeleton that compiles (`cdk synth` passes) | Seating solver code (`/shared/seating`) |
| 17 approved decisions (#0–#16) plus #17 | AWS resources: Krupa is setting up credentials, Bedrock model access and a Connect instance now |
| | A git repository: **not initialised; Krupa does all git actions herself** |
| | Demo video, README |

---

## 4. How we work (rules that must be followed)

Full rules: `docs/CLAUDE_CODE_PROTOCOL.md`.

- **Ask before every non-trivial decision.** Use the "DECISION NEEDED" format (options, pros/cons, cost, recommendation, reversibility). Krupa chooses, and the choice is logged in `docs/DECISION_LOG.md` **before** code is written.
- **Decision log is append-only.** Changes are new entries that reference old ones; nothing is rewritten.
- **Every new file** gets a pre-flight note and an entry in `docs/FILE_INDEX.md`.
- **Git:** Claude Code **never** commits, pushes or runs `git init`. It drafts commit messages (`type(scope): what`, then WHY and TRADEOFF lines) and Krupa runs them. **No Claude co-author lines;** Claude must not appear as a contributor. Krupa wants frequent small commits.
- **Honesty:** never pretend something works, never describe planned features as done, label every simulation and mock on screen.
- **Scope is locked by Decision #16.** No scope changes without Krupa raising them.
- **Stop and ask** after 15–30 min stuck on a bug, before irreversible actions, or on any security concern.

---

## 5. Locked scope (Decisions #16 and #17)

### Hero 1: AI wedding orchestration
Family writes in chat (Hindi / Marathi / English) → Translate → **Conductor** (a Bedrock Agent) → "shift muhurat 40 min" → **Step Functions** cascade re-times the Officiant, Caterer and Decor → a **vendor commitment via phone call**, real only if Amazon Connect works for us and otherwise a **clearly labelled simulation** → **family approves** (nothing is ever auto-committed) → event logged → **Polly speaks a Hindi status update**.

### Hero 2: Winter Seating Solver
400 guests on a venue map. Hard rules always hold:
- capacity
- wheelchair access and space
- incompatible guests apart
- households together
- pins respected
- grandparents never at draught tables

Soft rules are optimised: warm tables by priority, the uncles not at neighbouring tables, mobility access, minimal movement. Mehfil explains the warm-seat trade-off openly. A late RSVP triggers a re-solve that moves as few guests as possible, and the family approves the diff.

It's deterministic, checked by an independent validator, and covered by 17 tests against the official problem. **The seating solver is never traded away for orchestration features.** Spec: `docs/SEATING_SOLVER_SPEC.md`.

### Around both heroes
- Landing page with demo credentials.
- Family-level data isolation (one family can never see another's wedding).
- Reset demo button.
- Cost protections: rate limits, AWS Budget alarm, real calls disabled for public visitors.
- **F7:** lightweight ritual data for 6 traditions (Hindu, Sikh, Christian, Muslim, Jain, inter-faith), so the Officiant acts as Pandit, Granthi, Pastor, Maulvi or Jain Munishree.

### Stretch (only after both heroes are tested end to end)
F2 elder call-in phone line · F3 Day Mode (wedding-day live console) · F4 scam-vendor risk shield (synthetic data only) · G3 ritual item checklist · G4 nightly elder voice digest · R1 WhatsApp RSVP · R2 guest microsite · R3 budget tracker · real Connect call upgrade · CloudWatch dashboard · MCP server.

### Deferred or cut
- **Deferred:** OpenSearch / Knowledge Base vector search, G1's "3 layout proposals", the R1 WhatsApp flow (a simple "Add late RSVP" form drives seating instead).
- **Cut:** Framer Motion animation (replaced by a CSS pulse), Photographer and Logistics agents, Textract PDF parsing.

---

## 6. What a person actually experiences

### A judge opening the link
1. **Landing page:** "Mehfil: the orchestrator for India's weddings", a 3-line pitch, demo credentials on screen, "Sign in to demo".
2. **Signs in** (Amplify login box) as the Patil family and lands on a seeded wedding.
3. **Three-pane screen:**
   - **Left, family chat:** WhatsApp-like, with seeded messages from Papa, Mama and Dadi.
   - **Centre, 3 tabs:**
     - **Plan:** timeline with lagna names, vendor cards, approval cards, the "Aaj ka status" voice card.
     - **Seating:** venue map and solver.
     - **History:** audit trail, e.g. "Papa approved the 40-min shift at 19:42".
   - **Right, agent activity:** what the agents are doing, live.
4. **Things they can do:**
   - Chat in three languages.
   - Shift the muhurat and approve or reject the cascade.
   - Run a (simulated) vendor call and approve the commitment.
   - Solve seating, inspect the trade-offs, drag guests (a broken rule turns red), add a late RSVP and approve the diff.
   - Play the Hindi status.
   - Sign in as a second family (Sikh) to see the officiant change and confirm they can't see the first family's data.
   - Press Reset demo.
5. **Things they can't do:** real phone calls, real WhatsApp, the elder phone line, Day Mode, budget, guest pages. These are stretch or future work.

### Guests
**In the submission, guests have no screen of their own.** Guest value shows up indirectly: correct seating, wheelchair space, warm seats for elders. In the full product, guests would get WhatsApp RSVP and a personal no-login page with schedule, directions and an "I'm lost" button.

### Vendors
Vendors never use the app. They're reached by phone (the agent call) or email. In the full product, each vendor consents once to AI calls.

---

## 7. UI direction

- **Layout:** three panes (chat 40% · canvas 40% · agent feed 20%), Linear/Notion-like clarity. **Only 3 canvas tabs** for the submission.
- **Palette:** marigold `#F7B32B`, maroon `#8B1A1A`, sandstone `#F4ECD8`, warm white.
- **Type:** Fraunces (serif headings) + Inter (body).
- **Wedding details:**
  - subtle mehndi-pattern dividers
  - a temple-arch icon on agent messages
  - family role avatars (Papa, Mama, Dadi, Bhai)
  - **lagna name always next to a muhurat time**
  - vendor cards with initial-circle avatars and status pills
- **Cascade moment:** CSS keyframes. Officiant card pulses → arrow → Caterer updates and pulses → arrow → Decor, about 3 s in total, with the agent feed narrating.
- **Seating map:**
  - warm tables glow marigold; draught tables have a blue-grey edge and a door icon
  - ♿ markers with free slots
  - a fill bar per table
  - trade-off panel and rule checklist (H1–H7 ✅)
  - red highlight with the rule name on an invalid drag
  - diff view for late RSVPs
- **Honesty in UI:** "SIMULATED CALL" and "Twilio mocked" badges wherever something isn't real.
- **Tagline on every demo surface.** A first-run hint card: "Try: *muhurat 40 minute aage*", "Try: Solve seating → Add late RSVP".
- **Tech:** React + Vite + TypeScript SPA, React Router, Tailwind v4 + shadcn/ui, Zustand (local state), TanStack Query (server state), Recharts (timeline).

---

## 8. Architecture (as it will be submitted)

```
Browser (React SPA on Amplify Hosting)
   │  Cognito sign-in (Amplify Authenticator)
   ├── REST  ──► API Gateway (Cognito authorizer) ──► Lambdas ──► DynamoDB
   │                                                     │
   │                                                     ├──► Step Functions (muhurat cascade saga)
   │                                                     ├──► Bedrock Agent "Conductor" (role-injected specialists)
   │                                                     ├──► Seating solver Lambda (/shared/seating)
   │                                                     ├──► Translate (in + back), Polly (Hindi voice)
   │                                                     └──► Amazon Connect (only if feasible) / labelled simulation
   └── WebSocket ─► API Gateway WS ($connect authorizer checks membership) ─► chat + agent-activity push only
Everything else is polled (vendor cards, approvals, seating, history).
```

**Key design choices (decision number in brackets):**
- **Family isolation [#11]:** every request checks a `memberships` table (user ↔ wedding) using the user's token identity. The server never trusts a weddingId sent from the browser without checking it. The WebSocket connect step does the same check.
- **Data [#10]:** multi-table DynamoDB, each table partitioned by `weddingId`.
  - Core tables: `events` (append-only audit log), `wedding_state`, `connections`, `idempotency_keys`, `chat_messages`, `vendors`, `memberships`.
  - Seating tables: `venue_tables`, `guests`, `seating_plans`.
- **Event log ("event sourcing lite"):** every change appends an event and updates the read model in the same step. That powers the History tab.
- **Saga:** the Step Functions cascade computes the affected vendors, asks the family, then either applies the change or compensates (restores the old times).
- **Idempotency:** every outbound vendor action carries a unique key, so retries never double-send.
- **Agents [#17c]:** one Conductor Bedrock Agent. Officiant / Caterer / Decor / Seating behaviour is **role-injected** per task (not separate agents). The seating *placement* is done by the deterministic solver; the AI only explains.
- **Realtime [#17d]:** WebSocket for chat + agent feed only; ~1 s polling elsewhere.
- **Frontend [#13]:** static SPA, no server rendering, since everything is behind login and comes through API Gateway.
- **Region [#12]:** us-east-1, pending the feasibility check.
- **Messaging [#14]:** Twilio mocked. **Scam data [#15]:** synthetic only (stretch).

**AWS services:** the README and resume will list **only services actually deployed**, recounted at the end. Likely: Cognito, API Gateway (REST + WebSocket), Lambda, DynamoDB, Step Functions, Bedrock (Agents), Translate, Polly, Amplify Hosting, S3, CloudWatch/X-Ray, AWS Budgets, plus Amazon Connect only if the real call works.

---

## 9. All decisions so far

Full entries: `docs/DECISION_LOG.md`.

| # | Decision |
|---|---|
| 0 | Project chosen: wedding orchestrator |
| 1 | Monorepo: `/app`, `/infra`, `/docs`, `/shared` |
| 2 | Amplify Hosting (amended by #13 to static SPA mode) |
| 3 | Amplify UI login on a Cognito pool |
| 4 | Renamed Shaadi Sutra → **Mehfil** |
| 5–7 | Big feature additions (F, G, R series), later re-tiered |
| 8 | Demo path vs stretch; only count shipped services; five agents |
| 9 | Tailwind v4 + shadcn |
| 10 | Multi-table DynamoDB + memberships |
| 11 | Membership-based isolation in every Lambda and the WebSocket authorizer |
| 12 | us-east-1 (conditional) |
| 13 | React + Vite SPA instead of Next.js |
| 14 | Twilio mocked |
| 15 | Synthetic scam data, never label real vendors |
| 16 | **Two hero flows**; seating solver first-class; scope locked |
| 17 | Parallel solver session, video at 14:00, role-injected specialists, WebSocket only for chat + feed |

**Open:**
- Test runner (Vitest recommended).
- Conductor's Bedrock model (asked at the feasibility gate).
- Connect GO/NO-GO (gate).
- D19–D23 (Connect region, voice loop design, Polly voice type, call consent, recordings), asked when call work starts.
- SES real email (D10 remainder).
- Family roles: who may approve.

---

## 10. Schedule and checkpoints

Full table: `docs/BUILD_PLAN.md` §10–§11. All times IST.

| When | Work |
|---|---|
| Dec 19 12:30–15:15 | **Parallel session:** seating solver + validator + tests. **Main:** scaffold app (12:30), feasibility gate (13:15), foundation + first deploy (13:45–16:00; Krupa's first push ~15:30) |
| 16:00–18:30 | Chat + Conductor (WebSocket) |
| 19:00–21:45 | Ritual data, muhurat cascade |
| 22:00–01:00 | Seating API, venue map UI, backup recording |
| 01:00–06:30 | Sleep |
| Dec 20 06:30–07:45 | Late-RSVP re-solve |
| 08:15–10:00 | Vendor call (labelled simulation unless real works), Polly Hindi update |
| 10:00–12:15 | Landing page, cost protections, reset demo + seed data, theme polish |
| **12:15** | **Feature freeze** |
| 12:15–14:00 | Hardening, smoke tests, README |
| 14:00–16:00 | Demo video |
| 16:00–18:00 | Submit by 17:00 (1h buffer) |

**Checkpoints:** CP0 13:45 · CP1 16:00 · CP1-S ~15:15 · CP2 18:30 · CP3 21:45 · CP4 00:30 · CP5 01:00 · CP6 07:45 · CP7 10:00 · Freeze 12:15 · CP8 14:00. Each one names a pre-agreed cut if behind. **Orchestration is cut first; the seating solver never is.** Slack is about 0.5h.

---

## 11. Minimum Viable Demo (if any of these fail, nothing else matters)

1. Landing page + demo credentials; a judge can sign in alone.
2. Family isolation proven (other family's wedding returns 403).
3. Hero 1 end to end (call real or labelled simulation).
4. Hero 2: OFFICIAL-400 solved with 0 hard violations, trade-off panel, live drag validation, late-RSVP re-solve with diff + approval, T1–T17 run with the actual result reported.
5. Reset demo + cost protections.
6. Tradition-aware Officiant.
7. Video + README.

---

## 12. Demo video storyline (3:00)

| Time | Scene | Real / simulated |
|---|---|---|
| 0:00–0:15 | Hook: winter wedding, 400 guests, the muhurat just moved, WhatsApp chaos | Graphic |
| 0:15–0:25 | Landing page → sign in as the Patil family | Real |
| 0:25–1:25 | Hindi message → Conductor → cascade pulse → vendor call → approve → Hindi voice update | Real, call real **or labelled simulation** |
| 1:25–2:30 | Solve 400 guests → trade-offs → drag an uncle next to the other (turns red) → Mehta family late RSVP with a wheelchair → "k guests moved, here's why" → approve → test results | Real |
| 2:30–2:45 | Second family (Sikh): different officiant, can't see the Patils | Real |
| 2:45–3:00 | Architecture (where AWS fits), tagline, roadmap card clearly marked "planned" | Slide |

---

## 13. Risks and known gaps

- **Amazon Connect:** possibly not usable for Indian numbers in time; new accounts often have outbound limits. Fallback: a labelled simulation.
- **Account limits / credits:** Bedrock model access may be pending; free-plan restrictions are unknown until the gate.
- **Zero-to-thin slack** (~0.5h). The checkpoints exist for this.
- **Language:** Devanagari input works best; romanised Hinglish is less reliable.
- **Shared demo state:** mitigated by Reset demo.
- **Family roles:** not designed yet, so anyone in a family can approve.
- **Guests have no screen** in the submission.
- **Ritual data** is written by us and isn't authoritative; the README will say so.

---

## 14. Repository map

```
shaadi-sutra/                 (folder name kept; project is "Mehfil")
├── docs/
│   ├── HANDOVER.md           ← this file
│   ├── BUILD_PLAN.md         ← strategy, features, UI, schedule, cut lines
│   ├── DECISION_LOG.md       ← every decision (#0–#17), append-only
│   ├── SEATING_SOLVER_SPEC.md← Hero 2: rules, algorithm, tests
│   ├── CLAUDE_CODE_PROTOCOL.md ← how we work
│   ├── FILE_INDEX.md         ← every file, why it exists, what to study
│   └── archive/              ← superseded schedule versions (history)
├── infra/                    ← CDK TypeScript (skeleton only so far)
├── app/                      ← (to be created) React + Vite SPA
└── shared/seating/           ← (to be created) solver + validator + tests
```

---

## 15. Next steps (in order). Updated for Decisions #18–#21

The live, step-by-step resume point is `docs/session-handoff.md`. In short:
1. **Next chat opens with the SESSION START block**, then Phase A1: pre-flight for `/shared/seating/` plus FILE_INDEX entries for each planned file. Confirm the fixture-data approach (synthetic names) and where the generator lives.
2. **A3** independent validator (H1–H7) with unit tests per rule → **A4** solver → **A5** soft-score breakdown → **A6** lexicographic late-RSVP re-solve → **A7** check the validator shares no code with the solver → **Phase A checkpoint:** T1–T17 on their own fixtures, real output reported, no skipped or disabled tests.
3. **Phase B** (3 Lambdas + DynamoDB Local via Docker, run by a Node harness since SAM isn't installed) → checkpoint → Krupa runs `git init` / commit / push.
4. **Krupa, in parallel:** finish AWS CLI + credentials. If ready by the Phase B checkpoint, deploy the backend tonight to reduce risk.
5. **Phase C** venue map UI → click-through checkpoint → backup recording.
6. **Phase D** Sunday 06:30–12:00 → video 14:00–16:00 → submit by 17:00.

---

## 16. Glossary

| Term | Meaning |
|---|---|
| Muhurat | Auspicious time fixed for a ritual |
| Lagna | Astrological time window; shown next to clock times |
| Pheras / Saptapadi | Hindu wedding rounds / seven steps |
| Anand Karaj | Sikh wedding ceremony (led by a Granthi) |
| Nikah | Muslim wedding contract ceremony (Maulvi / Qazi) |
| Dakshina | Offering/fee to the priest (agents never negotiate it) |
| Haldi, Mehndi, Sangeet | Pre-wedding ceremonies |
| Dadi / Dadaji, Mausi / Mausaji | Grandmother / grandfather, mother's sister / her husband |
| HITL | Human-in-the-loop: AI drafts, family approves |
| Saga | A multi-step process with "undo" steps if something is rejected or fails |
| Idempotency key | A unique ID that makes retries safe (no double-sending) |
| CQRS / projection | Writes go to an event log; screens read a summarised copy |
| Hard / soft constraint | Must always hold / preferred and scored |
| MVD | Minimum Viable Demo: the parts that must work |
