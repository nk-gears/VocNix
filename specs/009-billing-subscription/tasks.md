# Tasks: Billing & Subscription

**Input**: Design documents from `/specs/009-billing-subscription/`
**Prerequisites**: plan.md, research.md, data-model.md, contracts/billing-api.md, quickstart.md
**Depends on**: `001` (plan-limits/changePlan pattern), `002` (schema), `003`
(`ensureReadOnlyIfLapsed()`) already implemented.

## Format: `[ID] [P?] [Story] Description`

---

## Phase 1: Setup

- [ ] T001 [P] Write migration `api/supabase/migrations/0009_redeem_codes.sql` — `redeem_codes` table + RLS (research.md #2), `organizations.cancel_at_period_end`, widened `subscriptions.change_source` check constraint
- [ ] T002 [P] Create `api/src/modules/billing/` directory with empty `billing.routes.ts`, `billing.controller.ts`, `billing.service.ts` stubs

**Checkpoint**: Migration ready; scaffolding exists.

---

## Phase 2: Foundational

- [ ] T003 Push migration `0009_redeem_codes.sql`
- [ ] T004 Extend `ensureReadOnlyIfLapsed()` in `api/src/modules/tenant/tenant.service.ts` with the second lapse condition (`cancel_at_period_end` + lapsed `subscriptions.current_period_end` → `status='cancelled'`), per research.md #3
- [ ] T005 Mount `billingRouter` at `/api/billing` in `api/src/app.ts`
- [ ] T006 [P] Create `web/src/stores/billing.ts` (Pinia) with empty action stubs matching `contracts/billing-api.md`
- [ ] T007 [P] Add `/billing` (Tenant Admin) and `/super-admin/vouchers` (Super Admin) routes to `web/src/router/index.ts`; add corresponding nav entries in `web/src/layouts/navItems.ts`

**Checkpoint**: Routing/store exist; no user story has real behavior yet.

---

## Phase 3: User Story 1 - Tenant Admin redeems a voucher code (Priority: P1) 🎯 MVP

**Goal**: Redeem a valid code; plan/limits/renewal update immediately; single-use enforced.

**Independent Test**: Redeem a valid unused code; confirm plan/status/renewal update and the
code cannot be redeemed again; confirm invalid/already-used/suspended-org rejections.

- [ ] T008 [P] [US1] Contract test `api/tests/contract/billing.redeem.test.ts` — asserts success shape, `404 INVALID_CODE`, `409 ALREADY_REDEEMED`, `403 ORG_SUSPENDED`, and a concurrent-redemption test asserting exactly one of two simultaneous requests succeeds (FR-011)
- [ ] T009 [US1] Implement `redeem(accessToken, code)` in `billing.service.ts` — atomic claim (research.md #1), plan/status update (reusing `limitsForPlan()`), `subscriptions` insert (`change_source='voucher_redemption'`), `invoices` insert, clears `cancel_at_period_end`
- [ ] T010 [US1] Implement `POST /redeem` in `billing.controller.ts` + `billing.routes.ts` (`requireTenantAdmin`)
- [ ] T011 [US1] Implement `redeem()` action in `web/src/stores/billing.ts`
- [ ] T012 [US1] Build the redeem-code form section of `web/src/views/tenant-admin/Billing.vue`

**Checkpoint**: User Story 1 fully functional — MVP deliverable.

---

## Phase 4: User Story 2 - Tenant Admin views current plan and billing history (Priority: P1)

**Goal**: Billing page shows current plan/renewal and invoice history.

**Independent Test**: View billing page after a redemption; confirm plan/renewal/history shown
correctly; a fresh org shows an explicit empty history state.

- [ ] T013 [P] [US2] Contract test `api/tests/contract/billing.me.test.ts` — asserts response shape, empty-history case
- [ ] T014 [US2] Implement `getMe(accessToken)` in `billing.service.ts` + `GET /me` in controller/routes
- [ ] T015 [US2] Implement `getMe()` action in `web/src/stores/billing.ts`
- [ ] T016 [US2] Build the plan-summary + invoice-history table sections of `Billing.vue`, per `mock/tenant-admin/billing.html`

**Checkpoint**: User Stories 1 AND 2 functional.

---

## Phase 5: User Story 3 - Tenant Admin declines to continue past the current period (Priority: P2)

**Goal**: "Won't renew" marker; lapses to `cancelled` (read-only) at period end if not renewed.

**Independent Test**: Mark won't-renew; confirm continued access; simulate period end passing;
confirm lapse to `cancelled`; confirm a new redemption clears the marker.

- [ ] T017 [P] [US3] Contract test `api/tests/contract/billing.cancelAtPeriodEnd.test.ts` — asserts toggle persists, is cleared by a subsequent successful redemption
- [ ] T018 [US3] Implement `setCancelAtPeriodEnd(accessToken, cancel)` in `billing.service.ts` + `POST /cancel-at-period-end` in controller/routes
- [ ] T019 [US3] Verify T004's extended `ensureReadOnlyIfLapsed()` correctly transitions to `cancelled` (contract test in `api/tests/contract/tenant.cancelledLapse.test.ts`)
- [ ] T020 [US3] Implement `setCancelAtPeriodEnd()` action in `web/src/stores/billing.ts` + toggle UI in `Billing.vue`

**Checkpoint**: User Stories 1-3 functional.

---

## Phase 6: User Story 4 - Super Admin generates codes and sees revenue summary (Priority: P2)

**Goal**: Code generation; revenue summary from redeemed codes.

**Independent Test**: Generate a code with plan/duration/amount; after redemption, confirm the
revenue summary reflects it; confirm un-redeemed codes are excluded.

- [ ] T021 [P] [US4] Contract test `api/tests/contract/billing.codes.test.ts` — asserts code generation shape/uniqueness, `403` for non-Super-Admin caller
- [ ] T022 [P] [US4] Contract test `api/tests/contract/billing.revenueSummary.test.ts` — asserts total/breakdown reflects only redeemed codes
- [ ] T023 [US4] Implement `generateCode(accessToken, {plan, durationDays, amount})` in `billing.service.ts` (research.md #4 for code format) + `POST /codes` in controller/routes (`requireSuperAdmin`)
- [ ] T024 [US4] Implement `getRevenueSummary(accessToken)` in `billing.service.ts` (research.md #5) + `GET /revenue-summary` in controller/routes (`requireSuperAdmin`)
- [ ] T025 [US4] Implement both actions in `web/src/stores/billing.ts`
- [ ] T026 [US4] Build `web/src/views/super-admin/VoucherCodes.vue` — code-generation form, revenue summary display

**Checkpoint**: All four user stories functional.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [ ] T027 [P] Update `docs/DB-SCHEMA.md` with `redeem_codes`, `organizations.cancel_at_period_end`, and the widened `subscriptions.change_source` values
- [ ] T028 [P] Update `specs/PROJECT-ROADMAP.md` M9 checklist to reflect the voucher-based redesign and plan+tasks completion
- [ ] T029 Run full quickstart validation (`quickstart.md` scenarios 1-5) end-to-end against the real Supabase project, including the concurrency test

---

## Dependencies & Execution Order

- **Phase 1 (Setup)** → **Phase 2 (Foundational)**: hard blocker.
- **US1 → US2**: US2's billing page is naturally exercised using a redemption from US1 — build
  in order, though both are P1.
- **US3** (P2) extends the same `Billing.vue` page and `ensureReadOnlyIfLapsed()` — sequence
  after US2.
- **US4** (P3→P2 per spec.md) is the supply side of US1 (codes have to come from somewhere) but
  is independently testable once US1's redemption exists to verify against — build in parallel
  with US2/US3 if multiple contributors, otherwise last for a solo contributor.

## Parallel Execution Examples

Within Phase 1, T001-T002 touch different concerns and can run in parallel.

Within Phase 6, T021/T022 (contract tests) can run in parallel with each other and with T026
(Vue view scaffold) before wiring to the real service functions.

## Implementation Strategy

**MVP = Phase 1 + Phase 2 + Phase 3 (User Story 1 only)**: a working, concurrency-safe
redemption flow is the minimum that delivers real revenue-critical value. Add Phase 4 (US2)
immediately after for visibility. Phases 5-6 (won't-renew, admin code generation/revenue) ship
incrementally after.
