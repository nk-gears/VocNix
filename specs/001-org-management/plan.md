# Implementation Plan: Organization Management for Admin Role

**Branch**: `001-org-management` | **Date**: 2026-07-30 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/001-org-management/spec.md`

## Summary

Build the Super Admin's organization oversight surface on top of the auth/schema/RLS
foundation from `002-platform-foundation-auth`: an organizations list (search/filter), a
per-organization detail view (usage, billing, event history, org info), and four mutating
actions — suspend/reactivate, manual plan change, trial extension, and Tenant Admin
impersonation — each attributable to the acting Super Admin via `admin_action_log`. Ships as a
new `api/src/modules/organizations` backend module and a Vue app shell (sidebar/topbar per
`mock/super-admin/dashboard.html`) with two views, reusing the `002` module's auth/session
plumbing.

## Technical Context

**Language/Version**: TypeScript 5.x (same as `002`), Node.js 20, Vue 3

**Primary Dependencies**: Express, `@supabase/supabase-js`, Vue Router, Pinia, Chart.js
(matches `mock/js/app.js`'s existing chart usage for the revenue/plan-mix visuals)

**Storage**: Supabase Postgres — reuses tables created in `002` (`organizations`,
`subscriptions`, `events`, `usage_ledger`, `admin_action_log`); no new tables needed.

**Testing**: Vitest + Supertest (contract tests for the new `/api/organizations/*` routes)

**Target Platform**: Same as `002` — Node backend, browser SPA frontend

**Project Type**: Web application, extending the existing `api/` + `web/` structure from `002`

**Performance Goals**: List/detail views should feel instant for the stated MVP scale
(SC-001: locate any org in <10s) — no specific backend throughput target beyond typical
interactive dashboard latency.

**Constraints**: All mutating actions MUST go through the backend (not direct
Supabase-client writes from `web/`) so `admin_action_log` writes are atomic with the state
change (FR-007, FR-011); RLS alone is necessary but not sufficient here since the *logging*
requirement can't be expressed as an RLS policy.

**Scale/Scope**: 5 P1-P3 user stories, ~184 orgs in the mock's illustrative data — no pagination
requirement called out explicitly in the spec, but list endpoint should support it for
forward-compatibility without over-building (simple `limit`/`offset` query params, not a full
cursor system).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|---|---|---|
| I. Human-Interpreted Audio Only | No audio/AI/video path touched — pure admin CRUD/oversight. | PASS |
| II. Link-Based Identity for Translators & Audience | Not touched — this feature only concerns Super Admin/Tenant Admin accounts already governed by `002`. | PASS |
| III. Server-Enforced Plan Limits | Plan change here *sets* limits (via `subscriptions`); enforcement of those limits at event/broadcast time is M4/M8's job, not this feature's — explicitly out of scope per Edge Case FR-014 (lowering a limit doesn't retroactively kill running events). | PASS (deferred correctly) |
| IV. Multi-Tenant Isolation via Supabase RLS | Super Admin's cross-org reads/writes go through the `is_super_admin()` RLS branch from `002`, not a new bypass; every mutating action is additionally logged to `admin_action_log` (FR-007, FR-011), satisfying "auditable" cross-tenant access. | PASS |
| V. Uninterrupted Pause/Resume | Not applicable — no broadcast session logic here. Suspend's "end live broadcast sessions" (FR-004) is a documented dependency on M6, stubbed as a DB-level no-op until M6 exists (see Assumptions below). | N/A / deferred |
| VI. Lean, Supabase-Native Stack | Reuses `002`'s Supabase client setup; Chart.js is already an existing mock dependency (`mock/js/app.js`), not a new architectural layer — used client-side only for the two dashboard charts. | PASS |

No violations requiring Complexity Tracking justification.

**Assumption carried from spec.md, restated for implementation**: FR-004's "end any
currently-live broadcast sessions" on suspend cannot be fully implemented until `broadcast_sessions`
has a running-session concept wired up by M6 (Translator Broadcast). This plan implements the
DB-level effect (marking sessions with no `ended_at` as ended, if any exist) but the *live*
WebRTC/LiveKit teardown side effect is explicitly out of scope until M6 ships — flagged here per
the constitution's requirement not to silently assume scope.

## Project Structure

### Documentation (this feature)

```text
specs/001-org-management/
├── plan.md              # This file
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
└── tasks.md
```

### Source Code (repository root)

```text
api/src/modules/organizations/     # NEW — this feature's backend module
├── organizations.routes.ts         # GET /, GET /:id, POST /:id/suspend, /reactivate,
│                                    #   /change-plan, /extend-trial, /impersonate, /end-impersonation
├── organizations.controller.ts
└── organizations.service.ts

api/src/middleware/
└── requireSuperAdmin.ts             # NEW — 403s any non-super_admin caller before the route body runs

web/src/
├── layouts/
│   └── AdminShell.vue               # NEW — sidebar + topbar shell, ported from mock/super-admin/*.html
├── views/super-admin/
│   ├── OrganizationsList.vue         # NEW
│   └── OrganizationDetail.vue        # NEW
├── components/organizations/
│   ├── SuspendDialog.vue
│   ├── ChangePlanDialog.vue
│   └── ExtendTrialDialog.vue
├── stores/
│   └── organizations.ts             # NEW — Pinia store wrapping the /api/organizations/* calls
└── router/index.ts                  # MODIFIED — add /super-admin/organizations(/:id) routes
```

**Structure Decision**: Extends the existing `api/`/`web/` layout from `002-platform-foundation-auth`
rather than introducing a new top-level project. Backend logic lives in its own `organizations`
module (mirrors the `auth` module's shape). Frontend introduces a `layouts/` folder for the
shared admin shell (sidebar/topbar), since this is the first feature needing chrome beyond the
bare `center-wrap` auth screens.

## Complexity Tracking

*No constitution violations — table intentionally omitted.*
