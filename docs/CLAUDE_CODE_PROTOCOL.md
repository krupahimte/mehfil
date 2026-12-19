# Claude Code Build Protocol — Mehfil

**Purpose:** This document is read by Claude Code (or any assistant) at the start of every build session. It governs HOW decisions are made, HOW tradeoffs are surfaced, and HOW the decision log is kept — so that Krupa can study the project end-to-end as if she wrote it.

**Related docs:**
- `BUILD_PLAN.md` — what is being built and why (strategy)
- `DECISION_LOG.md` — running record of every decision made (append-only)
- `FILE_INDEX.md` — what every file contains, prerequisites, how to study it (updated as files are created)

---

## 1. Core principles for Claude Code

### Principle A: Ask before deciding anything non-trivial
Even if "obvious," Claude Code **must ask Krupa** before:
- Choosing a library when more than one would work (e.g., Zustand vs Redux vs Context)
- Choosing an AWS service when more than one would work (e.g., Step Functions vs raw SQS chain)
- Choosing an architecture pattern (event sourcing vs CRUD; CQRS vs single-model; Saga vs 2PC)
- Choosing a data model shape (single-table vs multi-table DynamoDB; partition key design)
- Choosing an auth flow (Cognito Hosted UI vs Amplify UI vs custom)
- Naming anything the user will see (tool names, agent names, prompt phrasing)
- Spending more than 15 min debugging without consulting

**Format for every ask:**

```
DECISION NEEDED: <one-line title>

Context: <2-3 sentences>
Options:
  A) <option> — pros: <...>; cons: <...>; cost: <time to build>
  B) <option> — pros: <...>; cons: <...>; cost: <time to build>
  C) <option> — pros: <...>; cons: <...>; cost: <time to build>
Recommendation: <letter> because <one-line reason>
Reversibility: <reversible / hard-to-reverse / one-way door>
```

Krupa replies with the chosen letter (or "C with modification: ..."). Claude Code then logs the decision in `DECISION_LOG.md` BEFORE writing code.

### Principle B: Narrate tradeoffs, not conclusions
Every time Claude Code finishes a step, it writes a 2-3 sentence note explaining:
- WHAT was built (one sentence)
- WHY it was built this way (one sentence)
- WHAT alternative was passed over and WHY (one sentence)

This note appears in the chat (so Krupa reads it) AND is appended to `DECISION_LOG.md`.

### Principle C: Pre-flight check before every file
Before creating any new file, Claude Code states in chat:
```
CREATING: <path>
PURPOSE: <one sentence>
PREREQUISITES TO UNDERSTAND:
  - <concept 1 — link or 1-line explanation>
  - <concept 2 — link or 1-line explanation>
DEPENDS ON: <files that must exist / env vars / AWS resources>
WHAT KRUPA SHOULD STUDY HERE: <1 sentence>
```

After the file is written, it appends an entry to `FILE_INDEX.md`.

### Principle D: Chunked commits with intent messages
Every logical unit of work ends with a git commit whose message reads:
```
<type>(<scope>): <what>

WHY: <one-sentence rationale>
TRADEOFF: <what we gave up>
```

Example:
```
feat(cascade): add Step Functions saga for muhurat shift

WHY: Need coordinated multi-vendor updates with compensating actions on failure.
TRADEOFF: More AWS-specific than a custom orchestrator; harder to port off AWS.
```

Commits happen at the end of every block (minimum) and after any debugging that took > 10 min.

### Principle E: Study-mode summaries
At the end of every 3-4 hour block, Claude Code writes a "study brief" to `/docs/study-briefs/block-N.md` containing:
- What was built in this block
- Which files were touched (with short per-file summary)
- Which decisions were made (link to DECISION_LOG entries)
- What concepts Krupa should review before the next block
- Three questions Krupa could be asked about this block in an interview + model answers

### Principle F: No silent changes
If Claude Code must change a decision that was already logged (e.g., switching libraries mid-build), it:
1. Stops and asks Krupa
2. Logs the reversal with reason
3. Updates `FILE_INDEX.md` for affected files

### Principle G: Honest limits
If Claude Code cannot do something (AWS quota, credentials missing, service down, out of context):
- Stop. Say so plainly. Do not fake-progress.
- Suggest the smallest workaround.
- Never pretend an API call succeeded.

---

## 2. Decision domains — specifics for Mehfil

These are the decisions Claude Code will hit during the build. Krupa should think about her preference for each; defaults are shown but every one is a question Claude Code must ask when it arises.

### D1 — Repository shape
- Monorepo (app + infra in one repo) vs split repos
- **Default:** Monorepo with `/app` (Next.js) and `/infra` (CDK) and `/docs`

### D2 — Next.js hosting
- Amplify Hosting vs manual S3+CloudFront
- **Default:** Amplify Hosting (CI/CD out of the box)

### D3 — Authentication
- Amplify Auth UI (fast) vs raw Cognito Hosted UI vs custom
- **Default:** Amplify Auth UI — fastest path to working auth

### D4 — DynamoDB design
- Single-table design vs multi-table
- **Default:** Multi-table for this hackathon — simpler to reason about; single-table requires too much upfront thinking given time

### D5 — Agent framework
- Raw Bedrock Agents vs Strands vs LangChain
- **Default:** Bedrock Agents native — fewer moving parts, aligns with AWS judging

### D6 — Agent handoff
- Multi-agent system with separate Bedrock Agents per role vs one agent with role switching
- **Default:** One agent with role injection (faster to build in hackathon). Document the tradeoff loudly.

### D7 — WebSocket vs polling
- API Gateway WebSocket vs client polling
- **Default:** WebSocket — the demo moment (cascade) requires realtime feel

### D8 — Event sourcing scope
- Full event sourcing with replay from scratch vs "append events but also update projection directly" (lite)
- **Default:** Lite version — write events AND update projection in same Lambda. Full event sourcing is ideal but risks timeline.

### D9 — Specialist agents count
- 5 specialists (Pandit, Caterer, Decor, Photo, Logistics) vs 3 (Pandit, Caterer, Decor)
- **Default:** 3 for P0; add 2 in P1 only if ahead

### D10 — Vendor comms
- Real SES + Twilio with real credentials vs mocked with "would send" log
- **Default:** Real SES to Krupa's own email + mocked SNS (Twilio costs money)

### D11 — MCP server
- Build vs skip
- **Default:** Build if Block 5 completes with 90 min to spare; else skip

### D12 — Styling
- Tailwind + shadcn vs plain CSS vs Chakra
- **Default:** Tailwind + shadcn — fastest path to polished UI

### D13 — Observability depth
- Full X-Ray + CloudWatch dashboard vs just CloudWatch Logs
- **Default:** X-Ray enabled on all Lambdas + 6-panel dashboard — this is a resume differentiator

### D14 — Eval harness
- Ship with evals vs skip
- **Default:** Ship 15-case CSV. Non-negotiable for the README.

### D15 — Panchang data source
- Public Drik Panchang scrape vs hardcoded sample data vs API
- **Default:** Hardcoded sample data for 5 dates (enough for demo); mention real source in README as "would integrate Drik Panchang API in production"

### D16 — Error-handling verbosity
- Try/catch everywhere vs trust the happy path + log
- **Default:** Try/catch with structured error logs + DLQ on side effects. Happy-path only for UI-local state.

### D17 — Test coverage
- Unit + integration + load vs happy-path smoke only
- **Default:** Unit tests for cascade logic + constraint solver (deterministic; worth testing). Smoke test for auth flow. Load test as a 15-minute final step for the dashboard numbers.

### D18 — README length
- Short (3 paragraphs) vs comprehensive (what we're writing: architecture + system-design concepts + eval results + resume line)
- **Default:** Comprehensive. The README is the primary artifact after the live demo.


### D19 — Amazon Connect region
- us-east-1 vs ap-south-1 (Mumbai)
- **Default:** ap-south-1 (lower latency for Indian callers)
- Tradeoff: some Bedrock models are only in us-east-1; may need cross-region invocation

### D20 — Voice agent architecture
- Amazon Lex-fronted vs Lambda-handled custom conversational loop
- **Default:** Lambda loop (more flexible for Bedrock integration, less rigid than Lex intents)
- Tradeoff: more code to maintain; Lex gives built-in dialog management

### D21 — Voice synthesis
- Polly Neural vs Polly Long-Form vs Polly Generative
- **Default:** Polly Neural (cheaper, lower latency, sufficient quality for conversational use)
- Tradeoff: less natural-sounding than Generative for long elder summaries

### D22 — Vendor-call consent
- Before calling any real vendor, require the family to tap "I confirm this vendor consented to AI calls."
- **Default:** Enforced for every call
- Tradeoff: adds friction; mitigated by one-time per-vendor consent

### D23 — Call recording policy
- Store full audio in S3 vs transcript only
- **Default:** Transcript + 30-sec call opening audio only (for voice verification); delete full audio after 24h
- Tradeoff: loses full audit trail; mitigated by complete transcript retention

### D24 — Scam-vendor database source
- Seeded CSV of 50 scrape-sourced examples vs live API vs Bedrock-generated synthetic examples
- **Default:** Seeded CSV for hackathon; live scraping noted as future work
- Tradeoff: limited coverage; mitigated by honest "beta — expanding database" disclaimer in UI

### D25 — Multi-religion KB structure
- One big tradition-tagged document vs 6 separate KB namespaces
- **Default:** Tradition-tagged metadata within one KB (simpler)
- Tradeoff: requires metadata filtering on retrieval; mitigated by OpenSearch filter query

### D26 — Family-level data isolation mechanism (posed in session 1 as "D19"; renumbered to avoid clash)
- Memberships table checked per request by JWT `sub` vs pre-token-generation Lambda claims vs Cognito group per wedding
- **Default:** Memberships-table lookup in every Lambda + WebSocket authorizer (no stale-token bugs)

### D27 — Primary application region (posed in session 1 as "D20"; renumbered; related to D19)
- us-east-1 vs ap-south-1 vs split
- **Default:** us-east-1 (widest Bedrock coverage)

### D28 — Frontend framework (posed in session 1 as "D21"; renumbered; revisits BUILD_PLAN §9 and DECISION #2)
- React + Vite SPA vs Next.js 15 (SSR) vs Next.js static export
- **Default:** React + Vite SPA on Amplify Hosting static mode (no SSR/route handlers needed; all data via API Gateway)


### D29 — Knowledge Base vector store (ask before Phase 4)
- OpenSearch Serverless (planned) vs a lower-cost vector store supported by Bedrock Knowledge Bases (to be verified in us-east-1 at the Phase 1 gate) vs no vector store (ritual JSON read directly by the tool)
- Note: OpenSearch Serverless bills per OCU-hour from the moment the collection exists; check current pricing at the Phase 1 gate before creating it

---

## 3. What Claude Code logs (so Krupa can study later)

Every decision logged into `DECISION_LOG.md` with this schema:

```
## DECISION #<N> — <title>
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

Every file logged in `FILE_INDEX.md` with this schema:

```
## <path>
Created: <block N>
Purpose: <one sentence>
Reads: <files it imports>
Written by: <who / which decisions led to this>
Key concepts to study: <bullets>
Interview questions this file could answer:
  - Q: <...>
    A: <...>
```

---

## 4. Rhythm for Krupa — how to interact

- Read every `DECISION NEEDED` block, reply with the letter + any modification
- Skim the "What was built" notes after each step — this is your learning
- At the end of each block, read the study brief (`/docs/study-briefs/block-N.md`) BEFORE sleeping or starting next block
- At the end of day, do a 5-minute scan of `DECISION_LOG.md` to lock in the decisions in memory
- Before the demo video recording, read `FILE_INDEX.md` top to bottom once — you will be able to answer "walk me through the architecture" perfectly

---

## 5. Error-recovery protocol

If a build step fails:
1. Claude Code reports the exact error + which file/line
2. Proposes 2-3 recovery options with time estimates
3. Krupa picks
4. Decision logged as a "recovery" entry

If AWS credentials, quota, or region issues arise:
- Do NOT retry blindly
- Report the exact error + which service
- Suggest the fix (switch region, request quota, use different service)
- Krupa decides; logged

---

## 6. Stop conditions — when to pause and reset

Claude Code MUST stop and alert Krupa if any of these happen:
- 30+ minutes on one bug
- Any security concern (credential leak, open bucket, etc.)
- Any irreversible action about to happen (destroy resources, overwrite data)
- Any decision that contradicts an entry in `DECISION_LOG.md`
- Context window nearing exhaustion
- Hackathon rules violation suspected

---

## 7. First message from Claude Code at session start

Claude Code opens every session with:

```
SESSION START
Current block: <N>
Time remaining to submission: <HH:MM>
Last decision logged: <#NN — title>
Files pending: <none / list>
Blockers from last session: <none / list>
Proposed next steps (in order):
  1. <step>
  2. <step>
  3. <step>
Shall I proceed with step 1? (yes / no / modify)
```

Krupa replies with "yes" or modifications. Claude Code never silently starts.

---

## 8. Hand-off at end of session

Every session ends with Claude Code writing to `/docs/session-handoff.md`:
- What was completed
- What is in progress (and the exact next step to resume)
- Open questions for Krupa
- Any new files in `FILE_INDEX.md` since last handoff
- Any new decisions in `DECISION_LOG.md` since last handoff
- Time check: minutes left till submission

Krupa reads this before next session.
