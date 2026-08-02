# Tasks: Platform Foundation & Auth

**Input**: Design documents from `/specs/002-platform-foundation-auth/`
**Prerequisites**: plan.md, research.md, data-model.md, contracts/auth-api.md, quickstart.md

**Tests**: Not explicitly requested in the spec beyond the quickstart validation scenarios;
contract/unit test tasks below are included as `[P]` tasks in each story since the spec's
Independent Test criteria require observable pass/fail behavior, but they are not TDD-gated
(implementation and test tasks may proceed together).

**Organization**: Tasks are grouped by user story from `spec.md` to enable independent
implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3, US4)
- File paths are relative to repo root

---

## Phase 1: Setup (Project Initialization)

- [ ] T001 Create `api/` and `web/` top-level directories with the subtree from `plan.md`'s Project Structure section
- [ ] T002 [P] Initialize `api/package.json` (Node 20, TypeScript, Express, `@supabase/supabase-js`, `dotenv`) and `api/tsconfig.json`
- [ ] T003 [P] Initialize `web/package.json` (Vue 3, Vite, Vue Router, Pinia, `@supabase/supabase-js`) and `web/tsconfig.json` + `web/vite.config.ts`
- [ ] T004 [P] Add `api/.eslintrc.cjs` (`@typescript-eslint`) and `api/package.json` scripts: `lint`, `typecheck`, `dev`, `build`, `test`
- [ ] T005 [P] Add `web/.eslintrc.cjs` (`eslint-plugin-vue` + `@typescript-eslint`) and `web/package.json` scripts: `lint`, `typecheck`, `dev`, `build`, `test`
- [ ] T006 [P] Create `api/.env.example` with `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `SUPABASE_JWKS_URL`, `PORT` (empty placeholders)
- [ ] T007 [P] Create `web/.env.example` with `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` (empty placeholders)
- [ ] T008 [P] Port design tokens (color variables, gradient, font stack) from `mock/css/theme.css` into `web/src/assets/theme.css`, imported by `web/src/main.ts`
- [ ] T009 Initialize `api/supabase/` via `supabase init` scaffold (config.toml) so `api/supabase/migrations/` is ready for Phase 2

**Checkpoint**: Both `api/` and `web/` install cleanly (`npm install`) and `npm run lint` / `npm run typecheck` run (even with near-empty source) before any feature code is added.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure required by every user story below — schema, RLS helpers, base app wiring.

- [ ] T010 Write migration `api/supabase/migrations/0001_schema.sql` creating all tables from `docs/DB-SCHEMA.md` (`organizations, users, subscriptions, invoices, events, event_languages, translators, translator_assignments, broadcast_sessions, listener_snapshots, usage_ledger`) plus the new `admin_action_log` table from `data-model.md`
- [ ] T011 Add `CHECK` constraints on `users` in the same migration: `role IN ('super_admin','tenant_admin')`; `organization_id NOT NULL` iff `role = 'tenant_admin'`
- [ ] T012 Write migration `api/supabase/migrations/0002_rls_helpers.sql` creating `current_org_id()` and `is_super_admin()` `SECURITY DEFINER` functions per `data-model.md`
- [ ] T013 Write migration `api/supabase/migrations/0003_rls_policies.sql` enabling RLS and adding `organization_id`/join-based policies (per `data-model.md`'s table) on every tenant-scoped table, deny-by-default
- [ ] T014 [P] Update `docs/DB-SCHEMA.md` to add the `admin_action_log` table (per Development Workflow requirement: schema changes reconciled with this doc in the same change)
- [ ] T015 [P] Create `api/src/config/env.ts` — loads and validates the four Supabase env vars, throws a clear startup error if any are missing (constitution: fail closed on misconfiguration)
- [ ] T016 [P] Create `api/src/lib/supabase/adminClient.ts` (service-role client, server-only) and `api/src/lib/supabase/requestClient.ts` (per-request client scoped to the caller's JWT, so RLS applies)
- [ ] T017 Create `api/src/middleware/auth.ts` — verifies `Authorization: Bearer` JWT against `SUPABASE_JWKS_URL`, attaches `req.user` (`id`, `role`, `organizationId`), returns 401 on missing/invalid/expired token
- [ ] T018 [P] Create `api/src/middleware/errorHandler.ts` and `api/src/middleware/requestLogger.ts`
- [ ] T019 Create `api/src/app.ts` (Express app, mounts middleware + routes) and `api/src/server.ts` (listens on `PORT`)
- [ ] T020 [P] Create `web/src/lib/supabase.ts` — frontend Supabase client using `VITE_SUPABASE_URL` + `VITE_SUPABASE_PUBLISHABLE_KEY` only (never the secret key)
- [ ] T021 [P] Create `web/src/stores/auth.ts` (Pinia) — holds `user`, `session`, `isAuthenticated`; `web/src/router/index.ts` with an auth-required route guard
- [ ] T022 [P] Create `web/src/App.vue` and `web/src/main.ts` wiring router + Pinia + `theme.css`

**Checkpoint**: Schema + RLS exist in Supabase; backend has a runnable (empty-route) server; frontend has a runnable (blank) shell. No user story below can start until this phase is done.

---

## Phase 3: User Story 1 - Organization signs up and its admin logs in securely (Priority: P1) 🎯 MVP

**Goal**: A new organization can sign up (creating an `organizations` + `users` row) and its
Tenant Admin can log in and out, per `contracts/auth-api.md`.

**Independent Test**: Sign up a new organization via `POST /api/auth/signup`, confirm the DB
rows, log out, log back in with the same credentials, confirm `GET /api/auth/me` returns that
same organization's context.

- [ ] T023 [P] [US1] Contract test `api/tests/contract/auth.signup.test.ts` — asserts 201 shape, 409 on duplicate email, 422 on missing fields (per `contracts/auth-api.md`)
- [ ] T024 [P] [US1] Contract test `api/tests/contract/auth.login.test.ts` — asserts 200 shape, generic 401 on bad credentials
- [ ] T025 [US1] Implement `api/src/modules/auth/auth.service.ts` — `signup()` (creates Supabase Auth user + `organizations` row + `public.users` row in one transaction/RPC, sets `status='trial'`, `trial_ends_at = now()+3d`) and `login()` (delegates credential check to Supabase Auth)
- [ ] T026 [US1] Implement `api/src/modules/auth/auth.controller.ts` and `api/src/modules/auth/auth.routes.ts` — `POST /signup`, `POST /login`, `GET /me` (uses `auth.ts` middleware), mounted at `/api/auth` in `app.ts`
- [ ] T027 [US1] Write a Postgres function/RPC (e.g. `api/supabase/migrations/0004_signup_rpc.sql`) that inserts `organizations` + `public.users` atomically, called from `auth.service.ts`, so a failure partway never leaves an orphaned row (Edge Case requirement)
- [ ] T028 [P] [US1] Create `web/src/views/auth/Signup.vue` (organization name, admin name, email, password) styled per `mock/index.html`/`mock/css/theme.css` visual language
- [ ] T029 [P] [US1] Create `web/src/views/auth/Login.vue` (email, password, generic error message on failure)
- [ ] T030 [US1] Wire `Signup.vue`/`Login.vue` to `stores/auth.ts` (calls `api/auth/signup` and `/login`, stores session, redirects into the app shell) and add both routes to `router/index.ts`

**Checkpoint**: User Story 1 fully functional and independently testable/demoable.

---

## Phase 4: User Story 2 - One organization's data is never visible to another (Priority: P1)

**Goal**: Prove the RLS policies from Phase 2 actually hold under two real organizations.

**Independent Test**: Create two organizations via US1's signup flow; confirm Org A's Tenant
Admin cannot read/write any Org B row through any client (frontend Supabase client or backend
API), including by guessing an ID.

- [ ] T031 [P] [US2] Integration test `api/tests/contract/rls.isolation.test.ts` — using two signed-up test organizations' JWTs, asserts querying `organizations`/`users` (and any other already-created table) as Org A never returns Org B's rows, including direct-by-ID lookups
- [ ] T032 [US2] Add a regression check script `api/tests/contract/rls.no-policy.test.ts` (or documented manual step in `quickstart.md`) asserting a table with RLS enabled and no policy denies all access by default — codifies the fail-closed guarantee
- [ ] T033 [US2] Review and finalize the join-based RLS policies (`event_languages`, `translator_assignments`, `broadcast_sessions`, `listener_snapshots`) added in T013 against the two-org test data from T031, fixing any policy gaps found

**Checkpoint**: User Stories 1 AND 2 both independently functional.

---

## Phase 5: User Story 3 - Super Admin has an explicit, auditable path across organizations (Priority: P2)

**Goal**: A distinct, logged Super Admin path exists and is provably unreachable by Tenant Admins.

**Independent Test**: Log in as Super Admin, confirm cross-org read access via the designated
path; log in as Tenant Admin and confirm the same path is denied; confirm the access is logged
to `admin_action_log`.

- [ ] T034 [P] [US3] Integration test `api/tests/contract/superadmin.access.test.ts` — Super Admin JWT can read across orgs; Tenant Admin JWT attempting the same denied
- [ ] T035 [US3] Create `api/src/middleware/adminActionLogger.ts` — on any request served through the `is_super_admin()` RLS branch (detected via `req.user.role === 'super_admin'` acting on a non-null target `organization_id`), writes a row to `admin_action_log` (`actor_user_id`, `organization_id`, `action`, `created_at`)
- [ ] T036 [US3] Wire `adminActionLogger` into `api/src/app.ts` for all authenticated routes and add a one-time setup script/doc note (`quickstart.md` already covers out-of-band Super Admin provisioning) for creating the first `super_admin` row directly in Supabase

**Checkpoint**: User Stories 1, 2, AND 3 independently functional.

---

## Phase 6: User Story 4 - Engineers can stand up a working local/dev environment safely (Priority: P3)

**Goal**: A developer can follow docs alone to reach a working local `api/` + `web/` + Supabase setup.

**Independent Test**: Follow `quickstart.md` on a clean checkout; reach a running backend +
frontend connected to a real Supabase project without hardcoding secrets; `npm run lint` /
`npm run typecheck` fail on introduced errors.

- [ ] T037 [P] [US4] Add root `README.md` section (or `api/README.md` + `web/README.md`) linking to `specs/002-platform-foundation-auth/quickstart.md` as the canonical setup guide
- [ ] T038 [P] [US4] Verify `api/tsconfig.json`/`web/tsconfig.json` are strict enough that a deliberate type error fails `npm run typecheck` (smoke-test, then revert the deliberate error)
- [ ] T039 [US4] Confirm `.gitignore` at repo root and inside `api/`/`web/` excludes `.env`, `node_modules`, `dist`/`build` (do not commit real secrets)

**Checkpoint**: All four user stories independently functional and documented.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [ ] T040 [P] Add `api/README.md` documenting the module boundary (this module = auth + schema/RLS only; business logic for events/billing/broadcast belongs to later modules per `specs/PROJECT-ROADMAP.md`)
- [ ] T041 [P] Update `specs/PROJECT-ROADMAP.md` M1 checklist items to checked/linked now that `002-platform-foundation-auth` has plan+tasks
- [ ] T042 Run full quickstart validation (`quickstart.md` scenarios 1-5) end-to-end against a real Supabase project and record results

---

## Dependencies & Execution Order

- **Phase 1 (Setup)** → **Phase 2 (Foundational)**: hard blocker, no user story work starts before both complete.
- **User Stories (Phase 3-6)**: US1 and US2 are both P1 and can be built in parallel by separate contributors once Phase 2 is done (US2's tests depend on US1's signup existing to create test orgs, so in practice sequence US1 → US2 for a solo contributor). US3 (P2) depends on Phase 2's RLS helpers but not on US1/US2 completion. US4 (P3) can start any time after Phase 1.
- **Phase 7 (Polish)**: after all desired user stories are complete.

## Parallel Execution Examples

Within Phase 1, T002-T008 (excluding T001, T009) can all run in parallel — different files, no shared state.

Within Phase 2, T014-T022 can mostly run in parallel once T010-T013 (migrations, sequential — each builds on the prior file) are applied.

Within Phase 3, T023/T024 (tests) and T028/T029 (Vue views) can run in parallel with each other; T025-T027 (service/routes/RPC) are sequential.

## Implementation Strategy

**MVP = Phase 1 + Phase 2 + Phase 3 (User Story 1 only)**: gets a working signup/login loop
against real Supabase Auth + schema, which is the minimum needed to unblock manual testing of
every later module. Add Phase 4 (US2) immediately after for the tenant-isolation guarantee
before any real customer data exists. Phases 5-6 (US3, US4) can follow incrementally.
