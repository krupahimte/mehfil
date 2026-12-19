# Mehfil — Build Plan

**Project:** Mehfil — Event-Sourced Multi-Agent Wedding Orchestrator
**Hackathon:** AWS Winter Hacks 2026 (WeMakeDevs × AWS Builder Center)
**Submission deadline:** Dec 20, 2026, ~18:00 IST
**Builder:** Krupa Himte (solo)
**Target roles:** Full-stack AI engineer, SDE (Amazon fast-track), Applied AI engineer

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

## 1. Idea

**Mehfil — the orchestrator for India's weddings.**
**Tagline:** Voice-First Multi-Agent Wedding Operations Platform.

A **voice-first, multi-agent AI platform** that runs Indian weddings from planning through the wedding day itself. It focuses on what no existing wedding app handles:

1. **Muhurat cascade.** When the auspicious ritual time shifts, 12+ vendor timelines must re-align in seconds. Today this breaks WhatsApp groups.
2. **Family politics constraints.** Dietary separations, incompatible-uncles seating and mobility rules are enforced automatically instead of argued out by aunties (Smart Seating 2.0, G1).
3. **Elder-first, voice-first.** Decision-makers (grandparents, parents) don't use apps. Elders phone a call-in line and talk to Mehfil in their dialect (F2), and get a nightly voice digest (G4). Chat is for younger family.
4. **Agents that act, not just plan.** Specialist agents phone vendors in the vendor's language to get quotes, availability and commitments (F1). The family always approves before anything is committed.
5. **Wedding-day operations.** Day Mode turns the planner into a live operations console with scheduled voice status calls (F3).
6. **Protection and accuracy.** Scam-vendor shield (F4), WhatsApp RSVP plate counts (R1), guest microsite (R2), live budget tracker (R3).
7. **Every tradition.** Ritual library for Hindu, Sikh, Christian, Muslim, Jain and inter-faith weddings (F7), with a ritual item checklist (G3).

**Architecture tagline:** A Family Conductor Agent (Bedrock Agents) delegates to specialist agents: Officiant (role-injected as Pandit / Pastor / Granthi / Maulvi / Jain Munishree), Caterer, Decor, and a Seating Agent: five agents in total. Specialists place phone calls through Amazon Connect (or a labelled in-browser simulation if telephony is blocked; Decision #8). Step Functions coordinates distributed cascades with explicit compensations (Saga pattern). Event-sourced state with CQRS read models. WebSocket realtime UI across three family-member panes.

---

## 2. The problem (why it matters)

- India has **9-11 million weddings per year** (The Quint, Weddingkart data).
- Wedding industry: **₹10 lakh crore** (~$120B).
- Each wedding juggles **30-60 vendors** across 3-5 days of events.
- **Peak season is Nov-Feb** — winter, which satisfies the Winter Hacks "real Indian winter problem" criterion.
- Existing commercial products (Celabe, Weddingkart, Sanskara AI) treat weddings like calendars with AI nudges. **None model muhurat-cascade propagation.** None are voice-first for elders. None enforce family-politics constraints as first-class.

---

## 3. Impact (what we claim and don't claim)

### What Mehfil claims
- Reduces cascade-of-changes time from hours (WhatsApp chaos) to seconds (cascade engine).
- **Replaces hours of vendor phone-chase.** Specialist agents call vendors, extract quote, availability and commitment, and queue them for family approval (F1).
- **Keeps elders participating via voice.** Call-in line (F2), nightly Dadi digest (G4) and Polly readback, all in their language.
- **Protects the family from scam vendors.** New vendors are checked against reported-fraud records before any deposit (F4).
- Improves plate-count accuracy through WhatsApp RSVP with dietary rollup (R1). Indian weddings waste 20–30% of cooked food.
- Stops budget leaks with live committed/projected/remaining tracking per category (R3).
- Prevents avoidable family-politics faux pas through the constraint solver and Smart Seating (G1).
- Creates an audit trail for later disputes ("who approved the Jain thali change?").

### What Mehfil does NOT claim
- Does not replace the wedding planner or family decision-making.
- Does not auto-book vendors or auto-pay. Human-in-the-loop (HITL) always applies to irreversible actions, including commitments made on vendor calls.
- Does not call a vendor without recorded vendor consent (D22).
- Does not declare a vendor a scammer. It shows reported evidence with links and lets the family judge (F4).
- Does not predict wedding success or "best vendor" with hallucinated scores.

---

## 4. Usability goals

1. **Elder usable.** Any family member over 60 can send a voice message in their dialect and hear a response.
2. **Group usable.** Up to 10 family members collaborate concurrently without conflicts.
3. **One-screen status.** The whole wedding's state is visible at a glance for the most senior family member.
4. **Vendor-draft-review-send.** Every outbound to a vendor (email, call outcome, commitment) is drafted by AI, reviewed by family, and acted on only after approval. Never silent auto-dispatch.
5. **Local-first speed.** Chat feels instant, and agent work streams visibly so the user never wonders "is it working?"
6. **Elder call-in flow (F2).** An elder dials the Mehfil number, is recognised by caller ID against the enrolled family, picks or is greeted in their dialect, asks "muhurat confirm?" / "caterer ka kya hua?" in natural speech, and can give verbal commands ("pandit ko call karo dakshina ke baare mein"). Commands go through the same HITL approvals as the app. No app, no password, no typing.
7. **Day-of coordinator calls (F3).** On the wedding day, the designated family coordinator gets a 20-second Polly voice status call every 15 minutes, with one-tap escalation in Day Mode if anything is critical.
8. **Guests need nothing installed (R1/R2).** Guests RSVP by tapping WhatsApp reply buttons, and get a personal no-login microsite link.

---

## 5. Deployment goals

- Deployed to a **public Amplify URL** by Dec 20 14:00 IST (4h submission buffer).
- Backed by production-grade AWS services deployed via **CDK** (TypeScript).
- Zero-downtime deploy capability (Lambda alias traffic shifting).
- Observability from day one (CloudWatch + X-Ray on every path).
- Secrets via Secrets Manager, no credentials in code.
- Cognito-protected; demo accounts seeded for judges.

---

## 6. AWS services used and why (resume stack)

| # | Service | Role |
|---|---|---|
| 1 | **Bedrock Agents** | Family Conductor + specialists (Officiant, Caterer, Decor) + Seating Agent; tool use; multi-agent handoff |
| 2 | **Bedrock Knowledge Base** *(deferred, Decision #16)* | Panchang data + multi-religion ritual library for 6 traditions (F7) + ritual item lists (G3) + state wedding-license rules |
| 3 | **Bedrock Guardrails** | Lock down specialists: no money, no commits without `ask_family` |
| 4 | **OpenSearch Serverless** *(deferred, Decision #16)* | Vector store under Knowledge Base; tradition-metadata filtering |
| 5 | **Step Functions** | Saga orchestrator for muhurat cascade with compensations |
| 6 | **EventBridge** | Wedding event bus; vendor status changes, RSVP replies and commitments fan out |
| 7 | **EventBridge Scheduler** | Deadline reminders; **15-min day-of coordinator calls (F3)**; 21:00 IST elder digest (G4); RSVP "maybe" reminders (R1) |
| 8 | **Lambda** | Compute for projectors, agent tools, cascade logic, API handlers, voice conversation loop, Twilio webhook |
| 9 | **DynamoDB** | Event store, projections, connections, idempotency keys; RSVP, budget, checklist, call-log read models; scam and vetted-vendor catalogs |
| 10 | **API Gateway (REST + WebSocket)** | Client API + realtime push to three-pane UI; Twilio webhook endpoint |
| 11 | **Cognito** | Family auth with family-group isolation |
| 12 | **Amplify Hosting** | Frontend deploy with branch previews; guest microsite (R2) |
| 13 | **Amazon Connect** | Telephony: **outbound vendor calls (F1)**, **inbound elder call-in line (F2)**, **scheduled day-of coordinator calls (F3)**. One instance, three contact flows |
| 14 | **CloudFront** | Edge delivery for per-guest microsite links (R2) |
| 15 | **Comprehend** | Intent + entity extraction from family chat |
| 16 | **Translate** | Mixed Hindi/Marathi/English/dialect normalisation |
| 17 | **Polly Neural** | Elder voice summary readback; voice of the agents on calls (F1/F2/F3); Dadi digest (G4) |
| 18 | **Transcribe** | Voice input in family's language; live call transcription (F1/F2) |
| 19 | **SES** | Vendor email with generated PDF brief; fallback channel when Connect is unavailable (F1) |
| 20 | **SNS** | WhatsApp/SMS via Twilio: RSVP invites (R1), elder digest voice notes (G4). **Twilio mocked by default (Decision #14)** |
| 21 | **CloudWatch + X-Ray** | Observability: metrics, logs, traces |
| 22 | **Secrets Manager** | Third-party API keys (Twilio) |
| 23 | **KMS** | Envelope encryption for wedding data at rest |
| — | **CDK** | IaC in TypeScript (tooling, not counted as a service) |
| — | **(Optional) ECS Fargate** | Hosts Panchang MCP server for Claude Desktop interop |

~~Textract~~ was removed in Decision #5; vendor info now comes from chat or F1 call transcripts.

**Planned: 23 AWS services (rows 1–23), deployed via CDK; 24 with the optional Fargate MCP server.**

> **Counting rule (Decision #8):** the README and resume count **only services actually implemented and deployed**, recounted from the deployed stack in Phase 10. Services used only by stretch features (e.g. CloudFront for R2, EventBridge Scheduler for F3/G4, Comprehend, SNS while Twilio is mocked, Amazon Connect if F1 runs as a simulation) are not counted unless they ship.

---

## 7. System design concepts baked in

Six distributed-systems patterns, each with its own home in the code:

1. **Event sourcing + CQRS** — `events` table is append-only; `wedding_state` is a projection rebuilt by a projector Lambda.
2. **Saga pattern** — Step Functions orchestrates muhurat cascade with explicit compensations (`UndoCatererBrief`, `RevertVendorStatus`).
3. **Idempotency keys** — every outbound vendor action carries a UUID; DynamoDB dedupe table prevents replays from double-sending.
4. **Optimistic concurrency** — DynamoDB conditional writes on `version` attribute for the wedding doc; client reconciles on 409.
5. **WebSocket presence tracking** — connections DynamoDB table with TTL; fan-out per-wedding, per-user.
6. **Observability** — structured JSON logs with trace IDs; CloudWatch dashboard with p50/p95/p99 cascade latency, LLM token spend per wedding, DLQ depth.

All six are called out in the README and in the demo video.

---

## 8. Feature set — must / should / nice

### P0 — Must ship

> **Tiering (Decision #16, replacing #8):** two hero flows. **Hero 1, orchestration:** core items 1–8, 10, plus F1 and F7 (as data). **Hero 2, Winter Seating Solver:** item 9 (upgraded, below). **Deferred:** G1's three-layout proposals, R1's WhatsApp flow, OpenSearch. **Stretch:** F2, F3, F4, G3, G4, R1, R2, R3. Minimum Viable Demo is defined in §10.

Core platform:
1. Cognito auth + wedding creation flow (includes tradition picker, F7)
2. Three-pane UI shell (chat / canvas / agent-activity)
3. Family chat with WebSocket realtime, multilingual input via Translate
4. Family Conductor + 3 specialist agents (**Officiant** [Pandit role, generalised per F7], Caterer, Decor) with real tool calls
5. Event-sourced DynamoDB (events table + projector + projection table)
6. **Muhurat cascade demo**: shift muhurat 40 min → Step Functions Saga fires → 3 vendor timelines re-align live on screen (static CSS sequential pulse)
7. Idempotency keys on vendor dispatch
8. Vendor comms draft-review-send with SES + generated PDF brief (also the F1 fallback channel)
9. **Winter Seating Solver** `HERO 2` (official Winter Hacks idea "Shaadi Seating Solver"; full spec in `docs/SEATING_SOLVER_SPEC.md`). Seat 400 guests with hard rules (capacity, wheelchair access and space, incompatible guests apart, households together, pins, grandparents never in the draught) and soft rules (warm tables by priority, uncles not even at neighbouring tables, mobility access, minimal movement). Deterministic greedy + local search, an independent validator, explainable warm-seat trade-offs, and a late-RSVP re-solve that moves as few guests as possible, with approval. Tested against the official problem (T1–T17)
10. Polly Hindi voice summary ("today's status" card plays on demand)
11. Public Amplify URL + 2 seeded demo wedding accounts
12. 3-min demo video uploaded
13. README with architecture diagram + resume bullet

Voice and operations (Decision #5):

14. **F1: Vendor Caller Agent (Amazon Connect).** `HERO 1` (real call only if feasible; otherwise clearly labelled simulation) Officiant, Caterer and Decor agents call vendors in the vendor's language (Hindi / English / Marathi / regional). Each call holds a short conversation and extracts quote, availability and commitment. Calls are transcribed via Transcribe, the commitment is logged to DynamoDB, and a draft-to-approve card is surfaced to the family (HITL, never auto-commits). Falls back to an SES email draft if Connect is unavailable.
15. **F2: Family Call-In Line for Elders.** `STRETCH` A toll-free number (same Connect instance, inbound flow). Mehfil answers in the elder's chosen dialect, authenticates by caller ID against the enrolled family, answers status questions ("muhurat confirm?", "caterer ka kya hua?") and takes verbal commands ("Dadi: pandit ko call karo dakshina ke baare mein"). Uses Transcribe live + Polly Neural + a Bedrock Agent loop.
16. **F3: Day Mode / Live Wedding Co-Host.** `STRETCH` A separate view mode activated on the wedding day: real-time event timeline with Sanskrit lagna names, vendor check-in board, live delay-cascade propagation, and guest arrival rate. An EventBridge Scheduler job (every 15 min) calls the family coordinator via Connect with a 20-second Polly status update. One-tap escalate.
17. **F4: Scam-Vendor Shield.** `STRETCH` A new vendor's name, phone and GST number are checked against a seeded database of **anonymised synthetic** vendor records modelled on publicly reported complaint patterns (Decision #15). Shows **risk indicators with the evidence behind each**, never a "scammer" verdict; real vendors are never publicly labelled as scammers based on complaints, and the agent proposes 3 trusted alternatives from a seeded vetted-vendor catalog. Scam complaints spike Oct–Jan.
18. **F7: Multi-Religion Ritual Library.** `HERO 1, LIGHTWEIGHT` (ritual JSON read by the Officiant tool; KB vector search deferred) The KB covers ritual sequences for 6 traditions: Hindu, Sikh, Christian, Muslim, Jain, inter-faith. The family picks a tradition at onboarding, and the Pandit agent becomes the **Officiant Agent** (role-injected as Pandit / Pastor / Granthi / Maulvi / Jain Munishree). Each tradition has its own ritual item list. Shipped as structured JSON in the KB, not hardcoded.

Guest side (Decision #6):

19. **G1: Smart Seating 2.0.** `DEFERRED` (three-layout proposals deferred by Decision #16; the constraint work lives in item 9) A dedicated **Seating Agent** (agent 5 of 5: Conductor, Officiant, Caterer, Decor, Seating) solves 400-guest layouts from guest profile fields (age, side, language, dietary, mobility, incompatibleWith). It proposes 3 arrangements with different objectives ("balanced sides", "elder-safe", "language-clustered"), each guest with an annoyance-risk score (0–100) and reasons (e.g. "Mausiji seated near speakers: noise sensitivity flagged"). The family picks a base layout, then drags to override.
20. **G3: Ritual Item Checklist.** `STRETCH` For each ritual (Haldi, Mehndi, Pheras, Saptapadi, Sindoor Daan, plus tradition-specific rituals from F7), a Lambda queries the KB and generates a structured item list with quantities, timings and an assignee field. The family assigns each item to a person or vendor, and DynamoDB tracks pending / procured / delivered. The dashboard warns on items still pending < 24h before the ritual.
21. **G4: Elder Digest (Dadi Report).** `STRETCH` EventBridge Scheduler fires at 21:00 IST daily for each enrolled elder. A Lambda reads the wedding_state projection and turns it into a 45-second summary in the elder's dialect via Polly, delivered as a WhatsApp voice note (SNS → Twilio, mocked by default) or an in-app voice card. Content: "today confirmed", "tomorrow decisions needed", one line from each specialist agent.

Real problems (Decision #7):

22. **R1: WhatsApp RSVP Flow.** `STRETCH` (deferred by Decision #16; an "Add late RSVP" form in the Seating tab drives the re-solve instead) Each guest gets a personalised WhatsApp invite via SNS → Twilio (**mocked by default, clearly labelled; Decision #14**) with 3 reply buttons: Yes coming / Maybe / Can't make it. "Yes" starts a short flow to capture dietary needs and +1. "Maybe" sets an auto-reminder for a chosen date. Replies arrive via Twilio webhook → Lambda → DynamoDB → projection, which pushes live counts to the family dashboard: per event Confirmed / Pending / Declined, with a dietary rollup (Jain / Vegan / etc.). The numbers feed the F1 vendor-caller brief automatically.
23. **R2: Guest Info Microsite.** `STRETCH` Each invite includes a personalised short URL to a lightweight mobile page: the guest's name, RSVP status, event-by-event schedule in their timezone, venue + Google Maps directions, dress code per event, emergency contact, and an "I'm lost" button that pings the family coordinator. Served from Amplify + CloudFront with per-guest signed URLs (no login; one URL = one guest).
24. **R3: Live Budget Tracker.** `STRETCH` Every vendor commitment logged by F1 writes to a budget projection. The family sets an overall budget at onboarding plus optional per-category caps (venue, catering, decor, pandit, photo, logistics, misc). The dashboard shows Committed / Projected / Remaining per category, an overall burn-rate chart, and alerts when a commitment pushes any category > 10% over. Bedrock writes the explanation, e.g. "catering is 18% over because the Jain separate-kitchen surcharge from the caterer call wasn't in the original quote."

### P1 — Should ship (if ahead)
- Constraint hints on seating chart (now largely covered by G1's incompatibleWith + risk scores)
- CloudWatch dashboard with 6 panels
- 15-case eval harness (cascade correctness + constraint satisfaction)
- Transcribe voice input in the chat box (Transcribe itself is already used by F1/F2)
- One MCP server (Panchang/Muhurat) on ECS Fargate + Claude Desktop clip in demo

### CUT (removed from scope, Decision #5)
- ~~Framer Motion cascade animation~~ → replaced by a static CSS sequential-pulse version
- ~~Photographer specialist agent~~
- ~~Logistics specialist agent~~
- ~~Textract vendor-quote PDF ingest~~ → vendor info entered via chat or the F1 call transcript

### P2 — Nice-to-have (cut without regret)
- Mehndi artist agent
- ~~Pinpoint RSVP campaign~~ (superseded by R1 WhatsApp RSVP)
- QuickSight embedded analytics
- Guest photo memories page
- Vendor rating learning loop

---

## 9. UI — how to win the "Design" rubric

### Three-pane layout (Linear/Notion-inspired)
- **Left pane (40%):** Family Chat (WhatsApp aesthetic)
- **Center pane (40%):** Active Canvas. **Submission UI (Decision #16): 3 tabs**
  1. **Plan**: timeline with lagna names, vendor cards with status, approval cards (cascade, vendor commitments), the "Aaj ka status" voice card
  2. **Seating**: Winter Seating Solver venue map, as specified in `docs/SEATING_SOLVER_SPEC.md` §10: zones (warm / standard / draught), ♿ slots, "Solve seating", trade-off panel, rule checklist H1–H7, drag with live validation, "Add late RSVP" → diff → approve
  3. **History**: the event log as an audit trail ("Papa approved the 40-min shift at 19:42")
  - *Full-product tabs (later):* Constraints, Day Mode (F3), Ritual Checklist (G3), RSVP (R1), Budget (R3)
- **Landing page** (public, before sign-in): "Mehfil: the orchestrator for India's weddings", 3-line pitch, demo credentials on screen, "Sign in to demo", and a first-run hint card after sign-in ("Try: *muhurat 40 minute aage*", "Try: Solve seating → Add late RSVP")
- **Reset demo** button in the header (restores the seeded wedding for the signed-in demo account)
- **Right pane (20%):** Agent Activity Feed (token-by-token streaming, Cursor-style)

### Day Mode: full-screen takeover on the wedding day
On the wedding date (or when the family toggles it on), Day Mode takes over the whole screen as a live operations console, because nobody chats during the pheras:
- A large "now / next" ritual strip with clock time **and Sanskrit lagna name**
- Vendor check-in board (arrived / en route / late), with live delay-cascade propagation if anything slips
- Guest arrival rate (from R1/R2 check-ins)
- Next scheduled coordinator status call countdown (every 15 min via Connect)
- A big **Escalate** button that alerts the coordinator immediately
- Exit returns to the three-pane planner

### Elder Digest (G4): no screen of its own
G4 is voice only. In the app it shows as a small **listening indicator** in the header (e.g. "Dadi's 21:00 digest: delivered ✓ / played ▶"), so younger family can see the elders are in the loop.

### Guest microsite template (R2)
A separate, lightweight mobile page (no app shell, no login). It shows the guest's name, RSVP status with change buttons, a per-event schedule in the guest's timezone, a venue card with a Google Maps directions link, dress code per event, the emergency contact, and a prominent **"I'm lost"** button. Same palette, optimised for low-end Android over 4G.

### Visual language — Indian-wedding specific
- **Palette:** marigold (`#F7B32B`) + maroon (`#8B1A1A`) + sandstone (`#F4ECD8`) + warm white
- **Typography:** Fraunces (serif, headings) + Inter (sans, body)
- **Dividers:** subtle mehndi SVG motifs
- **Icons:** temple-arch icon for agent messages; family-role avatars (Papa, Mama, Dadi, Bhai)
- **Muhurat times:** always show the Sanskrit lagna name next to the clock time
- **Vendor cards:** colored-circle avatar with initials, status pill
- **Tagline on every demo surface:** "Mehfil — the orchestrator for India's weddings"

### The cascade animation — the winning demo moment (static CSS version)
Framer Motion was cut (Decision #5). The same sequence is done with CSS keyframes and staggered `animation-delay`:
- Officiant card pulses once (0.3s)
- Arrow highlights from Officiant to Caterer (0.4s)
- Caterer card updates with new setup time + pulses (0.3s)
- Arrow to Decor (0.4s), Decor updates + pulses (0.3s)
- Agent activity pane streams each step's thought
- Total: ~3 seconds of visual flow

### Tech
- **React + Vite + TypeScript SPA** with React Router, on Amplify Hosting static mode (Decision #13; supersedes Next.js 15 / Vercel AI SDK, since streaming arrives over our API Gateway WebSocket)
- Tailwind v4 + shadcn/ui (Decision #9)
- CSS keyframes for the cascade (Framer Motion cut)
- Recharts for timeline Gantt and budget burn-rate
- react-grid-layout for seating drag-drop
- Zustand for local state, TanStack Query for server state

---

## 10. Execution schedule — two hero flows (Decision #16)

Written 2026-12-19 12:15 IST, **29h45m before submission**. Previous versions: `docs/archive/BUILD_PLAN_section10_rev1.md`, `docs/archive/BUILD_PLAN_section10_rev2.md`.

### Minimum Viable Demo (MVD): if any of these fail, nothing else matters
1. **Landing page** with the pitch and demo credentials. A judge can sign in without help.
2. **Family isolation, proven.** Demo account B gets 403 on wedding A (smoke test).
3. **Hero 1, orchestration:** Hindi/Marathi/English chat → Conductor → "shift muhurat 40 min" → Step Functions saga re-times Officiant / Caterer / Decor → a vendor commitment via call (**real only if CP0 passes; otherwise a clearly labelled simulation**) → family approves → event logged → Hindi voice update (Polly).
4. **Hero 2, Winter Seating Solver** (`docs/SEATING_SOLVER_SPEC.md`): solve OFFICIAL-400 with 0 hard violations, a trade-off panel for warm-seat contention, live validation while dragging, and a late-RSVP re-solve with a minimal-movement diff and approval. All of T1–T17 run, and the README reports the actual pass count.
5. **Reset demo** button; **cost protections** in place.
6. F7 tradition-aware Officiant (ritual JSON, 6 traditions seeded).
7. Demo video + README.

### Time required (estimates in focused hours, including deploy and debug cycles)
| Area | Item | Hours |
|---|---|---|
| **Orchestration** | O0 scaffold `/app` (Vite, Tailwind v4, shadcn, Router) | 0.75 |
| | O1 feasibility gate (services in us-east-1, Connect test, Bedrock access, `cdk bootstrap`) | 0.5 |
| | O2 foundation: Cognito, tables (incl. seating tables), memberships + helper, REST + authorizer, create/get wedding, first Amplify deploy | 2.25 |
| | O3 chat: WebSocket + membership authorizer + fan-out, Translate in and back, Conductor agent, activity feed | 2.5 |
| | O4 F7 ritual JSON + Officiant role injection | 0.5 |
| | O5 cascade: offset solver, Step Functions saga (approve / reject + compensation-lite), lite event log, idempotency, History list, CSS pulse | 2.75 |
| | O6 F1 call, labelled simulation: AI vendor persona, transcript, extraction, commitment approval | 1.25 |
| | O7 Polly Hindi status update | 0.5 |
| | *Subtotal* | *11.0* |
| **Seating** | S1 solver core + validator + fixture generator + T1–T10, T15–T17 | 2.75 |
| | S2 venue map UI: zones, ♿, solve, trade-off panel, drag with live validation | 2.0 |
| | S3 late-RSVP re-solve + diff / approve + T11–T14 | 1.25 |
| | S4 seating API Lambda + persistence + events | 0.5 |
| | *Subtotal* | *6.5* |
| **Product shell** | Landing page + demo credentials | 0.5 |
| | 3-tab layout + theme (palette, fonts) | 0.5 |
| | Reset demo + seed data (2 accounts, OFFICIAL-400 as the demo wedding) | 0.75 |
| | Cost protections (API throttling, per-user Bedrock limit, AWS Budget alarm, real calls off for public) | 0.5 |
| | *Subtotal* | *2.25* |
| **Finish** | Hardening: smoke on public URL incl. 403, X-Ray, service recount | 1.0 |
| | README | 0.75 |
| | Video script (0.25) + insurance recordings at milestones (0.5) | 0.75 |
| | *Subtotal* | *2.5* |
| **Total** | | **22.25** |

**Available**, single stream, before the video block (13:30): 12:30–01:00 and 06:30–13:30, minus 5.5h sleep and 1h meals = **18.5h**. **Deficit: 3.75h.**

### Closing the gap (requires DECISION #17)
| Option | Hours gained | Cost |
|---|---|---|
| a) Run S1 (solver core + tests; pure TS, no AWS) in a **parallel Claude session** while the main session does O0–O2 | 2.75 off the critical path | Krupa reviews two streams; S1 lands in `/shared/seating` only, and that session runs no git commands |
| b) Start the final video at 14:00 instead of 13:30 | 0.5 | 2h to record and edit; insurance clips reduce the risk |
| c) D6 = role injection (one Conductor agent, specialist roles injected) instead of separate Converse specialists | 0.5 | Weaker "multi-agent" claim |
| d) WebSocket → 1-second polling for chat and feed | 1.0 | No realtime/WebSocket claim; looks the same on video |
| e) Sleep 4.5h instead of 5.5h | 1.0 | Not recommended |

With **a + b + c**: 19.0h of main-stream work for 19.0h available. **Zero slack**, so the checkpoints in §11 do the rest. Adding d gives ~1h slack.

### Proposed schedule (assumes a + b + c; final once #17 is decided)
| Time (IST) | Main session | Parallel session | Depends on |
|---|---|---|---|
| Dec 19 12:30–13:15 | O0 scaffold `/app` | S1 solver + validator + tests | D12, D28 |
| 13:15–13:45 | O1 feasibility gate (**if creds not ready: swap with landing page**) | S1 | AWS creds |
| 13:45–16:00 | O2 foundation + first deploy (**Krupa's commit + push**) | S1 → done ~15:15; Krupa reviews S1 | D4, D26 |
| 16:00–18:30 | O3 chat + Conductor | (idle) | O2, D6 |
| 18:30–19:00 | Dinner | | |
| 19:00–19:30 | O4 F7 ritual data | | O3 |
| 19:30–21:45 | O5 cascade (role-injected specialists) | | O3, O4 |
| 21:45–22:00 | Video script draft | | |
| 22:00–22:30 | S4 seating API + persistence | | S1 reviewed, O2 |
| 22:30–00:30 | S2 venue map UI | | S4 |
| 00:30–01:00 | Insurance recording: cascade + solver | | |
| 01:00–06:30 | **Sleep** | | |
| Dec 20 06:30–07:45 | S3 late-RSVP re-solve + diff UI | | S2 |
| 07:45–08:15 | Breakfast | | |
| 08:15–09:30 | O6 F1 call (labelled simulation; real only if CP0 passed and time allows) | | O5, CP0 |
| 09:30–10:00 | O7 Polly Hindi update | | O5 |
| 10:00–11:00 | Landing page + cost protections | | O2 |
| 11:00–11:45 | Reset demo + seed data | | S3, O5 |
| 11:45–12:15 | Theme polish | | |
| **12:15** | **FREEZE: bug fixes only** | | |
| 12:15–13:15 | Hardening + smoke + recount | | |
| 13:15–14:00 | README | | |
| 14:00–16:00 | Demo video (final record + edit) | | |
| 16:00–18:00 | Submit by 17:00; 1h buffer | | |

These estimates assume the usual deploy and debug cycles. If a phase finishes early, the spare time goes to slack first and stretch second.

---

## 11. Cut lines (if behind): orchestration is cut first; the seating solver is never traded away (Decision #16)

**Already cut / deferred:** Framer Motion (→ CSS pulse), Photographer + Logistics agents, Textract (Decision #5); OpenSearch Serverless / KB vector search, G1 three-layout proposals, R1 WhatsApp flow (Decision #16).
**Stretch (only after both heroes are tested end-to-end):** F2, F3, F4, G3, G4, R1, R2, R3, vendor PDF brief, Comprehend, Transcribe mic in chat, real Connect call upgrade, MCP, CloudWatch dashboard.

At each checkpoint Claude Code reports status. Any cut is applied **only after Krupa confirms**, and is logged as a recovery decision.

| Checkpoint | Time (IST) | If not done | Cut applied (orchestration first) |
|---|---|---|---|
| CP0 | Dec 19 13:45 | Connect blocked / Bedrock blocked | F1 = labelled simulation (default anyway); Bedrock Agents blocked → Converse-API conductor |
| CP1 | 16:00 | Foundation not on public URL | Build locally; manual zip deploy later. Isolation test stays mandatory |
| CP1-S | ~15:15 | S1 tests failing | Parallel session keeps fixing S1; main stream doesn't start S4 until S1 is green |
| CP2 | 18:30 | Chat + Conductor not working | WebSocket → polling (option d); drop the Translate reply-back |
| CP3 | 21:45 | Cascade not working | Drop the compensation branch (approve path only); F7 Officiant roles → single Pandit |
| CP4 | 00:30 | Venue map not done | Continue at 06:30; **F1 shrinks to a scripted, labelled transcript** to protect S3 |
| CP5 | 01:00 | Anything | Stop and sleep. Write `docs/session-handoff.md` |
| CP6 | Dec 20 07:45 | Late-RSVP re-solve not done | Keep working on S3; O6/O7 time shrinks (never the other way round) |
| CP7 | 10:00 | F1 / Polly not done | F1 scripted labelled transcript; Polly kept (5-minute version: fixed status text) |
| FREEZE | 12:15 | — | Bug fixes only |
| CP8 | 14:00 | — | Video recording starts regardless |

**Never cut:** Winter Seating Solver (S1–S4: solver, validator, tests, venue map, late-RSVP re-solve), public URL + landing + demo credentials, family isolation, reset demo, cost protections, muhurat cascade with approval + event log, one vendor commitment (real or labelled simulation), Hindi voice update, demo video, README.

---

## 12. Data model — DynamoDB tables

### `events` (event store, append-only)
- PK: `weddingId`
- SK: `timestamp#seqNum`
- Attributes: `actor` (family role or agentId), `eventType`, `payload` (JSON), `traceId`
- TTL: none (keep forever for audit)

### `wedding_state` (CQRS projection)
- PK: `weddingId`
- SK: `entityType#entityId` (e.g., `event#mehndi`, `vendor#caterer01`, `guest#g0231`)
- Attributes: current state, `version` (for OCC)

### `connections` (WebSocket presence)
- PK: `connectionId`
- Attributes: `weddingId`, `userId`, `connectedAt`, TTL (24h)
- GSI: `weddingId` → list all connections for a wedding (fan-out)

### `idempotency_keys` (dedupe)
- PK: `idempotencyKey`
- Attributes: `result`, TTL (24h)

### `chat_messages` (read model for chat pane)
- PK: `weddingId`
- SK: `timestamp`
- Attributes: `sender`, `text`, `lang`, `attachments`

### `vendors` (read model for vendor cards)
- PK: `weddingId`
- SK: `vendorId`
- Attributes: `type`, `name`, `phone`, `status`, `confirmedAt`, `briefS3Key`, `version`

### Planned additional tables (Decisions #5–#7, final shape decided under D4)
- `memberships`: userSub ↔ weddingId ↔ role (family isolation, Decision #11)
- `venue_tables`, `guests`, `seating_plans`: Winter Seating Solver (Decision #16; shapes in `docs/SEATING_SOLVER_SPEC.md` §1.4)
- `rsvps`: per guest per event: status, dietary, plusOnes, reminderAt (R1)
- `guest_links`: per-guest microsite token → guestId, weddingId (R2)
- `budget`: per category: cap, committed, projected (R3)
- `ritual_items`: per ritual item: quantity, timing, assignee, status (G3)
- `call_logs`: per call: vendorId, transcript S3 key, extracted quote/availability/commitment, consent flag (F1/F2/F3)
- `scam_vendors` / `vetted_vendors`: seeded catalogs (F4)

---

## 13. Agent system prompts (summary — full prompts in `/prompts/`)

### Family Conductor
Role: coordinate wedding; delegate to specialists; enforce constraints; HITL for irreversibles.
Tools: `dispatch`, `cascade`, `check_constraint`, `ask_family`.
Never: invent vendor data; commit on behalf of family without `ask_family`; drop a muhurat for convenience.

### Vendor Specialist (Officiant [Pandit / Pastor / Granthi / Maulvi / Jain Munishree per tradition], Caterer, Decor)
Role: handle vendor-type-specific tasks; never speak to family directly; report to Conductor in structured JSON.
Tools: `draft_vendor_message`, `lookup_muhurat` (calls Panchang KB), `list_items_needed`, `propose_reschedule`, `log_commitment`.
Guardrails: cannot send money, cannot commit on behalf of family, cannot negotiate dakshina. On phone calls (F1): introduces itself as an AI assistant calling for the family, only calls vendors with recorded consent (D22), and logs any commitment as a draft for family approval.

### Seating Agent (G1): agent 5 of 5
Role: produce 3 seating proposals (balanced sides / elder-safe / language-clustered) from guest profiles; score each guest's annoyance risk 0–100 with reasons.
Tools: `load_guests`, `propose_layout`, `score_layout`.
Never: overrides a family drag-override; reveals the incompatibleWith reasons to guests.

---

## 14. Demo video script (3 min, scene by scene)

Full script in `/docs/DEMO_SCRIPT.md` (written in Phase "video script draft"). Headline beats (Decision #16):
- 0:00–0:15: Hook: a winter wedding, 400 guests, a muhurat that just moved, WhatsApp chaos
- 0:15–0:25: Landing page → sign in as the Patil family
- 0:25–1:25: **Hero 1:** Hindi message → Conductor → cascade re-times vendors → vendor commitment call (real or labelled simulation) → approve → Hindi voice update
- 1:25–2:30: **Hero 2:** Solve 400 guests → trade-off panel (warm seats vs demand, nobody needing warmth in the draught, ♿ space, uncles apart) → drag an uncle next to the other and it turns red → late RSVP (Mehta family with a wheelchair) → "3 guests moved, here's why" → approve → test results on screen (0 hard violations, T1–T17)
- 2:30–2:45: Second family (Sikh) shows isolation and a tradition-aware officiant
- 2:45–3:00: Architecture (where AWS fits) + tagline + honest roadmap card

---

## 15. Resume line this produces

> **Rule (Decision #8):** the final line is written in Phase 11 from what actually shipped. Service count = services in the deployed stack. Clauses for stretch features are added only if those features ship and are demoed.

**Demo-path draft:**
> **Mehfil — Voice-First Multi-Agent Wedding Operations Platform** (AWS Winter Hacks 2026)
> Built a five-agent Bedrock orchestrator (Family Conductor + Officiant, Caterer, Decor and Seating specialists) where specialist agents phone vendors in Hindi/English/Marathi to collect quotes and log commitments behind human-in-the-loop approval *[say "voice-call simulation" if Connect isn't used]*. Step Functions Saga coordinates muhurat-shift cascades with explicit compensations; event-sourced wedding state with CQRS projections; idempotent vendor dispatch; membership-enforced family-level data isolation across REST and WebSocket. Multi-religion ritual library (Hindu, Sikh, Christian, Muslim, Jain, inter-faith). Deterministic winter seating solver for 400 guests (warm-table priority, wheelchair space, incompatible guests, households) with an independent validator, explainable trade-offs and minimal-movement re-optimisation for late RSVPs, verified by a 17-case test suite against the official problem. *[N]* AWS services deployed via CDK. 15-case eval harness measuring cascade correctness.

**Add only if shipped:** elder toll-free call-in line (F2) · Day Mode with scheduled coordinator voice calls (F3) · scam-vendor risk shield (F4) · nightly elder voice digest (G4) · live budget tracker (R3) · guest microsite (R2).

<details><summary>Previous resume line (Decision #5), kept for history</summary>

> Built a Bedrock-Agents orchestrator (Family Conductor + 3 vendor specialists) with Amazon Connect integration — specialist agents voice-call vendors in regional languages (Hindi/English/Marathi) to negotiate quotes and log commitments with human-in-the-loop approval. Elders call a toll-free line and speak with the system in their dialect. Step Functions Saga coordinates muhurat-shift cascades across 6 services with explicit compensations. Event-sourced wedding state with CQRS projections. Scam-vendor shield cross-references new additions against a reported-fraud database. Day Mode activates on wedding day — live operations view with scheduled voice-call status updates to the family coordinator every 15 minutes. Multi-religion ritual library supports Hindu, Sikh, Christian, Muslim, Jain, inter-faith traditions. 23 AWS services deployed via CDK. 15-case eval harness measuring cascade correctness.
</details>

---

## 16. Success criteria (for yourself)

1. Deployed URL reachable by Dec 20 14:00 IST
2. Judges can sign in with demo account and trigger a muhurat cascade
3. Demo video uploaded and under 3:10
4. Submission form filled by Dec 20 17:00
5. All P0 must-ship features working end-to-end (or explicitly cut per Section 11 with a logged decision)
6. CloudWatch dashboard reachable and showing real data
7. README has architecture diagram + 6 system-design concepts called out
8. At least 1 MCP server shipped (bonus)

---

## 17. What NOT to do

- Do not re-scope on Day 3. Features are locked by end of Block 2.
- Do not add a new AWS service after Block 5 unless it's the cheapest way to fix a bug.
- Do not optimise what isn't broken (premature caching, premature indexes).
- Do not polish the UI further after Block 6 — judges reward working over beautiful-but-broken.
- Do not spend more than 15 min on any single bug without asking for help here.
- Do not skip the eval harness — it's what moves you from "toy" to "product" in the README.
