# Tasks: Tenant Onboarding & Organization Settings

**Input**: Design documents from `/specs/003-tenant-onboarding/`
**Prerequisites**: plan.md, research.md, data-model.md, contracts/tenant-api.md, quickstart.md
**Depends on**: `002-platform-foundation-auth` (auth, schema, RLS) and `001-org-management`
(established plan-limits lookup, usage rollup pattern, `AdminShell.vue`) already implemented.

## Format: `[ID] [P?] [Story] Description`

---

## Phase 1: Setup

- [ ] T001 [P] Create migration `api/supabase/migrations/0006_tenant_settings.sql` adding `organizations.contact_email text`, `organizations.contact_phone text`, `organizations.logo_url text`
- [ ] T002 [P] Create Supabase Storage bucket `organization-logos` (public read) — via migration SQL (`insert into storage.buckets`) or documented manual step if the CLI/migration path doesn't support bucket creation directly
- [ ] T003 [P] Create `api/src/middleware/requireTenantAdmin.ts` — 403s with `{error:{code:'FORBIDDEN', message}}` if `req.user.role !== 'tenant_admin'`
- [ ] T004 [P] Create `api/src/modules/tenant/` directory with empty `tenant.routes.ts`, `tenant.controller.ts`, `tenant.service.ts` stubs
- [ ] T005 [P] Install `multer` (or equivalent) in `api/` for `multipart/form-data` logo upload parsing

**Checkpoint**: Migration and bucket ready to push; backend scaffolding exists but is empty.

---

## Phase 2: Foundational

- [ ] T006 Push migration `0006_tenant_settings.sql` and create the storage bucket
- [ ] T007 Implement `ensureReadOnlyIfLapsed(org)` in `tenant.service.ts` per `research.md` #1 — persists `status = 'read_only'` on first touch of a lapsed trial, idempotent
- [ ] T008 Mount `tenantRouter` at `/api/tenant` in `api/src/app.ts`, gated by `requireAuth` then `requireTenantAdmin`
- [ ] T009 [P] Create `web/src/stores/tenant.ts` (Pinia) with empty action stubs matching `contracts/tenant-api.md` (`getDashboard`, `getSettings`, `updateSettings`, `uploadLogo`)
- [ ] T010 Update `web/src/router/index.ts`: `/dashboard` now requires `role === 'tenant_admin'` and renders `views/tenant-admin/Dashboard.vue`; add `/settings` route requiring `tenant_admin`, rendering `views/tenant-admin/OrganizationSettings.vue`
- [ ] T011 Generalize `web/src/layouts/AdminShell.vue` (from `001-org-management`) to accept a `navItems` prop so it can render either the Super Admin nav or a Tenant Admin nav (Dashboard, Settings) without duplicating the shell

**Checkpoint**: Routing, store, and backend mount points exist; no user story has real behavior yet.

---

## Phase 3: User Story 1 - Tenant Admin monitors usage against plan limits (Priority: P1) 🎯 MVP

**Goal**: Dashboard shows minutes/events vs. limits, a 90% warning, and event history.

**Independent Test**: Log in as Tenant Admin, confirm the dashboard's figures match the
organization's actual `usage_ledger`/`events` data, and that the warning banner appears only at
≥90% usage.

- [ ] T012 [P] [US1] Contract test `api/tests/contract/tenant.dashboard.test.ts` — asserts response shape, correct minutes/events figures, `warningAt90Percent` true only at ≥90%, 403 for non-tenant-admin caller
- [ ] T013 [US1] Implement `getDashboard()` in `tenant.service.ts` — resolves caller's own org via request-scoped client, calls `ensureReadOnlyIfLapsed()`, computes usage/events figures (reusing the same rollup shape as `001-org-management`'s list endpoint) and event history with per-event minutes
- [ ] T014 [US1] Implement `GET /dashboard` in `tenant.controller.ts` + `tenant.routes.ts`
- [ ] T015 [US1] Implement `getDashboard()` action in `web/src/stores/tenant.ts`
- [ ] T016 [US1] Build `web/src/views/tenant-admin/Dashboard.vue` — stat cards (minutes used, active events), 90%-warning banner, event history table with empty state, per `mock/tenant-admin/dashboard.html`'s stat-card/warning-banner sections (omitting the listener/chart/recent-activity widgets that depend on modules not yet built)
- [ ] T017 Delete the now-superseded placeholder `web/src/views/Dashboard.vue` from `002-platform-foundation-auth` and any remaining references to it

**Checkpoint**: User Story 1 fully functional — MVP deliverable.

---

## Phase 4: User Story 2 - Trial ends without a paid plan, account goes read-only (Priority: P1)

**Goal**: Lapsed-trial organizations become read-only, block new event creation (once M4 exists), and show a clear, distinguishable message.

**Independent Test**: Set a test organization's `trial_ends_at` in the past with no paid
subscription; confirm `status` becomes `read_only` on next touch, the dashboard shows a
trial-ended message, and existing data remains viewable.

- [ ] T018 [P] [US2] Contract test `api/tests/contract/tenant.readOnlyLockout.test.ts` — asserts `ensureReadOnlyIfLapsed()` persists the transition, is idempotent, and distinguishes `trial_ended` vs. `suspended` reasons
- [ ] T019 [US2] Extend `getDashboard()`'s response with the `readOnly: { isReadOnly, reason }` shape per `contracts/tenant-api.md` (`reason` derived from `status === 'suspended'` vs. a freshly-lapsed trial)
- [ ] T020 [US2] Add the read-only banner/messaging to `Dashboard.vue`, distinguishing trial-ended (upgrade prompt) from suspended (contact-support message) per FR-010
- [ ] T021 [US2] Document (code comment + `data-model.md` cross-reference) that any future M4 event-creation endpoint MUST call `ensureReadOnlyIfLapsed()` before allowing creation, rather than re-deriving the lapse condition

**Checkpoint**: User Stories 1 AND 2 both functional.

---

## Phase 5: User Story 3 - Tenant Admin edits their own organization's profile (Priority: P2)

**Goal**: Tenant Admin can view/edit their org's name and contact info, scoped to their own org only.

**Independent Test**: Update name/contact email as a Tenant Admin; confirm it persists and that
attempting to reach another organization's settings is impossible (no id-based route exists).

- [ ] T022 [P] [US3] Contract test `api/tests/contract/tenant.settings.test.ts` — asserts `GET`/`PATCH /settings` round-trip correctly and are scoped to the caller's own org via RLS (no id parameter accepted)
- [ ] T023 [US3] Implement `getSettings()`/`updateSettings()` in `tenant.service.ts`
- [ ] T024 [US3] Implement `GET /settings` and `PATCH /settings` in controller/routes
- [ ] T025 [US3] Implement `getSettings()`/`updateSettings()` actions in `web/src/stores/tenant.ts`
- [ ] T026 [US3] Build `web/src/views/tenant-admin/OrganizationSettings.vue` — name/contact email/phone form

**Checkpoint**: User Stories 1-3 functional.

---

## Phase 6: User Story 4 - Pro/Enterprise Tenant Admin sets a custom organization logo (Priority: P3)

**Goal**: Logo upload gated to Pro/Enterprise, preserved across downgrades.

**Independent Test**: Upload a logo as a Pro-plan org (succeeds); attempt as a Basic/Trial org
(rejected, upgrade prompt shown instead of upload control); downgrade a Pro org with a set logo
and confirm the logo persists but re-upload is locked.

- [ ] T027 [P] [US4] Contract test `api/tests/contract/tenant.logo.test.ts` — asserts successful upload for Pro/Enterprise, `403 PLAN_UPGRADE_REQUIRED` for Basic/Trial, `422` for invalid file type/oversized file
- [ ] T028 [US4] Implement `uploadLogo()` in `tenant.service.ts` — validates plan tier server-side, validates file type/size, writes to the `organization-logos` Storage bucket, updates `organizations.logo_url`
- [ ] T029 [US4] Implement `POST /settings/logo` (multipart) in controller/routes
- [ ] T030 [US4] Implement `uploadLogo()` action in `web/src/stores/tenant.ts`
- [ ] T031 [US4] Add the logo upload control to `OrganizationSettings.vue`, showing an upgrade prompt in place of the control when `plan` is Basic/Trial

**Checkpoint**: All four user stories functional.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [ ] T032 [P] Update `docs/DB-SCHEMA.md` with `contact_email`, `contact_phone`, `logo_url` columns and the `organization-logos` Storage bucket
- [ ] T033 [P] Update `specs/PROJECT-ROADMAP.md` M3 checklist to reflect plan+tasks completion
- [ ] T034 Run full quickstart validation (`quickstart.md` scenarios 1-4) end-to-end against the real Supabase project

---

## Dependencies & Execution Order

- **Phase 1 (Setup)** → **Phase 2 (Foundational)**: hard blocker.
- **US1 → US2**: US2 extends US1's dashboard response, so build in order.
- **US3** (P2) only depends on Phase 2 (auth/routing), not on US1/US2 — can be built in parallel
  with US2 by a second contributor.
- **US4** (P3) depends on US3's settings page existing as its UI host — sequence after US3.

## Parallel Execution Examples

Within Phase 1, T001-T005 touch different files/concerns and can run in parallel.

Within Phase 3, T012 (contract test) can run in parallel with T016 (Vue view scaffold) before
wiring to the real store; T013-T015 (service → controller → store) are sequential.

## Implementation Strategy

**MVP = Phase 1 + Phase 2 + Phase 3 (User Story 1 only)**: a working usage dashboard is the
minimum that delivers SC-001. Add Phase 4 (US2) immediately after since the read-only lockout
is revenue-protection-critical (constitution Principle III) and should not lag far behind.
Phases 5-6 (settings, logo) can then ship incrementally.
