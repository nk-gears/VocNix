# Implementation Plan: Billing & Subscription

**Branch**: `009-billing-subscription` | **Date**: 2026-08-01 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/009-billing-subscription/spec.md`

## Summary

Replace online payment with an offline voucher/redeem-code model: a Super Admin generates
unique, single-use codes carrying a plan/duration/amount; a Tenant Admin redeems one to
activate/extend their organization's plan, producing an invoice record and a new renewal date.
Single-use safety under concurrency comes from a plain atomic `UPDATE ... WHERE status =
'unused'` (PostgREST/Postgres row-level locking), not a custom transaction function. A "won't
renew" marker on the organization, checked lazily by the same `ensureReadOnlyIfLapsed()` helper
`003-tenant-onboarding` already established, handles Story 3's non-renewal lapse. Ships as a
new `api/src/modules/billing` module (routes split by role, mirroring `rooms`'s per-route
middleware pattern) and a Tenant Admin `Billing.vue` + Super Admin voucher-generation view.

## Technical Context

**Language/Version**: TypeScript 5.x, Node.js 20, Vue 3 (same as prior features)

**Primary Dependencies**: Express, `@supabase/supabase-js`, `node:crypto` (`randomBytes` for
code generation, same approach as `004`/`005`'s link tokens) — no new dependencies.

**Storage**: Supabase Postgres — new `redeem_codes` table; `organizations.cancel_at_period_end`
column; `subscriptions.change_source` check constraint widened to include
`'voucher_redemption'`.

**Testing**: Vitest + Supertest (contract tests for `/api/billing/*` routes), including an
explicit concurrent-redemption test for FR-011.

**Target Platform**: Same as prior features

**Project Type**: Web application, extending the existing `api/` + `web/` structure

**Performance Goals**: SC-001 (<5s from redeem to updated plan/limits).

**Constraints**: The single-use guarantee (FR-002, FR-011, SC-002) MUST hold under concurrent
requests — enforced via one atomic conditional `UPDATE` executed through the request-scoped
(RLS-governed) client, not application-level locking, which would not be safe across multiple
server processes/requests. Redemption MUST be rejected for Suspended organizations (FR-005),
reusing `001-org-management`'s existing `status` check pattern.

**Scale/Scope**: 4 user stories (redeem, view billing, decline-to-renew, admin generate +
revenue summary). One new table, one new organization column, one widened check constraint.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|---|---|---|
| I. Human-Interpreted Audio Only | Not touched. | N/A |
| II. Link-Based Identity for Translators & Audience | Not touched — this feature only concerns Super Admin/Tenant Admin accounts. | N/A |
| III. Server-Enforced Plan Limits | Redemption updates plan limits via the same `limitsForPlan()` source of truth every other module reads (`008-usage-tracking`'s audited single source), applied server-side on redemption, never client-computed. | PASS |
| IV. Multi-Tenant Isolation via Supabase RLS | All Tenant Admin routes use the request-scoped client; `redeem_codes` gets RLS split by operation (INSERT: Super Admin only; SELECT: unused codes or the caller's own org's redeemed history or Super Admin; UPDATE: unused codes claimable by any tenant_admin, but the resulting row's `redeemed_by_organization_id` MUST equal the caller's own org via `WITH CHECK`) — no bypass. | PASS |
| V. Uninterrupted Pause/Resume | Not applicable. | N/A |
| VI. Lean, Supabase-Native Stack | No new dependency — code generation reuses the same `crypto.randomBytes` approach already used for link tokens; no payment gateway SDK introduced, which is this feature's entire point. | PASS |

No violations requiring Complexity Tracking justification.

## Project Structure

### Documentation (this feature)

```text
specs/009-billing-subscription/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
└── tasks.md
```

### Source Code (repository root)

```text
api/supabase/migrations/
└── 0009_redeem_codes.sql                # NEW — redeem_codes table + RLS,
                                          #   organizations.cancel_at_period_end,
                                          #   widened subscriptions.change_source check

api/src/modules/billing/                # NEW
├── billing.routes.ts                    # GET /me, POST /redeem, POST /cancel-at-period-end
│                                        #   (requireTenantAdmin); POST /codes,
│                                        #   GET /revenue-summary (requireSuperAdmin)
├── billing.controller.ts
└── billing.service.ts

api/src/modules/tenant/tenant.service.ts # MODIFIED — ensureReadOnlyIfLapsed() also checks
                                          #   cancel_at_period_end + subscription period end
                                          #   (research.md), not just trial_ends_at

web/src/views/tenant-admin/
└── Billing.vue                          # NEW — current plan, redeem-code form, invoice
                                          #   history, won't-renew toggle, per
                                          #   mock/tenant-admin/billing.html

web/src/views/super-admin/
└── VoucherCodes.vue                     # NEW — generate codes, revenue summary

web/src/stores/billing.ts                # NEW
web/src/router/index.ts                  # MODIFIED — add /billing, /super-admin/vouchers routes
web/src/layouts/navItems.ts              # MODIFIED — add Billing (tenant) / Vouchers (super admin) entries
```

**Structure Decision**: A new `billing` backend module housing both Tenant Admin- and Super
Admin-facing routes (per-route role middleware, mirroring `rooms`'s pattern), since they share
the same underlying `redeem_codes`/`invoices`/`subscriptions` data. `ensureReadOnlyIfLapsed()`
is extended in place (not renamed) since it's already called from every module that needs
up-to-date organization status (`003`, `004`, `006`) — extending it means those callers get the
new lapse condition for free.

## Complexity Tracking

*No constitution violations — table intentionally omitted.*
