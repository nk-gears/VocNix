# Implementation Plan: Always Free Unrestricted Subscription Plan

**Branch**: `001-always-free-plan` | **Date**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

## Technical Context

- **Framework**: Next.js 14.2.15 (App Router), TypeScript 5.9 (`strict: true`)
- **Data Layer**: `lib/db/repository.ts` (Supabase PostgreSQL + `data/vocnix_db.json` fallback)
- **Affected Files**:
  - `lib/types/database.ts` — optional `is_unlimited` / `isUnlimited` flag on `Plan` if helpful
  - `supabase/migrations/009_always_free_and_translator_password.sql` — idempotent upsert of `always-free` plan (shared cleanly or `009_always_free_plan.sql` + `010_event_translator_password.sql` so each spec has its own sequential migration!)
  - `lib/db/repository.ts` — add `isUnlimitedPlan(plan)`, seed `alwaysFreePlan` in `initMemoryStore()` and `getPlans()`, update `mapPlanIdentifier()` and `getPlanById()`, update `getOrganizationUsage()` and `getAllOrganizationsForAdmin()` to emit `isUnlimited` and force `isLimitExceeded: false`
  - `app/api/livekit/audience-token/route.ts` — bypass `max_listeners` enforcement when `plan.slug === 'always-free'` or `max_listeners === 0`
  - `app/admin/page.tsx` — show `Unlimited` in org table, create modal, and edit modal without "Exceeded" alerts
  - `app/dashboard/page.tsx` — show `Unlimited` quota card, fix `isCurrent` active-plan check so `free` doesn't match `always-free`, render `Always Free Plan` card cleanly in Billing/Plans tab

## Constitution Check

- **I. Audio-Only Human Translation**: Compliant (plan tier only).
- **II. Tenant & Room Isolation**: Compliant (org isolation, suspension, event lifecycle, and read-only audience grants stay enforced).
- **III. Bandwidth-First Real-Time Design**: Compliant (mono default unaffected).
- **IV. Dual Persistence & Graceful Fallback**: Compliant (sequential SQL migration `009_always_free_plan.sql` + Supabase & memory/disk fallback).
- **V. Spec-First & Verified Delivery**: Compliant (`npx tsc --noEmit`, integration test, `npm run build`).
- **VI. Zero Secrets & Minimal Scope**: Compliant.

## Tasks Plan

See [tasks.md](./tasks.md).
