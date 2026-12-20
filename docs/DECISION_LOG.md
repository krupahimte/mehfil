# Decision Log — Mehfil

Append-only. Every architectural, library, or scope decision is recorded here with rationale and tradeoff.

Format:
```
## DECISION #N — <title>
Timestamp: <ISO>
Block: <block number>
Status: APPROVED / REJECTED / REVERTED
Question: <the DECISION NEEDED block Claude Code posed>
Chosen: <letter + modification notes>
Rationale: <1-3 sentences from Krupa + Claude's reasoning>
Tradeoff accepted: <what we gave up>
Reversibility: <reversible / hard / one-way>
Links: <file paths affected, PR/commit SHA>
```

---

## DECISION #0 — Project selection
Timestamp: 2026-12-19T10:30:00+05:30
Block: 0 (pre-build)
Status: APPROVED

Question: Among ~46 project options, which satisfies all four criteria: (1) win AWS Winter Hacks 2026, (2) full-stack AI engineer resume signal, (3) no external infra dependency, (4) 20-24h buildable?

Chosen: Mehfil (originally named "Shaadi Sutra"; renamed in DECISION #4) — Event-Sourced Multi-Agent Wedding Orchestrator

Rationale:
- Highest SDE + AI-engineer signal of the finalists (multi-agent + Step Functions Saga + WebSocket realtime + event sourcing + optional MCP)
- Lowest build risk — VoyageSync patterns transfer directly (typed dependency graph, contract-checked partial replanning, risk-tiered HITL gates)
- Zero direct Winter Hacks 2026 competitors found at the muhurat-cascade-engine + elder-voice angle
- Peak Indian winter theme fit (Nov–Feb wedding season)
- 3.5M+ winter weddings in India; ₹10 lakh crore industry

Tradeoff accepted:
- Not "serious / life-death" gravitas (vs Pension Mitra, Jaagruk) — mitigated by system-design + MCP depth
- Technical novelty for Krupa is ~30% (vs ~60% for Virasat) — mitigated by framing as "ported pattern across domains"
- Commercial competitors exist (Celabe, Weddingkart, Sanskara AI) — mitigated by muhurat-cascade + elder-voice wedge

Reversibility: Hard (after Block 2, pivoting costs >8h)

Links: docs/BUILD_PLAN.md

---

## DECISION #1 — Repository structure (D1)
Timestamp: 2026-12-19T10:50:00+05:30
Block: 1
Status: APPROVED

Question: Monorepo (/app, /infra, /docs, shared types) vs split repos vs monorepo with npm workspaces?

Chosen: A — Monorepo: `/app` (Next.js), `/infra` (CDK TypeScript), `/docs`, `/shared` (plain TS types imported by relative path, no workspace tooling)

Rationale: One repo link for judges, one README, and event/vendor types shared between Lambdas and UI without npm-workspace quirks on Windows/Amplify. Krupa: keep it simple, prioritise a working end-to-end app.

Tradeoff accepted: Amplify must be told the app lives in `/app` (monorepo appRoot setting); shared types are imported by relative path rather than as a versioned package.

Reversibility: Reversible (hard after Block 3)

Links: /app, /infra, /docs, /shared

---

## DECISION #2 — Next.js hosting (D2)
Timestamp: 2026-12-19T10:50:00+05:30
Block: 1
Status: APPROVED

Question: Amplify Hosting (git-connected, SSR) vs static export to S3+CloudFront via CDK vs Amplify manual zip deploy?

Chosen: A — Amplify Hosting connected to a GitHub branch, SSR-capable (Next.js 15 App Router)

Rationale: CI/CD and branch previews out of the box, SSR/route handlers work, and Amplify is one of the resume services. Public URL is a P0 must-ship.

Tradeoff accepted: Requires the repo on GitHub — Krupa does every commit/push herself (Claude never commits or pushes). Each deploy is a 3–5 min build. Hosting is configured in the Amplify console/CLI rather than fully in our CDK code.

Reversibility: Reversible

Links: /app, /app/amplify.yml (to be created), root amplify.yml for monorepo appRoot

---

## DECISION #3 — Authentication (D3)
Timestamp: 2026-12-19T10:50:00+05:30
Block: 1
Status: APPROVED

Question: Amplify UI <Authenticator> vs Cognito Hosted UI vs custom forms?

Chosen: A — Amplify UI `<Authenticator>` (aws-amplify v6) against a CDK-provisioned Cognito user pool

Rationale: Fastest reliable path to working sign-up/sign-in; can be themed marigold/maroon with CSS. Family-level isolation is enforced server-side (Cognito JWT authorizer on API Gateway + wedding membership derived from the token, never from a client-supplied ID) — exact mechanism to be posed as its own decision.

Tradeoff accepted: Generic-looking auth screen until themed; adds aws-amplify + @aws-amplify/ui-react to the bundle.

Reversibility: Reversible

Links: /app (auth provider + sign-in page), /infra (Cognito stack)

---

<!-- Claude Code appends new decisions below this line -->

## DECISION #4 — Project renamed from Shaadi Sutra to Mehfil
Timestamp: 2026-12-19T11:10:00+05:30
Block: 1
Status: APPROVED

Question: Keep the working name "Shaadi Sutra" or rename the project? (Raised by Krupa)

Chosen: Rename to **Mehfil**, with the tagline "the orchestrator for India's weddings". All in-code and in-doc references changed (`Shaadi Sutra`→`Mehfil`, `shaadi-sutra`→`mehfil`, `shaadiSutra`→`mehfil`, `SHAADI_SUTRA`→`MEHFIL`). The local folder `Desktop/shaadi-sutra` stays as is for now.

Rationale: "Shaadi Sutra" conflicted with the existing WeddingSutra.com brand and "Sutra" is overused in Indian wedding tech. "Mehfil" means "a gathering/celebration," is pan-Indian (Hindu/Muslim/Sikh/Christian audiences all recognise it), is warm and inclusive, and reads premium — a strong fit for a multi-agent orchestrator for weddings.

Tradeoff accepted: Loses the direct "wedding" lexical cue — judges hear "Mehfil" and need the subtitle "the orchestrator for India's weddings" to lock the context. We will carry the tagline on every demo surface.

Reversibility: Reversible with a project-wide find-replace, but any pushed branches / commits will carry the old name.

Links: docs/BUILD_PLAN.md, docs/CLAUDE_CODE_PROTOCOL.md, docs/DECISION_LOG.md, docs/FILE_INDEX.md. No code identifiers affected (infra package name `infra`, stack ID `InfraStack` never used the old slug). DECISION #0 keeps a one-line "originally named" note for the audit trail.

---

## DECISION #5 — Scope upgrade: added 5 features to match past-winner DNA (Suraksha + Beacon)
Timestamp: 2026-12-19T11:45:00+05:30
Block: 1
Status: APPROVED

Question: Original P0 feature set (planning + cascade + basic seating + Polly summary) matched past-winner DNA only 5/10. How do we close the gap without blowing the clock?

Chosen: Add F1 (Vendor Caller Agent), F2 (Family Call-In Line), F3 (Day Mode / Live Co-Host), F4 (Scam-Vendor Shield), F7 (Multi-Religion Ritual Library). Cut Framer Motion animation + Photographer specialist + Logistics specialist + Textract PDF ingestion. Added Amazon Connect to the service list; EventBridge Scheduler gains the F3 role.

Rationale: F1 + F2 move Mehfil from "drafts emails" to "actually calls vendors in Hindi". That is Beacon's exact winning DNA (voice + acts not plans + replaces human labour) and Suraksha's elder-first interaction model. F3 turns the product from "planning tool" into "live operations platform" and provides the demo-closing moment. F4 adds genuine stakes (financial protection) and winter-festive scam framing. F7 shows cultural breadth and protects against a "Hindu-only" critique.

Tradeoff accepted: ~10 hours of additional build. Amazon Connect integration is the biggest risk, since it has never been shipped before. Mitigated by (a) the fallback mocked voice-call simulation plan, (b) cutting 4 P1/polish features to free time. Also accepts that the Photographer + Logistics agents are out of scope; the demo covers Pandit (now Officiant), Caterer, Decor only.

Reversibility: F4 and F7 are easily reversible. F1, F2, F3 become one-way doors after Block 4 starts.

Links: docs/BUILD_PLAN.md Sections 1, 3, 4, 6, 8, 9, 10, 11, 15 (also 12, 13, 16 for consistency); docs/CLAUDE_CODE_PROTOCOL.md D19–D25

---

## DECISION #6 — Added 3 guest-side features (G1 Smart Seating 2.0, G3 Ritual Checklist, G4 Elder Digest)
Timestamp: 2026-12-19T11:45:00+05:30
Block: 1
Status: APPROVED

Question: Previous scope was heavy on operations + voice; guest experience was thin (just a static drag-drop seating chart). How do we round out the demo beyond vendor operations?

Chosen: Add G1 (Smart Seating 2.0 with a dedicated Seating Agent and 3 objective-based proposals + annoyance-risk scores), G3 (KB-generated Ritual Item Checklist with assignment and pending/procured/delivered tracking), G4 (21:00 IST Elder Digest voice note via EventBridge Scheduler + Polly + SNS→Twilio). No new AWS services.

Rationale: These three add a visual demo moment (G1), agentic KB reasoning depth (G3), and complete the elder-first narrative (G4 complements F2).

Tradeoff accepted: ~4.5h additional build (G1 2h, G3 1.5h, G4 1h); mitigated by remaining headroom after earlier cuts. Note: Section 10's capacity check shows that headroom does not cover this. See the open question there.

Reversibility: Each is independently cut-able if time runs short on Dec 20.

Links: docs/BUILD_PLAN.md Sections 8, 9, 10, 13

---

## DECISION #7 — Added 3 real-problem features (R1 WhatsApp RSVP, R2 Guest Microsite, R3 Live Budget Tracker)
Timestamp: 2026-12-19T11:45:00+05:30
Block: 1
Status: APPROVED

Question: After reviewing the feature set for genuine-problem coverage, which real gaps remain?

Chosen: Add R1 (WhatsApp RSVP via SNS→Twilio with reply buttons, live per-event counts and dietary rollup feeding F1), R2 (per-guest no-login microsite via Amplify + CloudFront), R3 (live budget tracker fed by F1 commitments, with per-category caps and Bedrock-written over-budget explanations). Adds CloudFront; service count becomes 23.

Rationale: Previous scope was heavy on voice/operations but had gaps on (a) plate-count accuracy (Indian weddings waste 20–30% of cooked food), (b) guest-side information access (out-of-town guests arrive blind), (c) budget leak (deposits + commitments spiral without live tracking).

Tradeoff accepted: ~5h build added (R1 2h, R2 1.5h, R3 1.5h). If we overrun, F3 Day Mode's scheduled voice-call feature is cut first (keep the static live dashboard).

Reversibility: Each is independently cut-able.

Links: docs/BUILD_PLAN.md Sections 6, 8, 9, 10, 11, 12

---

## DECISION #8 — Re-prioritise scope: demo path vs stretch (working end-to-end over feature count)
Timestamp: 2026-12-19T11:50:00+05:30
Block: 1
Status: APPROVED

Question: The P0 list after Decisions #5–#7 holds ~32.5h of work for 15h of Block 2–5 clock time. What ships first?

Chosen:
- **Demo path:** Core + F1 (Vendor Caller) + F7 (Ritual Library) + G1 (Smart Seating 2.0) + R1 (RSVP, Twilio mocked), subject to dependency and feasibility checks.
- **Stretch:** F2, F3, F4, G3, G4, R2, R3 and remaining P1/P2. None starts until the demo path works and is tested end-to-end.
- Amazon Connect feasibility test (30 min) runs immediately after AWS credentials are configured. If real telephony is blocked, F1 uses an **explicitly labelled in-browser simulation**.
- Seating Agent count corrected: **five agents total** (Conductor, Officiant, Caterer, Decor, Seating).
- D6 (agent topology) must be presented with real options before implementation.
- Resume and README count **only services actually implemented and deployed**. Recount from the deployed stack in Block 6.

Rationale: Krupa: prioritise a working end-to-end demo over feature count. The demo path covers every pillar of the pitch (cascade, agents that act, cultural breadth, family politics, plate counts) with the least telephony and third-party risk.

Tradeoff accepted: The stretch features stay in the docs but may not ship. The pitch must not claim them unless they do. The demo leans on simulation if Connect is blocked.

Reversibility: Reversible. Stretch items can be promoted once the demo path is green.

Links: docs/BUILD_PLAN.md §6, §8, §10 (rewritten; previous version archived at docs/archive/BUILD_PLAN_section10_rev1.md), §11, §13, §15

---

## DECISION #9 — Styling: Tailwind v4 + shadcn/ui (D12)
Timestamp: 2026-12-19T11:50:00+05:30
Block: 1
Status: APPROVED

Question: Tailwind v4 + shadcn/ui vs plain CSS modules vs Chakra UI?

Chosen: A — Tailwind v4 + shadcn/ui

Rationale: Matches the spec, fastest route to a polished, themed UI (marigold/maroon tokens), and works the same in a Vite SPA.

Tradeoff accepted: shadcn copies component source into the repo (more files to own); utility-class markup is verbose.

Reversibility: Hard after Block 4

Links: /app (tailwind config, components/ui)

---

## DECISION #10 — DynamoDB: multi-table with memberships (D4)
Timestamp: 2026-12-19T11:50:00+05:30
Block: 1
Status: APPROVED

Question: Multi-table per BUILD_PLAN §12 (+ memberships) vs single-table design vs multi-table with vendors folded into wedding_state?

Chosen: A — Multi-table per §12 plus a `memberships` table (userSub ↔ weddingId ↔ role). Additional demo-path tables (e.g. `rsvps`, `call_logs`) follow the same pattern: one job per table, partitioned by `weddingId` wherever the data belongs to a family.

Rationale: Easiest to reason about and explain. Each table has one clear job. weddingId partition keys make family isolation explicit in the data model.

Tradeoff accepted: More tables to provision and grant IAM on; no cross-entity single-query reads; we forgo the single-table "Amazon way" talking point.

Reversibility: Hard after Block 3

Links: /infra (data stack)

---

## DECISION #11 — Family-level isolation via memberships (D26, posed earlier as "D19")
Timestamp: 2026-12-19T11:50:00+05:30
Block: 1
Status: APPROVED

Question: Memberships-table lookup per request vs pre-token-generation Lambda claims vs Cognito group per wedding?

Chosen: A — Membership-based isolation. The server never trusts a weddingId from the client without checking it: every relevant Lambda (REST, Step Functions tasks that act for a user, agent tools) checks `memberships` for (JWT `sub`, weddingId) before any read or write, and the WebSocket `$connect` Lambda authorizer does the same before registering a connection. Fan-out only targets connections registered under the verified weddingId.

Rationale: Simplest correct option. Works right after "create wedding" with no token refresh, supports multiple weddings per user, and keeps one enforcement helper that is easy to test.

Tradeoff accepted: One extra small DynamoDB read per request; every new Lambda must remember to call the helper (mitigated by a shared wrapper + a cross-wedding 403 test in the smoke suite).

Reversibility: Reversible

Links: /infra (memberships table, WS authorizer), shared auth helper (path set when created)

---

## DECISION #12 — Primary region: us-east-1, subject to verification (D27, posed earlier as "D20")
Timestamp: 2026-12-19T11:50:00+05:30
Block: 1
Status: APPROVED (conditional)

Question: us-east-1 vs ap-south-1 vs split-region?

Chosen: A — us-east-1, **conditional on the Phase 1 availability check** (Bedrock Agents + enabled models, Knowledge Base + vector store, Polly Neural Hindi voice, Transcribe Hindi streaming, Translate, Amazon Connect). Any failure there is reported and re-decided, not worked around silently.

Rationale: Widest Bedrock and AI-service coverage; a mid-build region move would cost far more than ~200 ms of latency.

Tradeoff accepted: Higher latency for Indian users; no "data stays in India" story. D19 (Connect region) will likely follow this choice; still to be confirmed when it comes up.

Reversibility: Hard after the first deploy with data

Links: /infra (env region), cdk bootstrap

---

## DECISION #13 — Frontend: React + Vite + TypeScript SPA (D28, posed earlier as "D21"); amends DECISION #2
Timestamp: 2026-12-19T11:50:00+05:30
Block: 1
Status: APPROVED

Question: React + Vite SPA vs Next.js 15 (SSR) vs Next.js static export, given that every main screen is behind Cognito and all data flows through API Gateway + Lambda + WebSocket?

Chosen: A — React + Vite + TypeScript SPA with React Router. **Amends DECISION #2:** still Amplify Hosting, but in static SPA mode (no SSR compute). BUILD_PLAN §9's "Next.js 15" and "Vercel AI SDK" lines are superseded; streaming arrives over our own API Gateway WebSocket.

Rationale: Nothing in the architecture uses SSR, server components or route handlers; adding them would create a second backend and a second place to enforce family isolation. A static build is faster to build and safer to deploy under the deadline. Auth stays client-side as in DECISION #3.

Tradeoff accepted: No server rendering if public SEO pages are ever needed (would be a separate small site later). R2 guest microsite, if built, uses a static OG meta tag rather than per-guest previews. Loses the Next.js keyword on the resume.

Reversibility: Reversible now; hard after Block 4

Links: /app, docs/BUILD_PLAN.md §9, DECISION #2

---

## DECISION #14 — Twilio mocked by default (resolves D10 for SNS/Twilio)
Timestamp: 2026-12-19T11:50:00+05:30
Block: 1
Status: APPROVED

Question: Real Twilio WhatsApp (paid, needs Meta template approval) vs mocked?

Chosen: Mocked by default. R1 and G4 send through a `MessageSender` interface whose default implementation logs the message and shows it in the UI, clearly labelled "Twilio mocked". Guest replies are simulated through the same webhook Lambda path a real Twilio callback would hit. No paid dependency, and no waiting on template approvals. SES default (real email to Krupa's own address) is unchanged and still open under D10.

Rationale: Krupa: no paid dependencies or approval waits. Keeping the real webhook path means swapping in Twilio later is a config change, not a rewrite.

Tradeoff accepted: The demo doesn't show a real WhatsApp message on a phone. SNS is not counted as an implemented service unless it is actually deployed and used.

Reversibility: Reversible

Links: R1/G4 implementation (paths set when created)

---

## DECISION #15 — Scam-vendor data: anonymised synthetic records with evidence-based risk indicators (resolves D24)
Timestamp: 2026-12-19T11:50:00+05:30
Block: 1
Status: APPROVED

Question: Seeded CSV scraped from real complaints vs live API vs synthetic?

Chosen: Anonymised synthetic vendor records modelled on publicly reported complaint patterns (e.g. advance-only payment demands, no GST registration, phone reused across business names). The UI shows **risk indicators with the evidence behind each**, never a "scammer" verdict. Real vendors are never publicly labelled as scammers based on complaints.

Rationale: Real names/phones from complaint forums in a public repo and video carry defamation and privacy risk; indicators with evidence are more defensible and more useful to a family.

Tradeoff accepted: Less "real-world" punch in the demo; the README must say the dataset is synthetic.

Reversibility: Reversible

Links: F4 (stretch), seed data path set when created

---

## DECISION #16 — Two hero flows; Winter Seating Solver becomes a first-class feature
Timestamp: 2026-12-19T12:15:00+05:30
Block: 1
Status: APPROVED

Question: Judging is video-only and says "one feature that runs beats five that almost do". The official Winter Hacks 2026 site lists a "Shaadi Seating Solver" idea (400 guests, grandparents away from the draught, wheelchair space, two uncles apart, contention for warm tables, last-minute RSVPs). Which flows should Mehfil be built around?
  A) Two hero flows: orchestration (muhurat → specialists → vendor call → approval → Hindi voice) + winter seating solver
  B) Seating as the only hero; F1 calls to stretch
  C) Orchestration hero; seating stays simple drag-drop

Chosen: A, with Krupa's modifications:
1. **Hero 1, AI wedding orchestration:** muhurat change → specialist coordination → vendor commitment/call (real only if feasible, otherwise clearly labelled simulation) → family approval → Hindi voice update.
2. **Hero 2, Winter Seating Solver:** 400 guests, warm-table allocation, wheelchair accessibility, incompatible guests, household constraints, explainable trade-offs, and late-RSVP re-optimisation with minimal guest movement. A deterministic solver with an independent validator, specified in `docs/SEATING_SOLVER_SPEC.md`.
3. F7 stays as lightweight ritual data (JSON read by the Officiant tool; no Knowledge Base vector search for now).
4. **Deferred:** OpenSearch Serverless / KB vector store; G1's three-layout proposal feature; R1's WhatsApp flow (a single "Add late RSVP" form now drives the seating re-solve).
5. **Kept:** landing page with demo credentials, simple 3-tab UI, Reset demo, cost protections (rate limits, AWS Budget alarm, real calls disabled for public visitors).
6. **Priority rule:** a working, tested seating solver is never traded away for more orchestration features. When time runs short, orchestration is cut first.
7. **Test rule:** the solver is tested against the official problem with an independent validator, generated fixtures, adversarial and infeasible cases, and determinism checks. It is not seeded to produce a convincing-looking result.

Rationale: The seating problem is an officially suggested idea, precise, visual and fully deterministic, so it carries no telephony or third-party risk. Hero 1 keeps the "agents that act" story. If Connect fails, Hero 2 is still entirely real.

Tradeoff accepted: Fewer features overall (no RSVP/WhatsApp story, no 3-layout proposals, no vector search on the resume). The orchestration hero shrinks further if the schedule tightens. Earlier estimate "about break-even" was wrong: the full time calculation (BUILD_PLAN §10) shows a deficit that must be closed by the options listed there.

Reversibility: Reversible until Phase S2 (seating UI) starts; deferred items can be promoted if both heroes are green early.

Links: docs/SEATING_SOLVER_SPEC.md, docs/BUILD_PLAN.md §6, §8, §9, §10, §11, §12, §14, §15; previous §10 archived at docs/archive/BUILD_PLAN_section10_rev2.md

---

## DECISION #17 — Closing the 3.75h schedule gap: a + b + c + modified-d
Timestamp: 2026-12-19T12:36:00+05:30
Block: 1
Status: APPROVED

Question: BUILD_PLAN §10 totals 22.25h of work for 18.5h available (deficit 3.75h). Which options close it?
  a) Parallel Claude session builds S1 (solver core + validator + tests; pure TS, no AWS) while the main session does O0–O2 (2.75h off the critical path)
  b) Final video starts 14:00 instead of 13:30 (+0.5h)
  c) D6 = role injection: one Conductor agent with specialist roles injected (−0.5h)
  d) WebSocket → 1-second polling everywhere (−1.0h)
  e) Sleep 4.5h instead of 5.5h (not recommended)

Chosen: **a + b + c + modified-d**
- **a:** S1 runs in a parallel Claude session limited to `/shared/seating`. It runs no git commands, follows this protocol (asks Krupa before decisions), and Krupa reviews it at checkpoint CP1-S.
- **b:** Final video recording + edit runs 14:00–16:00 on Dec 20.
- **c:** Resolves **D6 = role injection**: a single Conductor Bedrock Agent; Officiant / Caterer / Decor / Seating roles are injected per task. The resume and README say "role-injected specialists", not "separate agents".
- **modified-d:** WebSocket is kept **only for family chat and the agent-activity feed** (the realtime parts on screen). Everything else (vendor cards, cascade status, approvals, seating plans, history) uses polling.

Rationale: Krupa: a + b + c close most of the gap. Keeping WebSocket where the realtime feel is visible (chat, agent thinking) preserves the demo and the WebSocket-with-membership-authorizer story from DECISION #11, while polling elsewhere avoids building push fan-out for every entity type.

Tradeoff accepted: Two review streams for Krupa; weaker "multi-agent" claim (role injection); short (~1 s) lag on cards and approvals; ~0.5h saved by modified-d instead of 1.0h, leaving about **0.5h slack** before the 12:15 freeze. Scope remains as locked by DECISION #16.

Reversibility: Reversible. Role injection can be split into separate agents later; polled views can move to WebSocket push later.

Links: docs/BUILD_PLAN.md §10 (schedule assumes a + b + c), §11; /shared/seating (parallel session); /infra WebSocket API (chat + activity only)

---

## DECISION #18 — Scope lock: Hero 2 (Winter Seating Solver) only until 2026-12-20 12:00 IST
Timestamp: 2026-12-19T13:10:00+05:30
Block: 1
Status: APPROVED

Question: With ~29h left and nothing built, should we keep two hero flows (#16) or concentrate on the officially suggested seating problem?
  A) Lock scope to Hero 2 until Sunday 2026-12-20 12:00 IST. Hero 1 and all stretch items deferred. If Hero 2 is demo-ready before the freeze, re-open scope for a strictly time-boxed scripted Hero 1 mini-demo (≤90 min, no real Connect, no Bedrock Agents, scripted Lambda only, labelled SIMULATED throughout)
     — pros: one fully real, tested feature that matches an official idea and the "one feature that runs" criterion; ~0.5h slack; no telephony/Bedrock/account-limit risk; cons: no AI in the submission; pitch and resume lose the multi-agent story; the mini-demo is unlikely to fit; cost: ~15h total
  B) Keep #16 (two heroes) with #17's schedule
     — pros: AI + orchestration story kept; cons: zero-to-0.5h slack across ~19h, Connect/Bedrock gate risk, nothing built yet; cost: ~19h
  C) Hero 2 only, with no re-open clause
     — pros: simplest, maximum polish time; cons: no orchestration at all, even if time appears; cost: ~15h
Recommendation: A, because it keeps all effort on the one feature judges can verify, with a bounded upside if time appears.

Chosen: A — exactly as proposed by Krupa:
"Lock scope to Hero 2 (Winter Seating Solver) until Sunday 2026-12-20 12:00 IST. Hero 1 and all stretch items deferred. If Hero 2 is demo-ready before the freeze, re-open scope for a strictly time-boxed scripted Hero 1 mini-demo (≤90 minutes, no real Connect, no Bedrock Agents, scripted Lambda only, labelled SIMULATED throughout)."

Out of scope until the freeze (must not be touched): Hero 1 (AI wedding orchestration), Amazon Connect, Bedrock Agents, Step Functions saga, WebSocket, multi-family UI, and every stretch item. Backend family isolation stays in (membership check on every Lambda) but with no second-family demo flow. No "SIMULATED" labels in Hero 2; it is entirely real.

Execution order (from Krupa's direction): Phase A solver core (target 18:00 IST Dec 19) → Phase B API surface + local DynamoDB (target 20:00) → Phase C venue map UI (target 01:00 Dec 20) → Phase D demo surround: landing page, Amplify + Cognito deploy, reset demo, cost guardrails, README (06:30–12:00 Dec 20). Each phase ends with a checkpoint report.

Rationale: Krupa: concentrate on the officially suggested problem, where a fully working, tested feature beats a broad, partly working one under video-only judging. Claude's evaluation: ~15h of work for ~15.5h available (about 0.5h slack); Docker and Java are present, so DynamoDB Local is feasible; the main risk is the first real AWS deploy landing on Sunday morning (mitigation: deploy the backend after the Phase B checkpoint if credentials are ready).

Tradeoff accepted: No Bedrock, Connect, Step Functions, WebSocket or multi-family UI in the submission, so it contains no AI unless the scripted mini-demo ships (and that would be labelled SIMULATED, not AI). README, pitch and resume must not claim AI orchestration. Backend family isolation is proven by a backend 403 smoke test only.

Supersedes: #16 items 1 and 3 and the "two hero flows" structure; #17 a (parallel session; single stream now), c (D6 moot), modified-d (no WebSocket). Keeps #17 b (video 14:00–16:00 Dec 20). #16's seating priority rule and test rule stay in force.

Open before Phase A (posed in chat, answers to be logged as #19+): conflicts 1–11 — re-solve objective (smallest diff vs weighted), drag validation location, memberships/events tables in B4, A3 vs A7 validator split, per-test fixtures, no solver randomness, dropping Bedrock phrasing from spec §8, test runner, video block, second account for 403 test only, and correcting the DECISION #0 rename text.

Reversibility: Reversible until Phase C starts; after that, Hero 1 can only return as the scripted mini-demo.

Links: docs/BUILD_PLAN.md §8, §10, §11, §14, §15; docs/HANDOVER.md §5, §6, §8, §10–§12; docs/SEATING_SOLVER_SPEC.md §6, §7, §8, §10 (to be updated once conflicts 1, 2, 7 are answered); DECISION #0 line 28 (pending correction, conflict 11)

---

## DECISION #19 — Sequencing: seating fully functional first, then real orchestration (amends #18)
Timestamp: 2026-12-19T13:20:00+05:30
Block: 1
Status: APPROVED

Question: #18 deferred Hero 1 until after the Sunday 12:00 freeze and allowed only a scripted mini-demo. Krupa clarified that the intent is ordering, not deferral. Options posed:
  A) Keep #18 as logged (orchestration = roadmap + optional scripted mini-demo)
  B) Amend: minimal real Hero 1 only if Phases A–C finish well ahead, time-boxed 2h
  C) Keep #18; README lists Hero 1 as the next phase
  (Krupa's answer: none of these exactly; ordering without a time cap)

Chosen: **Seating first, then real orchestration.** Build the Winter Seating Solver (Phases A–D of #18) until it is fully functional and tested. Then move to Hero 1 as designed in #16/#17 (real Bedrock Conductor, cascade, vendor commitment, approval, Polly), with no "scripted only" limit and no freeze-based cut-off. Amends #18's "Hero 1 deferred until the freeze" and "scripted mini-demo only" clauses. #18's out-of-scope list still applies **while seating is being built**: nothing from Hero 1 is started before seating is complete.

Rationale: Krupa: "first build seating fully functional, then we move to orchestration." Ordering protects the solver (the #16 priority rule) without abandoning the orchestration product.

Tradeoff accepted: Claude flagged once (protocol) that anything from Hero 1 not working by video recording (#17 b, 14:00 Dec 20) cannot appear in the video or be claimed in the submission. Krupa accepts working without a time cap on Hero 1.

Reversibility: Reversible.

Links: DECISION #18, #16, #17; docs/BUILD_PLAN.md and docs/HANDOVER.md (current-direction notes)

---

## DECISION #20 — UI staging: hide unbuilt tabs; Seating Focus mode in Stage 2
Timestamp: 2026-12-19T13:20:00+05:30
Block: 1
Status: APPROVED

Question: (1) In Stage 1 (seating only), hide the Plan/History tabs or show greyed "coming next" placeholders? (2) In Stage 2 (three-pane with chat + agent feed), add a Seating "Focus" mode that hides the side panes?

Chosen: (1) **Hide** Plan/History entirely in Stage 1; the app opens straight into Seating at full width (supersedes the placeholder instruction in #18's Phase C2). (2) **Yes**, Focus mode: in Stage 2 the Seating tab can expand to full width, hiding chat and the agent feed.

Rationale: Judges and the video should only see finished things. A 42-table venue map doesn't fit in a 40%-wide centre pane, so Focus mode brings back the Stage 1 full-width view whenever seating is in use. The layout is built once and Stage 2 switches panes on rather than rebuilding.

Tradeoff accepted: Stage 1 doesn't hint at upcoming features in the UI (the README covers the roadmap); Focus mode is one more UI state to test.

Reversibility: Reversible

Links: /app (shell, routing, Seating tab), docs/SEATING_SOLVER_SPEC.md §10

---

## DECISION #21 — Resolutions for the 11 pre-execution conflicts (all recommendations accepted)
Timestamp: 2026-12-19T13:20:00+05:30
Block: 1
Status: APPROVED

Question: Conflicts between Krupa's execution prompt and SEATING_SOLVER_SPEC.md / earlier decisions, posed in chat after #18.

Chosen (Krupa accepted all recommendations):
1. **Re-solve objective:** lexicographic. Primary = fewest moved guests (move cost weighted ×2 for needs-warmth or wheelchair guests, so elders are moved last). Secondary = best soft score (S1 + S2 + S3 + S6) among plans with that move cost. Re-solve never moves guests just to improve warmth; a full "Solve seating" remains available for that. The claim is "fewest moves found by the search", not a proven minimum.
2. **Drag validation:** the independent validator runs in the browser on drop (instant). On a hard-rule break it shows the rule ID and name in red, then snaps the guest back. The server re-validates on Approve via `POST /seating/validate`, and the API refuses to store an invalid plan.
3. **Tables (Phase B4):** `venue_tables`, `guests`, `seating_plans` **plus `memberships`** (required by #11). No `events` table for now; approval sets `status = APPROVED`, `approvedBy`, `approvedAt` on the plan.
4. **Validator order:** A3 builds the **independent validator** first (it is the test oracle). The solver keeps its own internal incremental checks. A7 becomes a verification step: the validator shares no code with the solver except types and config.
5. **Phase A checkpoint:** each of T1–T17 runs on the fixture the spec assigns it (OFFICIAL-400, LATE-RSVP, infeasible fixtures, seeds 1–50), not all on OFFICIAL-400.
6. **Randomness:** none in the solver. Only the fixture generator uses a fixed seed.
7. **Bedrock phrasing of explanations (spec §8):** dropped. Explanations are template text generated from facts.
8. **Test runner:** Vitest (for `/shared/seating` and `/app`; `/infra` keeps Jest from cdk init).
9. **Video:** #17 b stays (record + edit 14:00–16:00 Dec 20), plus a backup screen recording at the end of Phase C.
10. **Second account:** exists only for the backend cross-wedding 403 smoke test; no second-family demo flow.
11. **DECISION #0 text:** line 28 corrected in place from 'originally named "Mehfil"' to 'originally named "Shaadi Sutra"'. The rename script (DECISION #4) overwrote it by mistake. This is the only in-place edit to an earlier entry, recorded here.

Rationale: Each resolution follows Krupa's execution prompt where it was explicit, and the spec where the prompt was silent, preferring the simpler and more honest option.

Tradeoff accepted: (1) A late RSVP never improves warmth for existing guests unless the family runs a full solve; (2) the validator runs in two places (browser + server), but it's the same code; (3) no event-based audit trail until orchestration adds `events`.

Reversibility: Reversible

Links: docs/SEATING_SOLVER_SPEC.md §1.4, §3, §5.7, §6, §7, §8, §9, §10, §11; DECISION #0; docs/session-handoff.md

---

## DECISION #22 — Fixture guest names: synthetic common names
Timestamp: 2026-12-19T13:22:00+05:30
Block: 2
Status: APPROVED
Question: Synthetic common Indian first names + surnames combined by the seeded generator (A) vs placeholder labels "Guest 231" (B) vs role labels "Bride-side Grandmother 3" (C)?
Chosen: A — names built from short fixed lists of common first names and surnames drawn from several communities, combined by the seeded generator; not modelled on any real family. The spec's key people (Uncle Ramesh 72, Uncle Suresh 68, the Mehta household) are hand-placed. README states all guest data is synthetic.
Rationale: The venue map and video need a believable room; generic common names describe no real person.
Tradeoff accepted: Common names will coincide with real people by chance (no personal details attached).
Reversibility: Reversible (regenerate the fixture)
Links: shared/seating/fixtures/generate.ts, SEATING_SOLVER_SPEC.md §11

---

## DECISION #23 — Fixture generator location and output: committed JSON + match test
Timestamp: 2026-12-19T13:22:00+05:30
Block: 2
Status: APPROVED
Question: Generator in shared/seating/fixtures writing committed JSON (A) vs in-memory only (B) vs a root /scripts folder (C)?
Chosen: A — `shared/seating/fixtures/generate.ts` with an in-repo seeded PRNG (`fixtures/prng.ts`, mulberry32, no dependency). Writes `official-400.json` and `late-rsvp.json`, which are committed. A test regenerates them and asserts they equal the committed files. T5/T6 infeasible variants and the seeds 1–50 tiny venues are built in code by helper functions, not committed.
Rationale: One source of truth for tests, Phase B seed data and the Phase C UI; judges can inspect the JSON; the match test catches drift.
Tradeoff accepted: ~150 KB of generated JSON in the repo.
Reversibility: Reversible
Links: shared/seating/fixtures/

---

## DECISION #24 — /shared/seating layout: src/ + fixtures/ + test/
Timestamp: 2026-12-19T13:22:00+05:30
Block: 2
Status: APPROVED
Question: src/ layout with precheck.ts split out (A) vs flat layout (B) vs single solver file (C)?
Chosen: A —
  src/: index.ts, types.ts, config.ts, validator.ts, precheck.ts, solver.ts, resolve.ts, explain.ts
  fixtures/: generate.ts, prng.ts, official-400.json, late-rsvp.json
  test/: validator.test.ts, solver.test.ts, resolve.test.ts, property.test.ts, explain.test.ts, independence.test.ts, fixtures.test.ts
Lambda (Phase B) and Vite (Phase C) import `shared/seating/src` by relative path (DECISION #1, no workspaces).
Rationale: Clean separation of code, data and tests; consumers import only src/.
Tradeoff accepted: One extra folder level.
Reversibility: Reversible (cheap now, annoying after Phase B imports it)
Links: shared/seating/

---

## DECISION #25 — /shared/seating has its own package.json (dev dependencies only)
Timestamp: 2026-12-19T13:22:00+05:30
Block: 2
Status: APPROVED
Question: Own package.json with typescript + vitest + tsx (A) vs Node 24 type stripping instead of tsx (B) vs root workspaces (C, contradicts #1)?
Chosen: A — `"type": "module"`, devDependencies only (typescript, vitest, tsx), strict tsconfig targeting ES2022, scripts `test`, `typecheck`, `gen:fixtures`. Latest stable versions at install, pinned by package-lock.json. Zero runtime dependencies.
Rationale: Self-contained; the solver runs identically in Lambda and the browser; tsx avoids `.ts`-extension import rules that would complicate Lambda/Vite imports.
Tradeoff accepted: One more node_modules folder.
Reversibility: Reversible
Links: shared/seating/package.json, tsconfig.json, vitest.config.ts

---

## DECISION #26 — Validator re-implements the §1.2 derivation rules (no shared derive code)
Timestamp: 2026-12-19T13:22:00+05:30
Block: 2
Status: APPROVED
Question: Validator writes its own needsWarmth / seat-unit / symmetric-incompatibility / CONFIRMED-only derivations (A) vs a shared derive.ts imported by both (B)?
Chosen: A — the validator has its own ~30 lines of derivation code; the solver has its own. A7 (independence.test.ts) allows the validator to import only types.ts and config.ts.
Rationale: The validator is the test oracle; a shared derivation bug (e.g. > 70 instead of ≥ 70) would pass every test. Follows spec §7 literally.
Tradeoff accepted: Duplicated logic to keep in sync (tests catch drift).
Reversibility: Reversible
Links: shared/seating/src/validator.ts, src/solver.ts, test/independence.test.ts

## BUILD NOTE (no new decision) — Phase A1 / fixtures / A3 interpretations
Timestamp: 2026-12-19T13:33:00+05:30
Block: 2
Status: RECORDED (Krupa approved readings 1–2 in chat; 3–6 reported at the same checkpoint)
What was built: /shared/seating package (types, config), seeded fixture generator + committed OFFICIAL-400 / LATE-RSVP JSON, independent validator, 51 passing tests.
Why this way: Validator first as the oracle (#21.4) with its own derivations (#26); fixtures built to exact spec targets and guarded by a regenerate-and-compare test (#23).
Alternative passed over: Sampling random ages and hoping counts land near spec (would make "96 needs warmth" approximate and unverifiable).
Interpretations of the spec, recorded so they're not silent:
  1. S2 neighbour = Euclidean distance between table centres ≤ NEIGHBOUR_DIST (1.5 → includes diagonals on a 1-unit grid). Approved by Krupa.
  2. SolveResult gains `warnings: Warning[]` (households split per H4/P6 are "flagged to the family"); Violation / InfeasibilityReason / Move / GuestRef given concrete shapes. Approved by Krupa.
  3. H4 for a household that must split: tables spanned ≤ the exact minimum number of groups (largest table capacity + internal incompatible pairs), brute-forced per household.
  4. Unknown tables, unknown guests and duplicate guest IDs are reported as H5; a pin to an unknown table as H6. S1 is still counted for a guest who also breaks H7.
  5. OFFICIAL-400 additionally lists 8 PENDING + 4 DECLINED guests (2 of the declined inside confirmed households), and 3 extra one-sided incompatible pairs between random households, beyond the spec's minimum content.
  6. Mutation check on the validator: age `>` vs `>=`, capacity `>=` vs `>`, and dropping incompatibility symmetry each caused test failures (2, 5, 1). File restored and re-verified identical.
Links: shared/seating/src/types.ts, src/config.ts, src/validator.ts, fixtures/*, test/validator.test.ts, test/fixtures.test.ts

> Numbering note: #27 and #28 are unassigned. Krupa directed the next three entries to be numbered #29–#31.

## DECISION #29 — Spec clarification: H4 for a household that must split = exact minimum tables
Timestamp: 2026-12-19T13:42:00+05:30
Block: 2
Status: APPROVED (spec clarification)
Question: Spec H4 says a household that can't sit together is "split into the fewest tables needed". How is "fewest" checked?
  A) Exact minimum: tables spanned ≤ the minimum number of groups the household can be partitioned into, given the largest table's capacity and the incompatible pairs inside it (brute-forced per household; households are small)
     — pros: strict, matches the spec wording literally; catches a solver that splits a family 3 ways when 2 would do; cons: the solver must compute the same minimum partition; cost: ~20 min (done in validator)
  B) Lower bound only: tables spanned ≤ max(ceil(units / largest table), 2 if internal pair)
     — pros: trivial to compute; cons: can accept non-minimal splits when conflicts are more complex; cost: ~5 min
  C) No hard check on split count; only the S6 penalty
     — pros: simplest; cons: "fewest tables" becomes a preference, not a rule; cost: 0
Recommendation: A, because the spec states it as a hard rule and households are small enough to search exactly.
Chosen: A
Rationale: Approved by Krupa at the A3 checkpoint.
Tradeoff accepted: The minimum ignores pins and the free space actually left at tables; a pin that forces an extra split would be flagged as H4 (edge case, not in any fixture).
Reversibility: Reversible
Links: shared/seating/src/validator.ts (vMinHouseholdGroups), src/solver.ts (block partition)

---

## DECISION #30 — Spec clarification: where malformed-input and overlap cases are reported
Timestamp: 2026-12-19T13:42:00+05:30
Block: 2
Status: APPROVED (spec clarification)
Question: The spec doesn't say which rule reports an unknown table, an unknown or duplicate guest ID, a pin to a non-existent table, or whether S1 still counts for a guest who also breaks H7.
  A) Unknown table / unknown guest / duplicate guest ID → H5; pin to unknown table → H6; S1 still counted alongside H7
     — pros: each case maps to the rule whose promise it breaks ("everyone seated once at a real table", "pins respected"); soft score stays a pure function of the seating; cons: H5 covers several kinds of message; cost: done
  B) A separate INPUT error category outside H1–H7
     — pros: clearer separation; cons: adds a rule ID the spec, UI checklist and tests don't have; cost: ~20 min
  C) Throw an exception on malformed input
     — pros: simplest; cons: the browser drag check and API would crash instead of reporting; cost: ~5 min
Recommendation: A, because it keeps the rule set exactly H1–H7 and never crashes on bad input.
Chosen: A
Rationale: Approved by Krupa at the A3 checkpoint.
Tradeoff accepted: H5 messages cover several cases (the message text distinguishes them).
Reversibility: Reversible
Links: shared/seating/src/validator.ts

---

## DECISION #31 — Fixture scope expansion: non-confirmed guests and extra incompatible pairs in OFFICIAL-400
Timestamp: 2026-12-19T13:42:00+05:30
Block: 2
Status: APPROVED (fixture scope expansion)
Question: Spec §9.1 lists OFFICIAL-400's minimum content. Should the fixture also carry cases the rules mention but the list doesn't?
  A) Add 8 PENDING + 4 DECLINED guests (2 declined inside confirmed households) and 3 extra one-sided incompatible pairs between random households
     — pros: exercises H5 "no non-confirmed guest seated", the UI pending count, and the symmetric-incompatibility rule on real data; cons: fixture lists 412 guests, not 400 (400 confirmed is unchanged); cost: ~10 min (done)
  B) Exactly the spec minimum
     — pros: matches the spec text exactly; cons: those rules are tested only on toy cases; cost: 0
  C) Add more (pins, warmthPriority overrides) to OFFICIAL-400
     — pros: more coverage; cons: pins change the main demo plan; those cases are better as per-test variants (T9); cost: ~15 min
Recommendation: A, because it tests real behaviour without changing the official numbers.
Chosen: A
Rationale: Approved by Krupa at the A3 checkpoint.
Tradeoff accepted: Guest list shows 412 entries; the UI must display "400 confirmed, 8 pending".
Reversibility: Reversible (regenerate)
Links: shared/seating/fixtures/generate.ts, official-400.json, test/fixtures.test.ts

---

## DECISION #32 — Greedy order key 3: warmth per seat instead of highest priority (amends spec §5.3)
Timestamp: 2026-12-19T14:05:00+05:30
Block: 2
Status: APPROVED
Question: Measured on OFFICIAL-400 after local search converges. Because households sit together, ordering blocks by their single highest warmth priority lets an 8-person household with one grandparent take 8 warm seats before eight single elders; move/swap local search can't undo this (it moves one block at a time).
  A) Keep spec §5.3 (highest priority in the block)
     — 35/96 needs-warmth guests at warm tables; S1 = 690.2; total = 714.2
     — pros: simplest "eldest first" story; cons: weak demo headline; cost: 0
  B) Warmth per seat: (Σ S1 priority of the block's needs-warmth members) ÷ block seat units
     — 53/96 at warm tables; S1 = 502.4 (−27%); total = 522.4; 0 hard violations
     — pros: much better use of scarce warm seats, matches what S1 measures; wheelchair blocks still placed first (key 2 unchanged); cons: a very old guest in a large household can lose a warm seat to a lone 71-year-old (still away from the draught, H7); explanation must say so; cost: ~10 min + spec update
  C) B with Krupa's modifications (e.g. priority ≥ 1.3 first) — not measured
Recommendation: B, because 18 more vulnerable guests get a warm seat, every displaced elder stays away from the draught, and the reason can be shown on screen.
Chosen: B
Rationale (Krupa): better use of scarce warm seats; every displaced elder still away from the draught (H7 holds); honest explanation for the demo.
Tradeoff accepted: "Eldest first" is no longer literally true across households; the contention explanation states that warm seats go to households bringing the most warmth need per seat.
Reversibility: Reversible (one sort key)
Links: docs/SEATING_SOLVER_SPEC.md §5.3 (key 3) and §8; shared/seating/src/solver.ts (Block.warmPerSeat, greedyOrder)

---

## DECISION #33 — MAX_EVALUATIONS default raised from 20,000 to 500,000 (amends spec §1.3)
Timestamp: 2026-12-19T14:05:00+05:30
Block: 2
Status: APPROVED
Question: With the 20,000 cap, local search stopped before converging, so §5.7's "locally optimal" claim would be false. Measured: spec order converges at 133,717 evaluations (~50 ms); warmth-per-seat order at 16,329.
  A) Raise the default to 500,000 — pros: claim stays true with headroom; ~50 ms; still a deterministic stop; cons: spec number changes; cost: 1 line
  B) Keep 20,000 — pros: matches spec; cons: claim false under order A, almost no headroom under order B; cost: 0
  C) Remove the cap — cons: no guaranteed stop if a bug cycles; cost: 1 line
Recommendation: A, because it keeps §5.7 honest at negligible cost.
Chosen: A
Rationale (Krupa): keeps §5.7's "locally optimal" claim true; 50 ms runtime is a non-issue; headroom for the late-RSVP re-solve.
Tradeoff accepted: Worst-case runtime bound is higher (still evaluation-capped, never time-capped). The result reports `stats.stoppedBy` (CONVERGED / EVALUATION_CAP) so a capped run is never presented as locally optimal.
Reversibility: Reversible
Links: docs/SEATING_SOLVER_SPEC.md §1.3, §5.5; shared/seating/src/config.ts

---

## NUMBERING GAP NOTE — DECISION #27 and DECISION #28 do not exist
Timestamp: 2026-12-19T14:05:00+05:30
Block: 2
Status: RECORDED
Note: There are no entries #27 or #28. After #26, Krupa directed the next three decisions (the A3 spec readings) to be numbered #29, #30 and #31, so #27 and #28 were never assigned. Nothing was removed or rewritten. (A one-line version of this note also appears just above #29.)

## BUILD NOTE (no new decision) — Phases A4 and A5 complete
Timestamp: 2026-12-19T13:55:00+05:30
Block: 2
Status: RECORDED
What was built: model.ts, precheck.ts, solver.ts (blocks, greedy, repair, local search, breakdown, contention, overflow reasons), index.ts, fixture variants, solver.test.ts, property.test.ts. 69/69 tests pass.
Why this way: Spec §5 as amended by #32/#33; determinism enforced by canonical order, documented tie-breaks, no clock in solver.ts (Krupa's A4 instruction).
Alternative passed over: Letting the solver import the validator as a final self-check. Rejected, because it would blur the oracle boundary; the API layer (Phase B) runs the validator instead.
Small additions recorded so they're not silent: `GuestRef.reasonCode` (PINNED / TRADE_OFF / NO_ROOM / OUTRANKED) and `stats.stoppedBy` on the result type; src/model.ts as a solver-internal file (#24 layout plus one).
Links: shared/seating/src/*, test/solver.test.ts, test/property.test.ts

---

## DECISION #34 — T12 checks minimality independently instead of a fixed "≤ 4 moved" bound (amends spec §9.2 T12)
Timestamp: 2026-12-19T14:30:00+05:30
Block: 2
Status: APPROVED
Question: In the approved OFFICIAL-400 plan all 8 accessible non-draught tables are full, and the Mehtas (6 units, 1 wheelchair, need warmth) must sit together at one. Freeing 6 units needs ≥ 5 guests to move before re-seating them, and 6 is the cheapest that works (the 5-guest option evicts a wheelchair grandparent with nowhere to go). The spec's "≤ 4" was an estimate written before the fixture existed.
  A) Independent minimality check: the test enumerates every accessible non-draught table and every set of whole household groups it could clear, re-seats each evicted group at a table with room (validator-checked), finds the minimum move cost of any such option, and asserts the solver's move cost (validator S5) is no higher; logs the "≤ 4 impossible" lower bound
     — pros: proves "fewest moves found" rather than a guess; honest README number; cons: more complex test; cost: ~25 min
  B) Change the fixture so the plan leaves warm accessible space — cons: tunes data to pass a test (breaks #16 rule 7); cost: ~15 min
  C) Bound ≤ 6 — pros: 1 line; cons: another magic number; cost: 1 min
Recommendation: A, because it checks the real promise (no cheaper fix existed) instead of a number.
Chosen: A
Rationale: Approved by Krupa.
Tradeoff accepted: The check covers the same move class the re-solve uses (clear one target table, re-seat each evicted household directly into free space). Longer cascades are not enumerated, so the claim stays "fewest moves found by the search", not a proven global minimum.
Reversibility: Reversible
Links: docs/SEATING_SOLVER_SPEC.md §9.2 (T12); shared/seating/test/resolve.test.ts

## BUILD NOTE (no new decision) — Phase A6 complete (branch feat/seating-resolve)
Timestamp: 2026-12-19T14:40:00+05:30
Block: 2
Status: RECORDED
What was built: src/resolve.ts (lexicographic re-solve), index.ts routes requests with `previous` to it, test/resolve.test.ts. 79/79 tests pass; type-check clean.
Why this way: Spec §6 as written, with #21.1's lexicographic objective implemented as an acceptance rule (move cost first, soft score only on ties) rather than a weighted sum, so warmth can never buy a move.
Alternative passed over: The simpler "free space or eject the smallest block" re-solve (Krupa chose full spec at the A5 checkpoint).
Small additions recorded: `SolveResult.movement` ({ moved, movedByFullSolve }) for the §6 metric; reason code KEPT_IN_PLACE.
Links: shared/seating/src/resolve.ts, src/index.ts, src/types.ts, test/resolve.test.ts; DECISION #34

## BUILD NOTE (no new decision) — Explanations + A7; Phase A complete (branch feat/seating-explain)
Timestamp: 2026-12-19T15:00:00+05:30
Block: 2
Status: RECORDED
What was built: src/explain.ts wired into solve and re-solve; `contention.summary`; test/explain.test.ts (T17), test/independence.test.ts (A7 + determinism guard); docs/study-briefs/block-2.md. 87/87 tests pass; type-check clean.
Why this way: Explanations are deterministic templates (#21.7), each line a checkable claim; architecture rules enforced as tests.
Alternative passed over: Snapshot-testing the explanation text. Rejected, because a snapshot proves the text didn't change, not that it's true.
Honest note: A planted S2-wording bug initially survived T17 because OFFICIAL-400 has no neighbouring incompatible pair; a 2-table case was added and now catches it.
Links: shared/seating/src/explain.ts, src/types.ts, src/solver.ts, src/resolve.ts, test/explain.test.ts, test/independence.test.ts

---

## DECISION #35 — Lambda code in a /backend package, bundled by CDK NodejsFunction (esbuild)
Timestamp: 2026-12-19T17:42:00+05:30
Block: 3 (Phase B)
Status: APPROVED
Question: Where does the Lambda code live, and how is it bundled, given that it must import /shared/seating/src by relative path (#1, #24)?
  A) New /backend package (own package.json, strict tsconfig, Vitest); handlers in backend/src/handlers/, helpers in backend/src/lib/; bundled at deploy by CDK NodejsFunction (esbuild follows ../../shared imports)
     — pros: same pattern as /shared/seating; one test runner (#21.8); testable without CDK; cons: a third node_modules; cost: ~20 min
  B) infra/lambda/ inside the CDK package — pros: one package; cons: mixes Jest and Vitest; CDK dependencies leak into handler tests; cost: ~15 min
  C) /backend compiled by tsc and zipped with lambda.Code.fromAsset — pros: no esbuild; cons: tsc can't cleanly bundle ../shared outside rootDir; cost: ~40 min
Recommendation: A
Chosen: A
Rationale: Krupa approved A. Matches the existing package pattern, keeps Vitest as the only handler test runner, and esbuild already resolves the solver's ESM ".js" specifiers to .ts sources.
Tradeoff accepted: A third node_modules folder; the bundle step only runs at deploy (Phase D), so the bundled path is first exercised then.
Reversibility: Reversible (cheap now, annoying after Phase C)
Links: backend/ (package.json, tsconfig.json, src/, test/); infra/lib (NodejsFunction wiring in Phase D)

---

## DECISION #36 — Caller identity from an HTTP API (v2) Cognito JWT authorizer; weddingId in the body
Timestamp: 2026-12-19T17:42:00+05:30
Block: 3 (Phase B)
Status: APPROVED
Question: How does the caller's identity (and weddingId) reach a handler, locally and in production?
  A) HTTP API (v2) + Cognito JWT authorizer; handlers read event.requestContext.authorizer.jwt.claims.sub; the harness builds the same v2 event with `sub` set; weddingId arrives in the JSON body and is never trusted until the membership check passes
     — pros: identical handler code locally and in production; cheaper, simpler API; stage throttling for cost guardrails; cons: locally the JWT signature is not verified; cost: ~15 min
  B) REST API (v1) + Cognito User Pools authorizer — pros: API keys and usage plans; cons: pricier, more config, different event shape; cost: ~25 min
  C) A plus locally signed JWTs verified by aws-jwt-verify — pros: exercises crypto locally; cons: a verification path production doesn't use; cost: ~45 min
Recommendation: A
Chosen: A
Rationale: Krupa approved A. The handler reads identity the same way in both environments; API Gateway does the signature check in production.
Tradeoff accepted: The local harness and the 403 test prove the membership logic, not JWT verification. This goes in the README under "known limits" (Krupa's instruction).
Reversibility: Reversible until the Phase D deploy
Links: backend/src/lib/http.ts (identity extraction), backend/src/harness.ts, README "known limits" (Phase D)

---

## DECISION #37 — AWS SDK v3 DocumentClient; endpoint and table names from environment
Timestamp: 2026-12-19T17:42:00+05:30
Block: 3 (Phase B)
Status: APPROVED
Question: Which DynamoDB access library, and how is the local endpoint configured?
  A) @aws-sdk/client-dynamodb + @aws-sdk/lib-dynamodb (DocumentClient); DYNAMODB_ENDPOINT env (http://localhost:8000 locally, unset in Lambda); table names from env (TABLE_*) so CDK can inject them; DynamoDB Local via the amazon/dynamodb-local Docker image
     — pros: official SDK, in the Lambda runtime; conditional writes and transactions first-class; cons: some verbosity; cost: ~15 min
  B) An ORM (ElectroDB / dynamoose) — pros: less boilerplate; cons: another dependency and abstraction; cost: ~30 min
  C) Raw client-dynamodb with hand marshalling — cons: noisy code; cost: ~25 min
Recommendation: A
Chosen: A
Rationale: Krupa approved A. Standard tool, and conditional writes / TransactWriteItems stay easy to read and explain.
Tradeoff accepted: Some request-building verbosity; table names must be passed through env in every environment.
Reversibility: Reversible
Links: backend/src/lib/db.ts, backend/src/lib/tables.ts

---

## DECISION #38 — Immutable plan versions; approval writes a new APPROVED version (keystone for History)
Timestamp: 2026-12-19T17:42:00+05:30
Block: 3 (Phase B)
Status: APPROVED
Question: How are seating plans versioned and approved, given that approval goes through POST /seating/validate (#21.2) and the plan being approved may differ from the stored draft after drag edits?
  A) Immutable versions: every solve, rsvp-late and approve writes a NEW item (SK "000001", "000002"…; next = latest + 1; PutItem with ConditionExpression attribute_not_exists, so a race returns 409, never a silent overwrite). Validate without `approve` writes nothing; with `approve: true` it re-validates against current tables and guests and, if clean, writes a new APPROVED version (basedOnVersion, approvedBy, approvedAt). Current plan = latest APPROVED version
     — pros: full history; nothing overwritten; drag edits need no extra endpoint; cons: one ~15 KB item per action; cost: ~30 min
  B) Approve updates the DRAFT item in place — cons: drag edits need a 4th save-draft endpoint; cost: ~40 min
  C) One "current plan" item overwritten each time — cons: loses history and basedOnVersion; cost: ~15 min
Recommendation: A
Chosen: A
Rationale (Krupa): #4 is the keystone. Immutable versions unlock the History tab and make concurrent approves visible (409) instead of silent.
Tradeoff accepted: Storage grows by one item per action (trivial at demo scale); "approval sets status/approvedBy/approvedAt" (§1.4) is realised on the new APPROVED item rather than by updating the draft.
Reversibility: Hard after real data exists; reversible now
Links: backend/src/lib/plans.ts, backend/src/handlers/validate.ts, docs/SEATING_SOLVER_SPEC.md §1.4

---

## DECISION #39 — Vitest integration tests in backend/test against DynamoDB Local (never skipped)
Timestamp: 2026-12-19T17:42:00+05:30
Block: 3 (Phase B)
Status: APPROVED
Question: Handler test runner, location, and DynamoDB Local lifecycle?
  A) Vitest in backend/test/ against DynamoDB Local started by one script (npm run db:up → docker run -p 8000:8000 amazon/dynamodb-local -inMemory); tests create tables under a per-run name prefix; if DynamoDB Local is unreachable, tests FAIL with a clear message (never skip)
     — pros: real conditional-write and transaction behaviour; simple; cons: start Docker first; cost: ~20 min
  B) Testcontainers — cons: extra dependency, flaky on Windows, slower; cost: ~35 min
  C) aws-sdk-client-mock — cons: no real conditional writes or transactions; cost: ~20 min
Recommendation: A
Chosen: A
Rationale: Krupa approved A. Tests real DynamoDB behaviour at the lowest Windows risk.
Tradeoff accepted: The developer starts DynamoDB Local before `npm test`; in-memory data is lost when the container stops (intended).
Reversibility: Reversible
Links: backend/test/*, backend/package.json (db:up, db:down)

---

## DECISION #40 — rsvp-late writes only a DRAFT carrying guestChanges; approval applies them atomically
Timestamp: 2026-12-19T17:42:00+05:30
Block: 3 (Phase B)
Status: APPROVED
Question: What does POST /seating/rsvp-late write? (If late guests are stored immediately, a Reject leaves stored guests disagreeing with the approved plan, and retries duplicate guests.)
  A) Write new guests AND a DRAFT plan in one TransactWriteItems — cons: after Reject, stored data fails the validator; retries duplicate; cost: ~25 min
  B) Write ONLY a DRAFT plan carrying `guestChanges` (added / declined / changed guests). Approving that draft (validate + approve, #38) applies the guest changes and writes the APPROVED plan in one TransactWriteItems. Reject = write nothing
     — pros: guests table always matches the approved plan; Reject is a true no-op; retries safe; cons: approve must handle guestChanges; cost: ~45 min
  C) Two requests (new add-guests endpoint, then re-solve) — cons: 4th endpoint, same inconsistency as A between calls; cost: ~40 min
Recommendation: B
Chosen: B
Rationale (Krupa): costs ~20 extra minutes but keeps the "stored data agrees with the approved plan" invariant from #21.2.
Tradeoff accepted: Approval is a transaction across two tables (guests + seating_plans); a DRAFT is only meaningful relative to its basedOnVersion, so approving a stale draft must be refused.
Reversibility: Reversible now; hard after Phase C wires the UI to it
Links: backend/src/handlers/rsvpLate.ts, backend/src/handlers/validate.ts, backend/src/lib/plans.ts

## BUILD NOTE (no new decision) — Phase B: seating API on DynamoDB Local; race bug found and fixed (branch feat/seating-api)
Timestamp: 2026-12-19T18:10:00+05:30
Block: 3 (Phase B)
Status: RECORDED
What was built: /backend package (#35): handlers solve / validate (check or approve) / rsvp-late; one wrapper that checks identity → body → membership before any wedding data is read (#11); immutable plan versions with conditional writes (#38); rsvp-late drafts carrying guestChanges, applied in the approval transaction (#40); seed script (OFFICIAL-400 → W-DEMO + an outsider in W-OUTSIDER, #21.10); local harness building HTTP API v2 events (#36); 29 Vitest integration tests against DynamoDB Local (#39). 29/29 pass (5 repeat runs green); solver package still 87/87.
Why this way: Every check the server makes (validator, staleness) runs on data that a conditional write then proves unchanged, so "stored data agrees with the approved plan" holds even under concurrent requests.
Alternative passed over: A lock / lease item per wedding. Rejected: dense version numbers plus attribute_not_exists already give optimistic concurrency with no extra item or expiry handling.
Honest note (bug found by a test): the first approve implementation checked staleness against `latestApproved` read at the start but took the new version number from `latestPlan` read later. Two simultaneous approvals of one draft both returned 201 (the race test failed: statuses 201, 201). Fix: `readSnapshot()` reads the newest version FIRST, then the approved plan and wedding data; any later write makes our put of latest + 1 fail with 409. Applied to all three handlers. Race test now: 201 + 409 VERSION_CONFLICT.
Not covered by a test: the 500 path where the solver's own plan fails the validator (would require planting a solver bug; not faked).
Small additions recorded: plan items carry `source` (SOLVE / RSVP_LATE / APPROVE), `createdAt`, and `movement`; explanations are returned in responses but not stored (size). Roles are stored on memberships but not enforced (any member may approve); revisit if needed.
Links: backend/src/**, backend/test/**, backend/package.json

## DECISION #41 — Landing page: Candlelight look (Hallmark "Spore"), Atropos as the one moving moment, static /landing
Timestamp: 2026-12-19T19:10:00+05:30
Block: Phase D (landing page), pulled forward at Krupa's request
Status: APPROVED
Question: How should the one-page demo site for judges look, what moves, and where does it live?
  Look: A) Night map (dark violet, Instrument Serif, plan-led)  B) Candlelight (coffee-black, Young Serif over Instrument Sans, one oyster pink, photo-led)  C) Golden hour (cream to sunset, Yeseva One, gold hairlines)
  Motion: A) Atropos (layered 3D tilt of the hero: photo, seating plan, label at different depths)  B) ShaderGradient (ambient colour field)  C) React Bits background
  Location: A) /landing as plain static HTML + CSS + JS, no build step  B) inside the Phase C app
Recommendation: Look A, Motion A, Location A
Chosen: Look B, Motion A, Location A
Rationale (Krupa): Candlelight feels like a winter wedding evening; Atropos gives the depth of the inspiration sites on the real product instead of on decoration; a static folder deploys to Amplify as-is.
Tradeoff accepted: The photo library has no Indian wedding photographs, so the photos are clearly swappable stand-ins (CC-licensed, credited) until Krupa supplies her own. Lenis smooth scroll + Atropos are loaded from a CDN (no bundler).
Honesty rules for the page: every number comes from running the real solver on the OFFICIAL-400 and LATE-RSVP fixtures (400 seated, 0 hard violations, 80 warm seats vs 96 needing warmth, late RSVP moves 6 vs 232 for a fresh solve) and is labelled as the demo wedding; no logos, reviews or deployment claims until deployed (#18).
Reversibility: Fully reversible (self-contained folder)
Links: landing/

## DECISION #42 — Landing split into four pages (amends #41's "one page")
Timestamp: 2026-12-19T20:05:00+05:30
Block: Phase D (landing page)
Status: APPROVED
Question: After seeing the hero, Krupa asked for the site to be split into pages. How?
  A) 4 pages: Home · How it seats · Late RSVPs · Try the demo
  B) 3 pages: Home · How it works · Try the demo
  C) 5 pages: A plus a separate "How it's checked"
Recommendation: A
Chosen: A
Rationale (Krupa): each hero rule gets room to be shown, and judges can jump straight to the demo.
Tradeoff accepted: nav and footer are repeated in four static HTML files (no build step); the 3D tilt stays on Home only, so the site still has exactly one moving moment. "Try the demo" carries two marked blanks (demo address, demo login) until Phase D deploys; no deployment claims before then (#18).
Reversibility: Fully reversible
Links: landing/index.html, landing/seating.html, landing/late.html, landing/demo.html

## DECISION #43 — Landing redesign: daylight sky-and-water theme, a CSS 3D wedding gate entrance, the real solver running in the page
Timestamp: 2026-12-19T21:10:00+05:30
Block: Phase D (landing page)
Status: APPROVED
Question: Krupa wants the site to open like messy-but-us.life (a palace gate that opens into the site), in that theme, and visitors able to use every feature. How?
  Gate: A) CSS 3D gate (own carved arch, two leaves swing open on scroll, camera passes through)  B) three.js scene (~600 KB)
  Theme: A) winter dusk sky and water  B) daylight sky over still water, cream and gold, Cormorant-style serif (like the reference)  C) keep Candlelight
  Features: A) bundle shared/seating into the page so visitors seat the 400, read why, add the late family, approve or reject  B) link to the real app once deployed
Recommendation: Gate A, Theme A, Features A
Chosen: Gate A, Theme B, Features A
Rationale (Krupa): the gate entrance and daylight palette are the feel she wants; judges can try every feature without a server.
Tradeoff accepted: supersedes #41's Candlelight look and Atropos tilt. The gate and its ornament are drawn by us, not copied from the reference (its palace, peacocks and Ganesh art are its own). The solver bundle is built one-off with `npx esbuild` (nothing added to package.json); the page says plainly it runs in the visitor's browser on made-up guests, and is not the deployed app (#18).
Reversibility: Fully reversible (self-contained folder; the solver source is untouched)
Links: landing/

## DECISION #44 — Landing: night courtyard, a Pheras stage with drawn people and peacocks, a 3D hall with real chairs (amends #43)
Timestamp: 2026-12-19T22:05:00+05:30
Block: Phase D (landing page)
Status: APPROVED
Question: Krupa does not want the sky-and-clouds look; she wants wedding scenes with people and peacocks, and seating shown as actual seats in 3D, scrolled like messy-but-us.life. How?
  Backdrop: A) night courtyard (indigo, diyas, marigold, rani pink, gold)  B) sandstone haveli at dusk  C) wedding-card ivory
  Event stages (multi): Haldi (families together) / Mehendi (elders warm) / Sangeet (feuds apart) / Pheras (everyone seated, then the hall and the late family)
  People: A) stylized SVG figures drawn by Claude (bride, groom, peacocks, mandap)  B) objects only
  3D seating: A) fly over a tilted hall of round tables with their real chairs, scroll-driven  B) tilt on hover only
Recommendation: A, all four events, A, A
Chosen: A; Pheras only; A; A
Rationale (Krupa): the shaadi feel with people and peacocks; seats a judge can see, not dots in a grid.
Tradeoff accepted: the figures are hand-drawn SVG, stylized and faceless, not illustrator quality; they are our own drawings (none of the reference site's art), replaceable by Krupa's illustrations or photos. Supersedes #43's daylight sky photo (removed). The home page now loads the solver bundle too, so the 3D hall shows the real plan (chairs coloured by who sits there) and the real late-RSVP moves. Hallmark's "no drawn illustrations" default is overridden by Krupa's request.
Reversibility: Fully reversible
Links: landing/

## DECISION #45 — The UI reads a wedding through a 4th endpoint, POST /seating/state (scope change to #18)
Timestamp: 2026-12-19T21:45:00+05:30
Block: 4 (Phase C)
Status: APPROVED
Question: How does the Seating screen load tables, all guests (including pending and declined), the current APPROVED plan and any newer DRAFT? None of the three #18 endpoints returns all of that.
  A) POST /seating/state { weddingId } → { tables, guests, approved, draft (newest DRAFT newer than approved), versions: [{planVersion, status, source, createdAt}] }, through the same membership wrapper and ordered snapshot read — pros: one call loads the screen; wrapper unchanged; versions ready for History; cons: POST for a read; cost: ~25 min
  B) GET /seating/state?weddingId=… — pros: REST-correct; cons: wrapper must parse query strings; cost: ~35 min
  C) No endpoint; UI reads fixture JSON — cons: screen disagrees with the database after a late RSVP; a fake data path
Recommendation: A
Chosen: A
Rationale (Krupa): reuses the tested wrapper; one honest source of truth for the screen.
Tradeoff accepted: #18's "three endpoints" becomes four; POST is used for a read so every seating route shares one body-based wrapper.
Reversibility: Reversible
Links: backend/src/handlers/state.ts

## DECISION #46 — Local UI reaches the real handlers through backend/src/devServer.ts (node:http, no dependency)
Timestamp: 2026-12-19T21:45:00+05:30
Block: 4 (Phase C)
Status: APPROVED
Question: How does the browser reach the handlers locally, with no SAM CLI and no AWS yet?
  A) devServer.ts on :3001 turns POST /seating/* into apiEvent() calls on the real handlers; the Vite proxy forwards /seating; the UI uses relative paths, with an API base URL env var for Phase D — cost: ~30 min
  B) serverless-offline — cons: new framework config, doesn't match CDK; cost: ~60 min
  C) Deploy to AWS first — cons: blocked on AWS details
Recommendation: A
Chosen: A
Rationale (Krupa): no dependency; the browser code is identical to production.
Tradeoff accepted: a local-only server to keep honest; it never runs in AWS.
Reversibility: Reversible
Links: backend/src/devServer.ts, app/vite.config.ts

## DECISION #47 — No identity code in the UI before Cognito: devServer injects sub = local-demo-user
Timestamp: 2026-12-19T21:45:00+05:30
Block: 4 (Phase C)
Status: APPROVED
Question: Where does the JWT `sub` come from in the browser before Phase D's Cognito?
  A) x-dev-user header + a UI user switcher — cons: close to the multi-family UI #18 excludes
  B) devServer always injects sub = local-demo-user; it refuses to start unless DYNAMODB_ENDPOINT is localhost
  C) Cognito now — cons: blocked on AWS; pulls Phase D forward
Recommendation: B
Chosen: B
Rationale (Krupa): stays inside #18; nothing dev-only in the UI to strip later.
Tradeoff accepted: the browser cannot show a 403 locally; the backend tests prove it (#21.10).
Reversibility: Reversible
Links: backend/src/devServer.ts

## DECISION #48 — /app as its own Vite + React + TS package; the browser imports only the validator from shared/seating
Timestamp: 2026-12-19T21:45:00+05:30
Block: 4 (Phase C)
Status: APPROVED
Question: App package layout, and how the browser gets the validator for drag checks (#21.2).
  A) /app package: Vite + React + TS, Tailwind v4, shadcn, React Router, plain fetch in api.ts. app/src/lib/seating.ts re-exports ONLY validate + types + config from ../shared/seating/src (Vite server.fs.allow); never fixtures (node:fs). A test asserts no solver/resolve code reaches the browser bundle — cost: ~45 min
  B) A + TanStack Query — cost: ~55 min
  C) A, validator copied at build time — cons: two copies drift
Recommendation: A
Chosen: A
Rationale (Krupa): the drag check is the server's own validator, not a copy; short dependency list.
Tradeoff accepted: a fourth node_modules. Krupa's direction (same message): landing/ is her UI reference, not code — /app matches its look (night palette from landing/tokens.css, Cormorant Garamond + Instrument Sans, gold accents, the hall's round tables with chairs) so landing → app feels like one product. landing/ is not deleted, its vendor/ files are not bundled into /app, and /app is not built on demo.html. landing/tokens.css values are ported into the Tailwind v4 @theme; shadcn primitives are restyled to those tokens. Supersedes HANDOVER §7's marigold/maroon/sandstone palette and Fraunces/Inter for /app.
Reversibility: Reversible (cheap now)
Links: app/

## DECISION #49 — Venue map as positioned HTML tables; drag via @dnd-kit/core
Timestamp: 2026-12-19T21:45:00+05:30
Block: 4 (Phase C)
Status: APPROVED
Question: How are 42 tables drawn and how does dragging a guest work (validator on drop, snap-back on a hard break)?
  A) Absolutely positioned HTML tables from (x, y) + @dnd-kit/core — pros: keyboard and touch drag built in; cost: ~2.5 h
  B) SVG + hand-written pointer drag — cost: ~3.5 h
  C) Native HTML5 drag-and-drop — cons: no touch, poor keyboard support
Recommendation: A
Chosen: A
Rationale (Krupa): accessible, reliable drag is worth one small dependency.
Tradeoff accepted: one dependency (@dnd-kit/core).
Reversibility: Reversible until the map is built
Links: app/src/

## DECISION #50 — Guest input: households added through the late-RSVP form; "Start a new wedding" creates an empty wedding; CSV import is Phase 2
Timestamp: 2026-12-19T21:45:00+05:30
Block: 4 (Phase C)
Status: APPROVED
Question: Nothing lets a family enter their own guests, families, feuds or venue; all data comes from the seed script. How does a real user give their input?
  A) Spreadsheet (CSV) import + venue form, POST /seating/import with row-level errors — cost: ~2.5 h
  B) In-app guest editor — cost: ~2 h
  C) Keep only the seeded demo; import as future work — cost: 0
Recommendation: A
Chosen: between B and C (Krupa's own):
  - The seeded Patil wedding (W-DEMO, OFFICIAL-400) stays the default demo state (HANDOVER §6/§12).
  - A "Start a new wedding" entry point on landing/ opens an empty wedding in /app.
  - The late-RSVP form accepts several households in one submission, so a family builds a guest list one household at a time (rsvp-late already takes up to 50 guests per call).
  - Full CSV import goes to the README as Phase 2, with its schema documented.
Sub-decisions (asked 21:41, all recommended options chosen):
  1) Creation: a 5th endpoint, POST /seating/wedding. It creates a new weddingId, makes the caller OWNER, copies the 42-table demo hall, and writes an empty APPROVED v000001 so rsvp-late works with no handler change (Alternatives: a venue form, +1.5 h; rsvp-late full-solving when nothing is approved, which changes Phase B's tested 409.)
  2) IDs: the browser generates guestId / householdId (short random), so "keep apart from" can point at guests added in the same submission; the server checks only format and duplicates, as now. (Alternative: server-assigned, +40 min.)
  3) Routing: /w/:weddingId; / redirects to the Patil wedding. (Alternative: ?wedding=.)
Rationale (Krupa): gives real users a path without blowing the Phase C budget.
Tradeoff accepted: a family types guests in household by household (no bulk import); every new wedding gets the same hall; #18's endpoints become five. Under #47 every local wedding belongs to local-demo-user; in Phase D new weddings belong to whoever is signed in.
Reversibility: Reversible
Links: backend/src/handlers/createWedding.ts, landing/, app/, README (Phase D)

## BUILD NOTE (no new decision) — Phase C part 1: state + create-wedding endpoints, devServer, /app scaffold (branch feat/seating-ui)
Timestamp: 2026-12-19T22:35:00+05:30
Block: 4 (Phase C)
Status: RECORDED
What was built: POST /seating/state (#45) and POST /seating/wedding (#50.1); devServer (#46, #47); /app scaffold in landing/'s design language (#48) showing the hall read-only. Backend 39/39 tests (10 new) against DynamoDB Local; app bundle guard 3/3; typecheck clean in both packages. Browser check: Patil wedding with an approved plan, an empty new wedding, and the 403 page.
Small choices made inside the decisions:
  - The wedding's display name lives on the membership item (weddingName), so /seating/state needs no extra table. Seed names W-DEMO "The Patil wedding".
  - A `stale` flag on the state's draft was written and then removed: a draft newer than the approved plan is always based on it, so the flag could never be true (dead, untestable code).
  - Error handling split into apiHandler (shared) + seatingHandler (adds the membership check), because createWedding cannot have a membership yet.
  - The bundle guard can't yet assert the validator IS in the bundle (nothing imports it until drag lands); it will once drag uses validate().
Open for Phase D: any signed-in user can create unlimited weddings (each one is 44 small items). Add a per-user cap or rate limit with the cost guardrails.
Links: backend/src/handlers/state.ts, backend/src/handlers/createWedding.ts, backend/src/devServer.ts, app/

## DECISION #51 — Dragging a chair moves the guest's whole household (clarifies spec §10 "drag a guest")
Timestamp: 2026-12-19T23:06:00+05:30
Block: 4 (Phase C)
Status: APPROVED
Question: On the hall map, what moves when a guest's chair is dropped on another table? H4 keeps households together, so moving one member of a 2+ household alone always breaks H4 and snaps back.
  A) The whole household moves; the browser validator checks the result; a hard break shows the rule ID, name and reason in red and snaps back — pros: hand edits are actually possible; the uncle demo shows a clean H3; cost: same
  B) Only the dragged guest moves (spec literal) — cons: every drag of a family member snaps back with H4; only single guests can be moved by hand
Recommendation: A
Chosen: A
Rationale (Krupa): chose the recommendation.
Tradeoff accepted: a family can't split a household by hand on the map (they'd have to change the guest's household in the form). Spec §10's "drag a guest" now means "drag a guest, and their household comes along".
Reversibility: Reversible
Links: app/src/components/Hall.tsx, app/src/pages/SeatingPage.tsx
