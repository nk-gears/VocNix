# Tasks: Event Management

**Input**: Design documents from `/specs/004-event-management/`
**Prerequisites**: plan.md, research.md, data-model.md, contracts/events-api.md, quickstart.md
**Depends on**: `002` (schema/RLS), `001` (plan-limits lookup pattern), `003`
(`ensureReadOnlyIfLapsed()`, `requireTenantAdmin`) already implemented.

## Format: `[ID] [P?] [Story] Description`

---

## Phase 1: Setup

- [ ] T001 [P] Install `bcryptjs` (+ `@types/bcryptjs`) in `api/` for room password hashing
- [ ] T002 [P] Create `api/src/modules/events/` directory with empty `events.routes.ts`, `events.controller.ts`, `events.service.ts` stubs
- [ ] T003 [P] Write migration `api/supabase/migrations/0007_create_event_rpc.sql` — a `create_event_with_rooms(...)` Postgres function that inserts the `events` row plus N `event_languages` rows atomically, mirroring `002`'s `signup_organization` RPC pattern (data-model.md's transactional Create)

**Checkpoint**: Migration ready to push; backend scaffolding exists but is empty.

---

## Phase 2: Foundational

- [ ] T004 Push migration `0007_create_event_rpc.sql`
- [ ] T005 Define the supported-language allowlist and the room-token/password generation helpers (`research.md` #1, #4) in `events.service.ts`
- [ ] T006 Import and reuse `001-org-management`'s plan-limits lookup shape in `events.service.ts` (`research.md` #2 — duplicated intentionally, not abstracted yet)
- [ ] T007 Import `ensureReadOnlyIfLapsed()` from `003-tenant-onboarding`'s `tenant.service.ts` for use in create/end gating (`research.md` #3)
- [ ] T008 Mount `eventsRouter` at `/api/events` in `api/src/app.ts`, gated by `requireAuth` then `requireTenantAdmin`
- [ ] T009 [P] Create `web/src/stores/events.ts` (Pinia) with empty action stubs matching `contracts/events-api.md` (`list`, `getById`, `create`, `end`)
- [ ] T010 Add "Events" and "Create Event" entries to `tenantAdminNavItems` in `web/src/layouts/navItems.ts`
- [ ] T011 Add `/events`, `/events/new`, `/events/:id` routes to `web/src/router/index.ts`, all `meta: { requiresAuth: true, requiresTenantAdmin: true }`

**Checkpoint**: Routing, store, and backend mount points exist; no user story has real behavior yet.

---

## Phase 3: User Story 1 - Tenant Admin creates a translated event (Priority: P1) 🎯 MVP

**Goal**: Create an event + its rooms, enforced against plan limits.

**Independent Test**: Create an event with 2 target languages; confirm it appears in the list
as Upcoming with the correct language count; confirm plan-limit rejections work.

- [ ] T012 [P] [US1] Contract test `api/tests/contract/events.create.test.ts` — asserts 201 shape, `422` for zero languages/invalid language code/missing title, `403 PLAN_LIMIT_EXCEEDED` for active-event and per-event-language limit breaches, `403 ORG_READ_ONLY`/`ORG_SUSPENDED` for gated orgs
- [ ] T013 [US1] Implement `create()` in `events.service.ts` — validates input, checks plan limits (active-event count, per-event language count) and `ensureReadOnlyIfLapsed()`/suspended status before calling the `create_event_with_rooms` RPC
- [ ] T014 [US1] Implement `POST /` in `events.controller.ts` + `events.routes.ts`
- [ ] T015 [US1] Implement `create()` action in `web/src/stores/events.ts`
- [ ] T016 [US1] Build `web/src/views/tenant-admin/CreateEvent.vue` — title/date/time/location/default-language/target-languages form per `mock/tenant-admin/create-event.html` (omitting the Assign Translators section, which is `M5`'s), plus the "only assigned translator can broadcast" toggle

**Checkpoint**: User Story 1 fully functional — MVP deliverable.

---

## Phase 4: User Story 2 - Tenant Admin views all events in one place (Priority: P1)

**Goal**: Combined upcoming/live/ended events list, filterable by status.

**Independent Test**: Create events in different states; confirm all appear together with
correct labels, filterable, and scoped to the viewing org only.

- [ ] T017 [P] [US2] Contract test `api/tests/contract/events.list.test.ts` — asserts response shape, status filter, tenant isolation (a second org's events never appear)
- [ ] T018 [US2] Implement `list()` in `events.service.ts` — reads events scoped by RLS, optional `status` filter, includes `languageCount` per event
- [ ] T019 [US2] Implement `GET /` in controller/routes
- [ ] T020 [US2] Implement `list()` action in `web/src/stores/events.ts`
- [ ] T021 [US2] Build `web/src/views/tenant-admin/Events.vue` — combined list with status tabs/filter, per `mock/tenant-admin/events.html`
- [ ] T022 [P] [US2] Contract test `api/tests/contract/events.detail.test.ts` — asserts `GET /:id` shape, `404` for another org's event id
- [ ] T023 [US2] Implement `getById()` in `events.service.ts` + `GET /:id` in controller/routes
- [ ] T024 [US2] Implement `getById()` action in `web/src/stores/events.ts`
- [ ] T025 [US2] Build `web/src/views/tenant-admin/EventDetail.vue` — event info + room list (language codes/status only, no tokens per contract)

**Checkpoint**: User Stories 1 AND 2 functional.

---

## Phase 5: User Story 3 - Tenant Admin ends an event (Priority: P2)

**Goal**: End an event, deactivating its rooms, with a clear no-op on double-end.

**Independent Test**: End a live event; confirm status becomes Ended and rooms inactive; end
again and confirm a clear no-op.

- [ ] T026 [P] [US3] Contract test `api/tests/contract/events.end.test.ts` — asserts status transition, room deactivation, `noop: true` on already-ended
- [ ] T027 [US3] Implement `endEvent()` in `events.service.ts` — sets `events.status='ended'` and all its `event_languages.status='inactive'`; no-op path when already ended
- [ ] T028 [US3] Implement `POST /:id/end` in controller/routes
- [ ] T029 [US3] Implement `end()` action in `web/src/stores/events.ts`
- [ ] T030 [US3] Add "End Event" button + confirmation to `EventDetail.vue`

**Checkpoint**: User Stories 1-3 functional.

---

## Phase 6: User Story 4 - Tenant Admin restricts broadcasting to the assigned translator (Priority: P3)

**Goal**: Store the toggle at creation; no enforcement (that's M6).

**Independent Test**: Create an event with the toggle enabled; confirm it's reflected in the
event detail response.

- [ ] T031 [US4] Ensure `create()` (T013) accepts and persists `onlyAssignedTranslatorCanBroadcast` (already covered by the RPC's column set — this task is the explicit verification/test pass)
- [ ] T032 [US4] Add the toggle control to `CreateEvent.vue` per `mock/tenant-admin/create-event.html`'s switch UI
- [ ] T033 [US4] Display the setting (read-only) in `EventDetail.vue`

**Checkpoint**: All four user stories functional.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [ ] T034 [P] Update `specs/PROJECT-ROADMAP.md` M4 checklist to reflect plan+tasks completion
- [ ] T035 Run full quickstart validation (`quickstart.md` scenarios 1-5) end-to-end against the real Supabase project

---

## Dependencies & Execution Order

- **Phase 1 (Setup)** → **Phase 2 (Foundational)**: hard blocker.
- **US1 → US2**: US2's list/detail is naturally exercised using events created by US1;
  build in order for a solo contributor, though both are P1.
- **US3** (P2) depends on US2's detail view as its action host — sequence after US2.
- **US4** (P3) piggybacks on US1's create form and US2's detail view — build last.

## Parallel Execution Examples

Within Phase 1, T001-T003 touch different concerns and can run in parallel.

Within Phase 3, T012 (contract test) can run in parallel with T016 (Vue form scaffold) before
wiring to the real store; T013-T015 (service → controller → store) are sequential.

## Implementation Strategy

**MVP = Phase 1 + Phase 2 + Phase 3 (User Story 1 only)**: a working, plan-limit-enforced event
creation flow is the minimum that unblocks manual testing of everything M5/M6/M7 will attach
to. Add Phase 4 (US2) immediately after so created events are actually findable. Phases 5-6
(end event, translator-restriction toggle) ship incrementally after.
