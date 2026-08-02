# Tasks: Organization Management for Admin Role

**Input**: Design documents from `/specs/001-org-management/`
**Prerequisites**: plan.md, research.md, data-model.md, contracts/organizations-api.md, quickstart.md
**Depends on**: `002-platform-foundation-auth` (auth, schema, RLS, `admin_action_log`) already implemented.

**Tests**: Contract test tasks are included as `[P]` per the quickstart's validation scenarios;
not TDD-gated.

## Format: `[ID] [P?] [Story] Description`

---

## Phase 1: Setup

- [ ] T001 [P] Create migration `api/supabase/migrations/0005_org_management.sql` adding `organizations.suspended_prior_status text` and `subscriptions.change_source text not null default 'self_service' check (change_source in ('self_service','super_admin_manual'))`, per `data-model.md`
- [ ] T002 [P] Create `api/src/middleware/requireSuperAdmin.ts` — 403s with `{error:{code:'FORBIDDEN', message}}` if `req.user.role !== 'super_admin'`
- [ ] T003 [P] Create `api/src/modules/organizations/` directory with empty `organizations.routes.ts`, `organizations.controller.ts`, `organizations.service.ts` stubs
- [ ] T004 [P] Create `web/src/layouts/AdminShell.vue` — sidebar (brand, nav-section-label "Platform", Dashboard/Organizations/Billing & Revenue/Settings nav-items, Logout) + topbar (page title slot, avatar) ported from `mock/super-admin/dashboard.html` structure using existing `web/src/assets/theme.css` classes (`.app-shell`, `.sidebar`, `.nav-item`, `.topbar`, `.avatar`, etc.)
- [ ] T005 [P] Create `web/src/lib/charts.ts` — port `initLineChart`/`initDoughnut` from `mock/js/app.js` as Vue-friendly Chart.js wrapper functions
- [ ] T006 [P] Add `chart.js` to `web/package.json` dependencies

**Checkpoint**: Migration ready to push; backend/frontend scaffolding for this feature exists but is empty.

---

## Phase 2: Foundational

- [ ] T007 Push migration `0005_org_management.sql` to Supabase (`npx supabase db push`)
- [ ] T008 Define the Basic/Pro/Enterprise plan-limits lookup (`minutes_limit`, `event_limit`, `language_limit` per plan) as a constant in `api/src/modules/organizations/organizations.service.ts`, sourced from SPECIFICATION.md's plan definitions
- [ ] T009 Mount `organizationsRouter` at `/api/organizations` in `api/src/app.ts`, gated by `requireAuth` then `requireSuperAdmin` for all routes under it
- [ ] T010 [P] Create `web/src/stores/organizations.ts` (Pinia) with empty action stubs matching `contracts/organizations-api.md` (`list`, `getById`, `suspend`, `reactivate`, `changePlan`, `extendTrial`, `impersonate`, `endImpersonation`) and `impersonatingOrganizationId` state
- [ ] T011 [P] Add `/super-admin` parent route with `AdminShell.vue` as layout, and nested `/super-admin/organizations`, `/super-admin/organizations/:id` route stubs to `web/src/router/index.ts`, all `meta: { requiresAuth: true, requiresSuperAdmin: true }`
- [ ] T012 Extend the router guard in `web/src/router/index.ts` to redirect to `/dashboard` (or show a 403) when `meta.requiresSuperAdmin` is true and `auth.user.role !== 'super_admin'`

**Checkpoint**: Routing, store, and backend mount points exist; no user story has real behavior yet.

---

## Phase 3: User Story 1 - View all organizations at a glance (Priority: P1) 🎯 MVP

**Goal**: Super Admin sees every organization with plan/status/usage, searchable and filterable.

**Independent Test**: Log in as Super Admin, open Organizations list, confirm every org appears
with correct plan/status/usage; search and filter narrow the list correctly.

- [ ] T013 [P] [US1] Contract test `api/tests/contract/organizations.list.test.ts` — asserts response shape, search/status/plan filtering, 403 for non-Super-Admin caller
- [ ] T014 [US1] Implement `list()` in `organizations.service.ts` — query `organizations` joined with latest `subscriptions` row and `usage_ledger` rollup for current `billing_period`, plus `events` active count; apply `search`/`status`/`plan`/`limit`/`offset`
- [ ] T015 [US1] Implement `GET /` in `organizations.controller.ts` + `organizations.routes.ts`
- [ ] T016 [US1] Implement `list()` action in `web/src/stores/organizations.ts` calling `GET /api/organizations`
- [ ] T017 [US1] Build `web/src/views/super-admin/OrganizationsList.vue` — stat cards + organizations table with search input and status/plan filter dropdowns, per `mock/super-admin/dashboard.html`'s table section; each row's "Manage" link routes to `/super-admin/organizations/:id`
- [ ] T018 [US1] Wire `OrganizationsList.vue` as the `/super-admin/organizations` route component

**Checkpoint**: User Story 1 fully functional — MVP deliverable.

---

## Phase 4: User Story 2 - Inspect a single organization's detail (Priority: P1)

**Goal**: Detail view shows plan/renewal, usage, event history, and org info for one organization.

**Independent Test**: Select an organization from the list; confirm detail view shows accurate
plan/usage/history/info scoped to that organization only; an org with no events shows an
explicit empty state.

- [ ] T019 [P] [US2] Contract test `api/tests/contract/organizations.detail.test.ts` — asserts response shape, 404 for unknown id, 403 for non-Super-Admin
- [ ] T020 [US2] Implement `getById()` in `organizations.service.ts` — org + current `subscriptions` row + `events` history (with per-event minutes from `usage_ledger`) + org info fields (support_ticket_count hardcoded 0 per data-model.md)
- [ ] T021 [US2] Implement `GET /:id` in controller/routes
- [ ] T022 [US2] Implement `getById()` action in `web/src/stores/organizations.ts`
- [ ] T023 [US2] Build `web/src/views/super-admin/OrganizationDetail.vue` — stat cards (plan/renewal, minutes used, active events), event history table with explicit empty state, organization info panel, per `mock/super-admin/organization-detail.html`
- [ ] T024 [US2] Wire `OrganizationDetail.vue` as the `/super-admin/organizations/:id` route component, reading `route.params.id`

**Checkpoint**: User Stories 1 AND 2 both functional.

---

## Phase 5: User Story 3 - Suspend or reactivate an organization (Priority: P1)

**Goal**: Suspend/reactivate an organization with a confirmation warning and clear no-op handling.

**Independent Test**: Suspend an active org; confirm status change in list+detail and that a
confirmation step warns about ending live broadcasts; reactivate and confirm normal function
returns; suspending an already-suspended org is a clear no-op.

- [ ] T025 [P] [US3] Contract test `api/tests/contract/organizations.suspend.test.ts` — asserts 200 + status change, 409 `ALREADY_SUSPENDED` on double-suspend, admin_action_log row written
- [ ] T026 [P] [US3] Contract test `api/tests/contract/organizations.reactivate.test.ts` — asserts 200 + status restored to `suspended_prior_status`, 409 `NOT_SUSPENDED` if not suspended
- [ ] T027 [US3] Implement `suspend()` in `organizations.service.ts` — sets `status='suspended'`, `suspended_prior_status=<current>`, ends open `broadcast_sessions` (data-model.md), writes `admin_action_log` action `"suspend"`
- [ ] T028 [US3] Implement `reactivate()` in `organizations.service.ts` — restores `status` from `suspended_prior_status`, clears it, writes `admin_action_log` action `"reactivate"`
- [ ] T029 [US3] Implement `POST /:id/suspend` and `POST /:id/reactivate` in controller/routes
- [ ] T030 [US3] Implement `suspend()`/`reactivate()` actions in `web/src/stores/organizations.ts`
- [ ] T031 [US3] Build `web/src/components/organizations/SuspendDialog.vue` — confirmation modal explicitly warning live broadcasts will end, wired into `OrganizationDetail.vue`'s "Suspend Organization" / "Reactivate" buttons

**Checkpoint**: User Stories 1, 2, AND 3 functional.

---

## Phase 6: User Story 4 - Change an organization's plan or extend its trial (Priority: P2)

**Goal**: Manual plan change and trial extension, each correctly gated by current status.

**Independent Test**: Change Basic → Pro and confirm limits update immediately; extend a trial
and confirm the new `trial_ends_at`; extending a Read-only org's trial restores Trial status;
extending a non-trial-eligible org's trial is rejected.

- [ ] T032 [P] [US4] Contract test `api/tests/contract/organizations.changePlan.test.ts` — asserts limits update, `subscriptions.change_source='super_admin_manual'`, admin_action_log row
- [ ] T033 [P] [US4] Contract test `api/tests/contract/organizations.extendTrial.test.ts` — asserts trial_ends_at update, read_only→trial transition, 409 `NOT_TRIAL_ELIGIBLE` for ineligible status
- [ ] T034 [US4] Implement `changePlan()` in `organizations.service.ts` — inserts new `subscriptions` row (per plan-limits lookup from T008) with `change_source='super_admin_manual'`, updates `organizations.plan`, writes admin_action_log action `"plan_change:<old>-><new>"`
- [ ] T035 [US4] Implement `extendTrial()` in `organizations.service.ts` — validates status is `trial`/`read_only`, updates `trial_ends_at`, sets status to `trial` if it was `read_only`, writes admin_action_log action `"trial_extend:<date>"`
- [ ] T036 [US4] Implement `POST /:id/change-plan` and `POST /:id/extend-trial` in controller/routes
- [ ] T037 [US4] Implement `changePlan()`/`extendTrial()` actions in `web/src/stores/organizations.ts`
- [ ] T038 [P] [US4] Build `web/src/components/organizations/ChangePlanDialog.vue` — plan picker modal
- [ ] T039 [P] [US4] Build `web/src/components/organizations/ExtendTrialDialog.vue` — date picker modal, only enabled when org status is Trial/Read-only
- [ ] T040 [US4] Wire both dialogs into `OrganizationDetail.vue`'s "Change Plan" / "Extend Trial" buttons

**Checkpoint**: User Stories 1-4 functional.

---

## Phase 7: User Story 5 - Impersonate a Tenant Admin for support (Priority: P3)

**Goal**: Super Admin can view an org's Tenant Admin context, distinguishably logged, and end it explicitly.

**Independent Test**: Start impersonation of an org; confirm the view scopes to only that org's
data; confirm the session is logged as impersonation, not a genuine Tenant Admin login; end
impersonation and confirm no further action is possible as that Tenant Admin without a new session.

- [ ] T041 [P] [US5] Contract test `api/tests/contract/organizations.impersonate.test.ts` — asserts `impersonate_start`/`impersonate_end` admin_action_log rows, and that a Suspended org can still be impersonated (Edge Case)
- [ ] T042 [US5] Implement `impersonate()`/`endImpersonation()` in `organizations.service.ts` per `research.md` #1 — no session/token minted, just admin_action_log writes
- [ ] T043 [US5] Implement `POST /:id/impersonate` and `POST /impersonate/end` in controller/routes
- [ ] T044 [US5] Implement `impersonate()`/`endImpersonation()` actions in `web/src/stores/organizations.ts`, setting/clearing `impersonatingOrganizationId` and attaching `X-Impersonate-Org-Id` header on subsequent API calls (a small fetch wrapper in the store)
- [ ] T045 [US5] Add an "Impersonating <org name>" banner component shown in `AdminShell.vue` when `impersonatingOrganizationId` is set, with an "End impersonation" action
- [ ] T046 [US5] Wire "Impersonate Tenant Admin" button in `OrganizationDetail.vue` to start impersonation and route into a (placeholder, per `002`'s `Dashboard.vue`) Tenant Admin view scoped to that org

**Checkpoint**: All five user stories functional.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [ ] T047 [P] Update `docs/DB-SCHEMA.md` with the `suspended_prior_status` and `change_source` columns added in T001
- [ ] T048 [P] Update `specs/PROJECT-ROADMAP.md` M2 checklist to reflect plan+tasks completion
- [ ] T049 Run full quickstart validation (`quickstart.md` scenarios 1-6) end-to-end against the real Supabase project

---

## Dependencies & Execution Order

- **Phase 1 (Setup)** → **Phase 2 (Foundational)**: hard blocker.
- **US1 → US2**: US2's detail view is reached from US1's list, so build in order for a solo
  contributor, though both are P1 and independently testable once their own tasks are done.
- **US3** depends on US2's detail view existing as its action entry point (per spec.md's own
  "Why this priority" note) — sequence after US2.
- **US4** (P2) depends on US2's detail view for its Change Plan/Extend Trial buttons — sequence
  after US2, can run in parallel with US3.
- **US5** (P3) depends on US2's detail view for its Impersonate button — build last.

## Parallel Execution Examples

Within Phase 1, T001-T006 all touch different files and can run in parallel.

Within Phase 3, T013 (contract test) can run in parallel with T017 (Vue view scaffold, before
it's wired to the real store); T014-T016 (service → controller → store) are sequential.

Within Phase 6, T038/T039 (the two dialog components) can be built in parallel.

## Implementation Strategy

**MVP = Phase 1 + Phase 2 + Phase 3 (User Story 1 only)**: a working, searchable/filterable
organizations list is the minimum that delivers SC-001 (locate any org in <10s). Add Phase 4
(US2) immediately after since Story 3/4/5's actions all hang off the detail view. Phases 5-7
(suspend/reactivate, plan/trial, impersonation) can then ship incrementally in priority order.
