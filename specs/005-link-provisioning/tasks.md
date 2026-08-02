# Tasks: Link & Room Provisioning

**Input**: Design documents from `/specs/005-link-provisioning/`
**Prerequisites**: plan.md, research.md, data-model.md, contracts/rooms-api.md, quickstart.md
**Depends on**: `002` (schema/RLS), `004` (`events`/`event_languages` creation, token
generation approach), `003`'s `requireTenantAdmin` already implemented.

## Format: `[ID] [P?] [Story] Description`

---

## Phase 1: Setup

- [ ] T001 [P] Create `api/src/modules/rooms/` directory with empty `rooms.routes.ts`, `rooms.controller.ts`, `rooms.service.ts` stubs
- [ ] T002 [P] Add `qrcode` (+ `@types/qrcode`) to `web/package.json`

**Checkpoint**: Backend/frontend scaffolding exists but is empty.

---

## Phase 2: Foundational

- [ ] T003 Extract the token/password generation helpers already written inline in
      `004-event-management`'s `events.service.ts` (research.md #2/#3 reuse the same approach)
      into `rooms.service.ts` as `generateAudienceLinkToken()` / `generateTranslatorPassword()`
      shared helpers
- [ ] T004 Mount `roomsRouter` at `/api/rooms` in `api/src/app.ts`, gated by `requireAuth` then `requireTenantAdmin`
- [ ] T005 [P] Create `web/src/stores/rooms.ts` (Pinia) with empty action stubs matching `contracts/rooms-api.md` (`list`, `regenerateAudienceLink`, `resetTranslatorPassword`, `assignTranslator`)
- [ ] T006 [P] Create `web/src/lib/qrcode.ts` — thin wrapper around `QRCode.toDataURL()` (research.md #5)

**Checkpoint**: Routing and store exist; no user story has real behavior yet.

---

## Phase 3: User Story 1 - Tenant Admin retrieves a room's links and QR code (Priority: P1) 🎯 MVP

**Goal**: Every room on an event's detail page shows its real translator link, audience link, and QR code.

**Independent Test**: Open an event with rooms; confirm each room shows distinct links and a
QR code rendering the audience link.

- [ ] T007 [P] [US1] Contract test `api/tests/contract/rooms.list.test.ts` — asserts response shape includes full link URLs (unlike `004`'s event-detail contract), `404` for another org's event
- [ ] T008 [US1] Implement `list(eventId)` in `rooms.service.ts` — resolves rooms via the event's RLS-enforced org membership, builds full link URLs from tokens, includes assigned translator name/email if any
- [ ] T009 [US1] Implement `GET /:eventId` in `rooms.controller.ts` + `rooms.routes.ts`
- [ ] T010 [US1] Implement `list()` action in `web/src/stores/rooms.ts`
- [ ] T011 [US1] Build `web/src/components/rooms/RoomCard.vue` — per-room translator link (copy button), audience link (copy button), QR code image, per `mock/tenant-admin/event-detail.html`'s Language Rooms section
- [ ] T012 [US1] Replace the placeholder "Rooms" panel in `web/src/views/tenant-admin/EventDetail.vue` (from `004`) with a `RoomCard.vue` per room, fetched via the new `rooms` store instead of the room summaries already in `events` store's response

**Checkpoint**: User Story 1 fully functional — MVP deliverable.

---

## Phase 4: User Story 2 - Tenant Admin regenerates a compromised or over-shared audience link (Priority: P2)

**Goal**: Regenerate a room's audience link independently of its translator link/password.

**Independent Test**: Regenerate a room's audience link; confirm a new token is returned and
other rooms/the translator link are unaffected.

- [ ] T013 [P] [US2] Contract test `api/tests/contract/rooms.regenerateAudienceLink.test.ts` — asserts new token differs from old, translator link/other rooms unchanged, `404` cross-org
- [ ] T014 [US2] Implement `regenerateAudienceLink(roomId)` in `rooms.service.ts`
- [ ] T015 [US2] Implement `POST /:roomId/regenerate-audience-link` in controller/routes
- [ ] T016 [US2] Implement `regenerateAudienceLink()` action in `web/src/stores/rooms.ts`
- [ ] T017 [US2] Add "Regenerate link" button + confirmation to `RoomCard.vue`

**Checkpoint**: User Stories 1 AND 2 functional.

---

## Phase 5: User Story 3 - Tenant Admin resets a translator's password (Priority: P2)

**Goal**: Reset a room's translator password, shown once, independently of the audience link.

**Independent Test**: Reset a room's translator password; confirm a plaintext password is
returned once and the room's links are otherwise unchanged.

- [ ] T018 [P] [US3] Contract test `api/tests/contract/rooms.resetTranslatorPassword.test.ts` — asserts a plaintext password is returned, translator link URL/audience link unchanged, `404` cross-org
- [ ] T019 [US3] Implement `resetTranslatorPassword(roomId)` in `rooms.service.ts`
- [ ] T020 [US3] Implement `POST /:roomId/reset-translator-password` in controller/routes
- [ ] T021 [US3] Implement `resetTranslatorPassword()` action in `web/src/stores/rooms.ts`
- [ ] T022 [US3] Add "Reset password" button to `RoomCard.vue`, displaying the returned plaintext password once in a dismissible callout (never re-fetchable)

**Checkpoint**: User Stories 1-3 functional.

---

## Phase 6: User Story 4 - Tenant Admin assigns a translator to a room (Priority: P3)

**Goal**: Assign/reuse a translator directory entry per room, returning an invite payload.

**Independent Test**: Assign a translator by name+email; confirm reuse on a second room and
replacement (not duplication) on re-assignment to the same room.

- [ ] T023 [P] [US4] Contract test `api/tests/contract/rooms.assignTranslator.test.ts` — asserts translator directory upsert-by-email, `translator_assignments` replace-not-duplicate, invite payload shape (password present only when freshly reset)
- [ ] T024 [US4] Implement `assignTranslator(roomId, {name, email})` in `rooms.service.ts` per research.md #4
- [ ] T025 [US4] Implement `POST /:roomId/assign-translator` in controller/routes
- [ ] T026 [US4] Implement `assignTranslator()` action in `web/src/stores/rooms.ts`
- [ ] T027 [US4] Build `web/src/components/rooms/AssignTranslatorDialog.vue` — name/email form, shows the returned invite payload (link + password, if present) for the Tenant Admin to copy
- [ ] T028 [US4] Wire "Assign translator" action into `RoomCard.vue`, showing the currently-assigned translator's name/email when present

**Checkpoint**: All four user stories functional.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [ ] T029 [P] Update `specs/PROJECT-ROADMAP.md` M5 checklist to reflect plan+tasks completion
- [ ] T030 Run full quickstart validation (`quickstart.md` scenarios 1-5) end-to-end against the real Supabase project

---

## Dependencies & Execution Order

- **Phase 1 (Setup)** → **Phase 2 (Foundational)**: hard blocker.
- **US1** unlocks the room-detail surface every later story adds buttons to — build first.
- **US2 and US3** are independent of each other (different columns on the same row) and can be
  built in parallel by separate contributors once US1 exists.
- **US4** (P3) depends on US1's `RoomCard.vue` as its UI host — build last.

## Parallel Execution Examples

Within Phase 1, T001-T002 touch different projects and can run in parallel.

Within Phase 4/5, US2's and US3's contract tests and service functions can be developed fully
in parallel — they touch disjoint columns (`audience_link_token` vs. `translator_password_hash`).

## Implementation Strategy

**MVP = Phase 1 + Phase 2 + Phase 3 (User Story 1 only)**: revealing links/QR codes is what
turns `004`'s rooms from inert database rows into something a Tenant Admin can actually hand to
a translator or audience. Add Phases 4-5 (regenerate/reset) next since they're the safety
valves for whatever Story 1 exposes. Phase 6 (translator assignment) ships last.
