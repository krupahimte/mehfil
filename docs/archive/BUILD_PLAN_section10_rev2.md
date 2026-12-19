# Archived — BUILD_PLAN §10–§11, revision 2 (Decision #8)

> Superseded by DECISION #16 on 2026-12-19 ~12:15 IST. Kept for history; see docs/BUILD_PLAN.md §10–§11 for the live schedule.

## (archived) 10. Execution schedule — realistic, dependency-ordered (Decision #8)

Written 2026-12-19 ~11:50 IST, ~30h before submission. Replaces the block-by-block feature list (archived at `docs/archive/BUILD_PLAN_section10_rev1.md`). Blocks 7–8 (video, submit) keep their times.

### Minimum Viable Demo (MVD): if any of these fail, nothing else matters
1. **Public URL.** A judge signs in with a seeded demo account and lands on a wedding in the three-pane UI.
2. **Family isolation, proven.** Demo account B cannot read wedding A (API returns 403; WebSocket refuses to connect). Covered by a smoke test.
3. **Multilingual chat.** Hindi/Marathi/English message → Translate → Family Conductor replies live over WebSocket, seen in two browsers at once.
4. **Muhurat cascade.** "Shift muhurat 40 min" → Step Functions saga → Officiant / Caterer / Decor cards re-time with a CSS pulse → family approval → events appended (audit trail visible).
5. **One vendor call (F1).** A specialist "calls" a vendor (real Connect call, or a clearly labelled in-browser simulation) → transcript → commitment drafted → family approves → vendor card updates. Never auto-commits.
6. **Tradition-aware officiant (F7).** The tradition picked at onboarding changes the Officiant's role and ritual sequence (6 traditions seeded, 2 shown in the demo).
7. **Demo video + README.**

**Demo path target** = MVD + G1 (seating proposals with risk scores) + R1 (RSVP, Twilio mocked) + Polly Hindi status card + X-Ray, a minimal dashboard and a 15-case cascade eval.

**Stretch** (only after the demo path is tested end-to-end, in the order Krupa chooses): R3, F4 (synthetic), G3, G4, F3 dashboard, F3 scheduled calls, R2, F2, vendor PDF brief, Comprehend intent, Transcribe mic in chat, MCP server, remaining P1/P2.

### Dependency chain
```
AWS creds ─► Phase 1 gate ─► Phase 2 foundation (auth, tables, memberships, REST)
                 │                     │
                 │                     ├─► Phase 3 realtime chat + Conductor ─► Phase 4 F7 KB ─► Phase 5 specialists + cascade
                 │                     │                                                               │
                 └── Connect GO/NO-GO ─┴───────────────────────────────────────────────► Phase 6–7 F1 vendor call
                                       ├─► Phase 8 G1 seating (needs guests + Seating Agent topology from D6)
                                       └─► Phase 9 R1 RSVP (needs rsvps table; feeds F1 caterer brief)
Phases 6–9 ─► FREEZE ─► Phase 10 hardening ─► Phase 11 README ─► Block 7 video ─► Block 8 submit
```
Decisions needed just before their phase: D6 (before Phase 3), D25 + vector store (before Phase 4), D20–D23 (before Phase 6), D19 (at Phase 1 gate).

### Schedule
| Phase | Time (IST) | Hours | Work | Depends on | Done when |
|---|---|---|---|---|---|
| 0 | Dec 19 12:00–12:45 | 0.75 | Scaffold `/app` (Vite + React + TS + Tailwind v4 + shadcn + React Router). **Krupa in parallel:** install AWS CLI, configure credentials, request Bedrock model access in us-east-1 | D12, D28 | App runs locally; `aws sts get-caller-identity` works |
| 1 | 12:45–13:30 | 0.75 | **Feasibility gate (30 min + 15 buffer):** us-east-1 availability (Bedrock Agents + models, KB + vector store, Polly Neural Hindi, Transcribe Hindi streaming, Translate, Connect); Connect test (instance, number, outbound call to Krupa's phone, India calling limits); `cdk bootstrap` | Creds | GO / NO-GO for real telephony logged as a decision |
| 2 | 13:30–16:00 | 2.5 | Foundation: CDK data stack (events, wedding_state, connections, idempotency, chat, vendors, memberships), Cognito, REST API + Cognito authorizer, membership helper, create-wedding (with tradition) + get-wedding; Amplify `<Authenticator>`; first Amplify deploy (**needs Krupa's commit + push**) | Phase 1, D4, D26, D3 | Sign up → create wedding → second user gets 403, on the public URL |
| 3 | 16:00–19:00 | 3 | WebSocket API + `$connect` membership authorizer + fan-out; chat Lambda → Translate → Conductor Bedrock Agent (tool stubs); three-pane shell; agent-activity feed | Phase 2, D6 | Marathi "Hi" → reply < 3 s, visible in two browsers |
| 4 | 19:00–20:00 | 1 | F7: 6-tradition ritual JSON + metadata → S3 → KB ingest; Officiant role injection | Phase 3, D25 | Sikh wedding → Granthi / Anand Karaj sequence |
| — | 20:00–20:30 | 0.5 | Break | | |
| 5 | 20:30–23:30 | 3 | Specialists (per D6); deterministic shift solver + unit tests (seed of the eval); Step Functions saga with approval + compensation; event store + projector; idempotency keys; CSS pulse | Phases 3–4 | "Shift muhurat 40 min" → 3 cards update ≤ 5 s → approve → events logged |
| 6 | 23:30–01:00 | 1.5 | F1 part 1: call-log model, commitment extraction, approval card, SES plain-text draft fallback; call engine per gate (Connect outbound flow or labelled simulation) | Phase 5, Phase 1 result, D20–D23 | Text-only call transcript → commitment card |
| — | 01:00–06:30 | 5.5 | **Sleep (not negotiable)** | | |
| 7 | Dec 20 06:30–08:30 | 2 | F1 part 2: live Hindi voice loop (Transcribe ↔ specialist ↔ Polly) end-to-end; Polly Hindi "today's status" card (same TTS pipeline) | Phase 6 | Caterer call → transcript → approve → vendor card updated; status card plays |
| 8 | 08:30–10:00 | 1.5 | G1: 400-guest grid with drag-drop + conflict highlight; Seating Agent "Propose layout" → 3 proposals with per-guest risk scores (deterministic solver builds layouts, agent explains) | Phase 2, D6 | 3 proposals render; drag override persists |
| 9 | 10:00–11:00 | 1 | R1 (Twilio mocked): "Send invites" via mocked sender; simulated guest replies → webhook Lambda → `rsvps` → live per-event counts + dietary rollup → feeds caterer brief | Phase 2, Phase 3 | Simulated "Yes + Jain" → count + rollup update live |
| **FREEZE** | **11:00** | | **No new features after this; bug fixes only** | | |
| 10 | 11:00–12:45 | 1.75 | Hardening: seed 2 demo accounts + demo wedding; end-to-end smoke on the public URL (incl. cross-wedding 403); X-Ray on all Lambdas; minimal CloudWatch dashboard; 15-case cascade eval; **recount deployed services** | All above | Smoke passes from a fresh browser |
| 11 | 12:45–13:30 | 0.75 | README: architecture diagram, 6 system-design concepts, eval results, honest resume line | Phase 10 | README reviewed by Krupa |
| Block 7 | 13:30–16:00 | 2.5 | Demo video (recording starts 13:30 no matter what) | | |
| Block 8 | 16:00–18:00 | 2 | Submit by 17:00; 1h buffer | | |

**Slack:** none built in before the freeze. The checkpoints in §11 are how we absorb overruns. Stretch features run only between a green demo path and the 11:00 freeze, or not at all.


## (archived) 11. Cut lines (if behind): checkpoint-driven (Decision #8)

**Already cut (Decision #5):** Framer Motion animation (→ static CSS pulse), Photographer specialist, Logistics specialist, Textract PDF ingest.
**Not started until the demo path is green (Decision #8):** F2, F3, F4, G3, G4, R2, R3, vendor PDF brief, Comprehend, Transcribe mic in chat, MCP, all P1/P2.

Each checkpoint is a time when Claude Code stops, reports status, and, if behind, applies the listed cut **after Krupa confirms** (logged as a recovery decision).

| Checkpoint | Time (IST) | If not done | Cut applied |
|---|---|---|---|
| CP0 | Dec 19 13:30 | Connect blocked or not test-callable | F1 uses the **labelled in-browser simulation** (Transcribe + Polly + Bedrock loop). If Bedrock Agents/models are blocked → report; fallback is a Converse-API conductor in Lambda |
| CP1 | 16:00 | Foundation not on the public URL | Keep building locally; switch Amplify to manual (zip) deploy later; isolation test still mandatory |
| CP2 | 19:00 | Chat + Conductor not working | Translate limited to Hindi + English; D6 falls back to its simplest option |
| CP3 | 20:00 | KB not ingested | F7 ships as ritual JSON read directly by the Officiant tool (no vector search); Bedrock KB + vector store become stretch |
| CP4 | 23:30 | Cascade not working | Drop the compensation branch (approve path only); **never drop the cascade itself** |
| CP5 | 01:00 | Anything | Stop and sleep. Write `docs/session-handoff.md` |
| CP6 | Dec 20 08:30 | F1 voice loop not end-to-end | F1 ships as simulation with text transcript; keep the approval card |
| CP7 | 10:00 | G1 proposals not working | Ship drag-drop + conflict highlight only; proposals → stretch |
| CP8 | 11:00 | R1 not working | RSVP dashboard on seeded data only |
| FREEZE | 11:00 | — | Bug fixes only |
| CP9 | 12:45 | Dashboard/eval incomplete | Keep X-Ray + eval unit tests; drop dashboard polish |
| CP10 | 13:30 | — | Video recording starts regardless |

**Never cut (= the MVD in §10):** public URL with demo accounts, family isolation, multilingual chat + Conductor, muhurat cascade with approval + event log, one vendor call (real or labelled simulation), tradition-aware Officiant, demo video, README.

