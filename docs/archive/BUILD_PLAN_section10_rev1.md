# Archived — BUILD_PLAN §10, revision 1 (Decisions #5–#7)

> Superseded by DECISION #8 on 2026-12-19 ~11:50 IST. Kept for history; see docs/BUILD_PLAN.md §10 for the live schedule.

## (archived) 10. 36-hour build plan (Dec 19 10:30 → Dec 20 18:00 IST), revised for Decisions #5–#7

Blocks keep their original clock windows. Each block lists its work with hour estimates; new features are tagged **[F#]**, **[G#]**, **[R#]**.

### Capacity check (honest arithmetic, written 2026-12-19 ~11:45 IST)
| Block | Window | Clock hours | Work assigned | Over by |
|---|---|---|---|---|
| 2 | Dec 19 14:00–18:00 | 4 | 5.5 | +1.5 |
| 3 | Dec 19 18:00–22:00 | 4 | 7 | +3 |
| 4 | Dec 19 22:00–01:00 | 3 | 11 | +8 |
| 5 | Dec 20 06:30–10:30 | 4 | 9 (+1.5 optional MCP) | +5 |
| **Total** | | **15** | **32.5** | **+17.5** |

The original Block 2–5 work (~14.5h after cutting Framer Motion) plus the new features (~19.5h: F 10h, G 4.5h, R 5h) is about 32.5h against 15h of clock time. Skipping all sleep adds 5.5h and still leaves ~12h uncovered. Block 1 is also running late (blocked on AWS credentials and open decisions). **A priority order inside P0 (demo path vs. stretch) must be agreed before Block 2 starts.** Until then, Section 11's cut order applies.

### Block 1 — Dec 19 10:30–14:00 (3.5h) — Scaffold + KB seeding
**Goal:** Deployable "hello world" with auth working.
**Steps:**
- Create the frontend app + CDK infra skeleton
- CDK stack 1: Cognito user pool + API Gateway (REST + WS) + DynamoDB tables (events, projections, connections, idempotency, chat)
- CDK stack 2: Bedrock Agent (empty), S3 for KB docs, OpenSearch Serverless collection
- Upload Panchang data + ritual summary docs to S3 → trigger Bedrock Knowledge Base ingestion
- Deploy once. Test: sign up a user, sign in, hit a REST endpoint.

**Validation:** Fresh browser tab → sign up → authenticated API call succeeds.

### Block 2 — Dec 19 14:00–18:00 (4h clock / 5.5h work) — Chat + Conductor + ritual KB
**Goal:** User sends a message, Conductor responds; KB knows all 6 traditions.
**Steps:**
- (4h, original) Three-pane UI shell; Family Chat with WebSocket; WS connect Lambda → connections table; chat message Lambda → Translate → Family Conductor Bedrock Agent → push to all WS connections for the wedding; Conductor system prompt + 4 tool schemas (dispatch, cascade, check_constraint, ask_family) returning stubs
- **[F7] (1h)** Multi-religion ritual library: structured JSON ritual sequences for Hindu, Sikh, Christian, Muslim, Jain, inter-faith with `tradition` metadata → S3 → KB ingestion (structure per D25); tradition picker in onboarding; Pandit role generalised to Officiant (role injection per tradition)
- **[G3 part 1] (0.5h)** Per-ritual item JSON (item, quantity, timing offset) seeded alongside the F7 docs

**Validation:** Type "Hi" in Marathi → Conductor responds within 3 sec. Onboard as a Sikh family → Officiant answers as Granthi with the Anand Karaj sequence.

### Block 3 — Dec 19 18:00–22:00 (4h clock / 7h work) — Specialists + Cascade + Vendor Caller
**Goal:** Muhurat shift triggers a visible cascade; a specialist agent phones a test number.
**Steps:**
- (4h, original) Officiant, Caterer, Decor specialists (separate agents or one agent with role injection, D6); agent-activity pane streaming via WebSocket; Step Functions cascade `ComputeAffectedVendors` → `ParallelDispatch` → `AskFamilyForApproval` → `OnApprove: ExecuteDispatch | OnReject: Compensate`; deterministic constraint solver Lambda; Conductor `cascade` tool wired to Step Functions; event sourcing + projector; idempotency key on every dispatch
- **[F1] (3h)** Vendor Caller Agent: Connect instance + outbound contact flow; conversational loop (Transcribe → Bedrock specialist → Polly; architecture per D20, voice per D21); extract quote / availability / commitment → DynamoDB; draft-to-approve commitment card (HITL); vendor-consent gate (D22); transcript/recording policy (D23); SES draft fallback if Connect is unavailable

**Validation:** Chat "shift muhurat 40 min" → within 5 sec, 3 vendor cards update and 4 agent thoughts stream. Caterer agent calls a test phone (Krupa's own) in Hindi → transcript appears → commitment card waits for approval.

### Block 4 — Dec 19 22:00–01:00 Dec 20 (3h clock / 11h work) — Polish + Seating 2.0 + Call-in + RSVP + Microsite
**Goal:** Looks like a product; elders can call in; guests can RSVP.
**Steps:**
- (2.5h, original minus Framer) Marigold/maroon palette, Fraunces + Inter, mehndi dividers; 400-guest seating chart (40 tables × 10 seats) with drag-drop; static CSS sequential-pulse cascade
- **[F2] (3h)** Family Call-In Line: inbound flow on the same Connect instance; caller-ID auth against enrolled family; dialect selection; Q&A over wedding_state; verbal commands routed to the Conductor (HITL for irreversible actions)
- **[G1] (2h)** Smart Seating 2.0: Seating Agent; guest profile fields; 3 proposals (balanced sides / elder-safe / language-clustered); per-guest annoyance-risk score with reasons; "Propose layout" button; drag to override
- **[R1] (2h)** WhatsApp RSVP: invite send (SNS → Twilio) with 3 reply buttons; Twilio webhook → Lambda → DynamoDB → projection → live RSVP tab; dietary + +1 capture; "Maybe" reminder via EventBridge Scheduler; counts feed the F1 caterer brief
- **[R2] (1.5h)** Guest microsite: per-guest tokenised short URL; mobile template (schedule in guest timezone, Maps link, dress code, "I'm lost" → coordinator alert); Amplify + CloudFront delivery
- **Connect go/no-go checkpoint at block end.** If F1/F2 telephony isn't working, switch to the Section 11 fallback.

**Validation:** Open the deployed URL on a phone → design looks intentional. Call the elder line from an enrolled number → hear a status answer. Reply "Yes" to a test WhatsApp invite → RSVP tab count increments live.
**Sleep: 01:00–06:30 (5.5h).**

### Block 5 — Dec 20 06:30–10:30 (4h clock / 9h work, + 1.5h optional MCP) — Voice + Day Mode + Shield + Checklist + Digest + Budget
**Goal:** Polly voice summary works; vendor emails have PDF briefs; day-of and guest-side features live.
**Steps:**
- (2.5h, original) Polly Neural Hindi "today's status" summary; Transcribe mic input in chat; vendor PDF brief (pdfkit → S3 → link in SES email); SES draft-review-send flow; SNS → Twilio
- **[F3] (2h)** Day Mode: full-screen live ops view (now/next ritual with lagna, vendor check-in board, delay cascade, guest arrival rate, escalate); EventBridge Scheduler every 15 min → Lambda → Connect outbound 20-sec Polly status call to coordinator
- **[F4] (1h)** Scam-Vendor Shield: seeded scam CSV (source per D24) + vetted-vendor catalog in DynamoDB; on vendor add, match name / phone / GST; red-flag badge with evidence links; agent proposes 3 vetted alternatives
- **[G3 part 2] (1h)** Ritual Checklist tab: KB-generated item lists per ritual; assign to person/vendor; pending / procured / delivered tracking; < 24h warning
- **[G4] (1h)** Elder Digest: EventBridge Scheduler 21:00 IST per elder → Lambda reads wedding_state → 45-sec dialect summary via Polly (reuses the status-summary pipeline) → WhatsApp voice note or in-app voice card; header listening indicator
- **[R3] (1.5h)** Live Budget Tracker: budget + category caps at onboarding; F1 commitments → budget projection; Committed / Projected / Remaining per category; burn-rate chart; >10%-over alert with Bedrock explanation
- *(Optional, 1.5h)* Panchang MCP server on ECS Fargate (`get_muhurat`, `list_lagna_windows`)

**Validation:** Hit "voice summary" → hear a 30-sec Hindi summary. Vendor send → draft → approve → SES email sent. Add a seeded scam vendor → red flag + 3 alternatives. Toggle Day Mode → coordinator phone receives a status call. Log a commitment → Budget tab updates.

### Block 6 — Dec 20 10:30–13:30 (3h) — Observability + eval + README
**Goal:** Production-grade polish + numbers to brag about.
**Steps:**
- CloudWatch dashboard: agent calls/min, cascade p50/p95/p99 latency, KB retrieval hit rate, LLM spend per wedding, DLQ depth, WS connection count
- X-Ray enabled on all Lambdas
- 15-scenario eval harness (CSV): muhurat shifts of various deltas, constraint-check inputs, expected vs actual
- README with architecture diagram (draw.io or excalidraw), 6 system-design concepts called out
- Resume line in README

**Validation:** Dashboard shows real traffic from the load-test script. Eval harness reports 13/15 pass.

### Block 7 — Dec 20 13:30–16:00 (2.5h) — Demo video
**Goal:** A 3-min video that wins.
**Steps:**
- Script read: hook → problem reframe → muhurat cascade live → agent calls a vendor → elder calls in → seating + constraints → Day Mode closer → tagline
- Record via OBS or Loom
- Add captions, intro/outro cards (Canva or CapCut)
- Upload to YouTube unlisted

**Validation:** Watch the video with fresh eyes. Does the cascade moment land?

### Block 8 — Dec 20 16:00–18:00 (2h) — Submit + buffer
**Goal:** Submitted with buffer.
**Steps:**
- Submission form: title, description, repo URL, demo URL, video URL
- Final smoke test from a fresh browser
- Submit by 17:00; 1h safety buffer for last-minute fixes
- Post on LinkedIn + Twitter with the project link

