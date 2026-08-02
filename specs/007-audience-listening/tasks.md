# Tasks: Audience Listening

**Input**: Design documents from `/specs/007-audience-listening/`
**Prerequisites**: plan.md, research.md, data-model.md, contracts/audience-api.md, quickstart.md
**Depends on**: `002` (schema), `004`/`005` (events/rooms/links), `006` (broadcast lifecycle,
`event_languages.status`, existing heartbeat) already implemented.

## Format: `[ID] [P?] [Story] Description`

---

## Phase 1: Setup

- [ ] T001 [P] Create `api/src/modules/audience/` directory with empty `audience.routes.ts`, `audience.controller.ts`, `audience.service.ts` stubs
- [ ] T002 [P] Create `web/src/lib/listenerIdentity.ts` — `localStorage`-backed UUID getter/generator with in-memory fallback (research.md #4)

**Checkpoint**: Scaffolding exists; no behavior yet.

---

## Phase 2: Foundational

- [ ] T003 Mount `audienceRouter` at `/api/audience` in `api/src/app.ts` — fully public, no auth middleware at all (plan.md)
- [ ] T004 Update `006-translator-broadcast`'s `heartbeat()` in `api/src/modules/translator/translator.service.ts`: change the listener-count computation to filter participants by `audience-` identity prefix instead of "minus 1" (research.md #6), and insert a `listener_snapshots` row each tick (research.md #5)
- [ ] T005 [P] Add `/l/:token` (select-language) and `/audience/listen/:token` (listen) routes to `web/src/router/index.ts`, both fully public (no `requiresAuth`)

**Checkpoint**: `006`'s heartbeat now feeds `listener_snapshots`; routing exists; no audience UI yet.

---

## Phase 3: User Story 1 - Listener opens an audience link and picks their language (Priority: P1) 🎯 MVP

**Goal**: Resolve a room from its audience link; show event/language and a sibling-language switcher.

**Independent Test**: Open a valid audience link; confirm event name, current language, and
every sibling language appear; switching navigates to that language's own link. Invalid/ended
links show clear distinct messages.

- [ ] T006 [P] [US1] Contract test `api/tests/contract/audience.room.test.ts` — asserts response shape, sibling-language list, `404 INVALID_LINK`, `410 EVENT_ENDED`
- [ ] T007 [US1] Implement `getRoom(audienceLinkToken)` in `audience.service.ts` per research.md #1/#2
- [ ] T008 [US1] Implement `GET /room/:audienceLinkToken` in `audience.controller.ts` + `audience.routes.ts`
- [ ] T009 [US1] Build `web/src/views/audience/SelectLanguage.vue` — event name, language list with current selection, "Confirm & Listen" per `mock/audience/select-language.html`

**Checkpoint**: User Story 1 fully functional — MVP deliverable.

---

## Phase 4: User Story 2 - Listener plays and stops live translated audio (Priority: P1)

**Goal**: Read-only LiveKit subscription with Play/Stop.

**Independent Test**: With a translator broadcasting, Play produces audio; Stop stops it;
switching language plays only the new language, not both.

- [ ] T010 [P] [US2] Contract test `api/tests/contract/audience.token.test.ts` — asserts token minted with `canPublish:false, canSubscribe:true`, `roomStatus` reflects current state, `404`/`410` cross-checked
- [ ] T011 [US2] Implement `mintListenerToken(audienceLinkToken, listenerId)` in `audience.service.ts` (research.md #3)
- [ ] T012 [US2] Implement `POST /room/:audienceLinkToken/token` in controller/routes
- [ ] T013 [US2] Create `web/src/lib/livekitListener.ts` — connect (subscribe-only)/disconnect wrapper around `livekit-client`, auto-attaches the translator's audio track to playback
- [ ] T014 [US2] Build `web/src/views/audience/Listen.vue` — Play/Stop controls, per `mock/audience/listen.html`'s dark phone layout, using `listenerIdentity.ts` (T002) for the LiveKit identity

**Checkpoint**: User Stories 1 AND 2 functional — listeners can actually hear audio.

---

## Phase 5: User Story 3 - Listener sees a graceful state when no one is broadcasting (Priority: P2)

**Goal**: Distinct not-started / live / paused states; seamless resume for connected listeners.

**Independent Test**: Room states before start, during broadcast, and during pause each show
the correct distinct UI; an already-connected listener hears audio resume without re-pressing Play.

- [ ] T015 [US3] Extend `Listen.vue` to render three distinct states from `roomStatus`
      (`inactive`/`live`/`paused`) plus the `event.status === 'ended'` override from the room-
      resolution response (T007/T009's shared fetch) — no additional endpoint needed
- [ ] T016 [US3] Verify (manual + noted in quickstart) that Resume on the translator side requires no listener-side reconnect, since Pause only mutes the translator's published track (`006` already guarantees this — this task is the audience-side confirmation, not new backend work)

**Checkpoint**: User Stories 1-3 functional.

---

## Phase 6: User Story 4 - Live listener count is tracked and displayed (Priority: P3)

**Goal**: Approximate live count shown to listeners; periodic `listener_snapshots` (already wired in Phase 2).

**Independent Test**: Multiple listeners connected show a consistent count; `listener_snapshots`
accumulates samples over time; a refreshed listener isn't double-counted.

- [ ] T017 [P] [US4] Contract test `api/tests/contract/audience.listenerCount.test.ts` — asserts count reflects only `audience-` identities, excludes the translator
- [ ] T018 [US4] Implement `getListenerCount(audienceLinkToken)` in `audience.service.ts` + `GET /room/:audienceLinkToken/listener-count` in controller/routes
- [ ] T019 [US4] Add a ~15s polling display of listener count to `Listen.vue`

**Checkpoint**: All four user stories functional.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [ ] T020 [P] Update `docs/DB-SCHEMA.md` noting `listener_snapshots` is now populated (by `006`'s heartbeat, consumed read-only by this feature)
- [ ] T021 [P] Update `specs/PROJECT-ROADMAP.md` M7 checklist to reflect plan+tasks completion
- [ ] T022 Run full quickstart validation (`quickstart.md` scenarios 1-5) end-to-end against the real Supabase project and configured LiveKit deployment

---

## Dependencies & Execution Order

- **Phase 1 (Setup)** → **Phase 2 (Foundational)**: hard blocker.
- **US1 → US2**: US2's Listen screen is reached from US1's language selection — build in order.
- **US3** (P2) extends US2's Listen screen with state handling — sequence after US2.
- **US4** (P3) is additive to US2's screen — build last.

## Parallel Execution Examples

Within Phase 1, T001-T002 touch different projects and can run in parallel.

Within each user-story phase, the `[P]`-marked contract test can be written in parallel with
the corresponding Vue view scaffold, before both are wired to the real service functions.

## Implementation Strategy

**MVP = Phase 1 + Phase 2 + Phase 3 (User Story 1 only)**: gets a listener to a language-
correct room page. Phase 4 (US2) is the feature's actual point — hearing audio. Phase 5 (US3)
protects that experience's credibility during normal translator pauses. Phase 6 (US4) is a
nice-to-have layered on top.
