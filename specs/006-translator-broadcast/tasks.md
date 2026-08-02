# Tasks: Translator Broadcast

**Input**: Design documents from `/specs/006-translator-broadcast/`
**Prerequisites**: plan.md, research.md, data-model.md, contracts/translator-api.md, quickstart.md
**Depends on**: `002` (schema), `004` (events/rooms), `005` (link/password/translator
assignment) already implemented. LiveKit credentials confirmed reachable
(`LIVEKIT_URL`/`LIVEKIT_API_KEY`/`LIVEKIT_API_SECRET` in root `.env`).

## Format: `[ID] [P?] [Story] Description`

---

## Phase 1: Setup

- [ ] T001 [P] Install `jsonwebtoken` (+ `@types/jsonwebtoken`) and `livekit-server-sdk` in `api/`
- [ ] T002 [P] Install `livekit-client` in `web/`
- [ ] T003 [P] Add `TRANSLATOR_SESSION_SECRET` to `api/.env.example` (value already set in root `.env`)
- [ ] T004 [P] Write migration `api/supabase/migrations/0008_broadcast_sessions_paused_at.sql` adding `paused_at timestamptz` (data-model.md)
- [ ] T005 [P] Create `api/src/modules/translator/` directory with empty `translator.routes.ts`, `translator.controller.ts`, `translator.service.ts` stubs
- [ ] T006 [P] Extract `api/src/lib/planLimits.ts` from the duplicated tables in `001-org-management/organizations.service.ts` and `004-event-management/events.service.ts`; update both to import it instead of their inline copies (plan.md's rule-of-three extraction)

**Checkpoint**: Migration ready; scaffolding exists; no behavior yet.

---

## Phase 2: Foundational

- [ ] T007 Push migration `0008_broadcast_sessions_paused_at.sql`
- [ ] T008 Implement `requireTranslatorSession` middleware (`api/src/middleware/requireTranslatorSession.ts`) — verifies the `jsonwebtoken`-signed session token, attaches `req.roomId`
- [ ] T009 Implement session token issue/verify helpers in `translator.service.ts` (research.md #1)
- [ ] T010 Implement LiveKit access-token minting helper (`livekit-server-sdk`'s `AccessToken`, room = `roomId`, `canPublish: true, canSubscribe: false`) in `translator.service.ts`
- [ ] T011 Mount `translatorRouter` at `/api/translator` in `api/src/app.ts` — **note**: only `/login` is public; every other route in the router applies `requireTranslatorSession` itself (not `requireAuth`, which is Supabase-specific and inapplicable here)
- [ ] T012 [P] Create `web/src/lib/livekit.ts` — connect/publish/mute/unmute/disconnect wrapper around `livekit-client` (research.md #2)
- [ ] T013 [P] Add public `/t/:token` route (translator login) to `web/src/router/index.ts`, outside `AdminShell`, no `requiresAuth`

**Checkpoint**: Auth/session plumbing and LiveKit helpers exist; no user story has real behavior yet.

---

## Phase 3: User Story 1 - Translator enters their room via link and password (Priority: P1) 🎯 MVP

**Goal**: Password (+ optional email) entry issues a room-scoped session token; gated/blocked cases rejected clearly.

**Independent Test**: Enter a room's translator link with correct/incorrect password, and with
an ended event / suspended org, and confirm the right accept/reject outcome each time.

- [ ] T014 [P] [US1] Contract test `api/tests/contract/translator.login.test.ts` — asserts success shape, `401` on bad password, `403` variants for ended/suspended/read-only, gated-room email requirement (research.md #6)
- [ ] T015 [US1] Implement `login()` in `translator.service.ts` — resolves room by `translatorLinkToken` via `supabaseAdmin` (service-role, per plan.md's documented exception), verifies bcrypt password, checks event/org status, checks gated-room email match, issues session token
- [ ] T016 [US1] Implement `POST /login` in `translator.controller.ts` + `translator.routes.ts`
- [ ] T017 [US1] Implement `getSession()` in `translator.service.ts` + `GET /session` in controller/routes
- [ ] T018 [US1] Build `web/src/views/translator/TranslatorLogin.vue` — event/language readout, password field, conditional email field (fetched room metadata via a lightweight public lookup, or embedded in the page's initial load), per `mock/translator/login.html`

**Checkpoint**: User Story 1 fully functional — MVP deliverable (gets a translator to the door).

---

## Phase 4: User Story 2 - Translator starts, pauses, resumes, and ends a broadcast (Priority: P1)

**Goal**: Real audio via LiveKit, with Pause/Resume never dropping the connection.

**Independent Test**: Start, confirm audio publishes; Pause, confirm connection stays open with
no audio; Resume, confirm audio resumes without reconnect; End, confirm session closes.

- [ ] T019 [P] [US2] Contract test `api/tests/contract/translator.lifecycle.test.ts` — asserts Start creates a session + returns LiveKit credentials, `409 ALREADY_BROADCASTING` on double-start, Pause/Resume/End state transitions, `409` when acting without an active session
- [ ] T020 [US2] Implement `start()` in `translator.service.ts` — checks no existing open session (FR-013) and plan cap (FR-010) via `planLimits.ts`, creates `broadcast_sessions` row, sets `event_languages.status='live'`, mints LiveKit token
- [ ] T021 [US2] Implement `pause()`/`resume()` in `translator.service.ts` per data-model.md's `paused_at` math
- [ ] T022 [US2] Implement `end()` in `translator.service.ts` — finalizes session (closing out an open pause first if needed), writes `usage_ledger`, sets `event_languages.status='inactive'`
- [ ] T023 [US2] Implement `POST /start`, `/pause`, `/resume`, `/end` in controller/routes
- [ ] T024 [US2] Build `web/src/views/translator/TranslatorBroadcast.vue` — Start/Pause/Resume/End controls wired to `web/src/lib/livekit.ts` + the API, per `mock/translator/broadcast.html`'s dark phone-styled layout

**Checkpoint**: User Stories 1 AND 2 functional — a translator can actually broadcast.

---

## Phase 5: User Story 3 - Session timer, listener count, and usage accrual (Priority: P1)

**Goal**: Live timer + listener count on screen; accurate `minutes_translated` rolled into `usage_ledger`.

**Independent Test**: Run a broadcast with a known pause; confirm `minutes_translated` excludes
paused time and a `usage_ledger` row lands in the right billing period.

- [ ] T025 [P] [US3] Contract test `api/tests/contract/translator.heartbeat.test.ts` — asserts `listenerCount`/`elapsedActiveSeconds` shape, `autoStopped: false` under cap
- [ ] T026 [US3] Implement `heartbeat()` in `translator.service.ts` — computes elapsed active seconds, queries LiveKit `listParticipants` for listener count (research.md #5), (cap-check itself lands in Phase 6)
- [ ] T027 [US3] Implement `POST /heartbeat` in controller/routes
- [ ] T028 [US3] Add a 20-second polling timer in `TranslatorBroadcast.vue` calling heartbeat while Start-ed (not while Paused), displaying listener count and a running session timer computed client-side from `startedAt`/`pausedSeconds`

**Checkpoint**: User Stories 1-3 functional.

---

## Phase 6: User Story 4 - Broadcast auto-stops at the organization's monthly minute cap (Priority: P2)

**Goal**: Server-side cap enforcement at Start and via heartbeat, with a clear notification.

**Independent Test**: Broadcast on a near-cap organization; confirm force-stop within one
heartbeat interval and a clear notification; confirm Start itself is rejected when already at cap.

- [ ] T029 [P] [US4] Contract test `api/tests/contract/translator.autoStop.test.ts` — asserts heartbeat force-stops and returns `autoStopped: true` when cap is crossed, `start()` rejects with `PLAN_LIMIT_REACHED` when already at cap
- [ ] T030 [US4] Extend `heartbeat()` with the cap check (research.md #4) — on crossing, finalizes the session (reusing `end()`'s logic), calls LiveKit `RoomServiceClient.removeParticipant`, returns `autoStopped: true`
- [ ] T031 [US4] Extend `start()` (already partially covers this in T020) with an explicit contract-test-verified rejection path for "already at cap before starting"
- [ ] T032 [US4] Handle `autoStopped: true` in `TranslatorBroadcast.vue`'s heartbeat response — show a clear notification, stop the local LiveKit connection, return to a stopped state

**Checkpoint**: All four user stories functional.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [ ] T033 [P] Update `docs/DB-SCHEMA.md` with `broadcast_sessions.paused_at` and a note on `event_languages.status`'s formalized `inactive`/`live`/`paused` values
- [ ] T034 [P] Update `specs/PROJECT-ROADMAP.md` M6 checklist to reflect plan+tasks completion
- [ ] T035 Run full quickstart validation (`quickstart.md` scenarios 1-5) end-to-end against the real Supabase project and the configured LiveKit deployment

---

## Dependencies & Execution Order

- **Phase 1 (Setup)** → **Phase 2 (Foundational)**: hard blocker.
- **US1 → US2 → US3**: strictly sequential — you can't Start without being logged in (US1),
  and the timer/listener count/usage accrual (US3) only exist once Start/Pause/Resume/End (US2)
  are real.
- **US4** (P2) extends US3's heartbeat and US2's `start()` — build last.

## Parallel Execution Examples

Within Phase 1, T001-T006 touch different projects/files and can run in parallel.

Within each user-story phase, the `[P]`-marked contract test can be written in parallel with
the corresponding frontend view scaffold, before both are wired to the real service functions.

## Implementation Strategy

**MVP = Phase 1 + Phase 2 + Phase 3 (User Story 1 only)**: gets a translator through the door.
Phase 4 (US2) is the feature's actual point — real audio. Phase 5 (US3) makes the session
lifecycle observably correct and billing-relevant. Phase 6 (US4) is the revenue-protection
safety net (constitution Principle III) and should not lag far behind Phase 5 once real
sessions are running.
