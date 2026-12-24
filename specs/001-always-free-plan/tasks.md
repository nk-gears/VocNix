# Tasks: Always Free Unrestricted Subscription Plan

## Phase 1: Schema & Types

- [X] T001 Add sequential SQL migration in `supabase/migrations/009_always_free_plan.sql` to upsert `always-free` plan idempotently
- [X] T002 [P] Add optional `is_unlimited` / `isUnlimited` metadata fields to `Plan` in `lib/types/database.ts`

## Phase 2: Repository & Limit Enforcement (US1 & US2)

- [X] T003 [US1] Add `isUnlimitedPlan()` helper, `alwaysFreePlan` definition (`initMemoryStore` + `getPlans`), and alias resolution (`always-free`, `always_free`, `plan-always-free`) in `lib/db/repository.ts`
- [X] T004 [US2] Update `getOrganizationUsage()` and `getAllOrganizationsForAdmin()` in `lib/db/repository.ts` to expose `isUnlimited` and force `isLimitExceeded: false` for Always Free organizations
- [X] T005 [US2] Bypass listener capacity cap in `app/api/livekit/audience-token/route.ts` when the organization's plan is unrestricted (`always-free` or `max_listeners === 0`)

## Phase 3: Admin & Tenant UI (US1 & US2)

- [X] T006 [P] [US1] Display `Unlimited` quota/badge and support selecting Always Free without "Exceeded" warnings in `app/admin/page.tsx`
- [X] T007 [P] [US2] Display `Unlimited` quota card, fix `isCurrent` active-plan comparison (prevent `free` matching `always-free`), and render Always Free card in `app/dashboard/page.tsx`

## Phase 4: Verification

- [X] T008 Add integration test script `test_always_free_plan.mjs` covering org assignment, unlimited usage bypass, and audience limit bypass
