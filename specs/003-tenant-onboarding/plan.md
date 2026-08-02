# Implementation Plan: Tenant Onboarding & Organization Settings

**Branch**: `003-tenant-onboarding` | **Date**: 2026-07-30 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/003-tenant-onboarding/spec.md`

## Summary

Build the Tenant Admin's own-organization surface on top of `002`'s auth/schema and `001`'s
Super Admin patterns: a usage dashboard (minutes/events vs. plan limits, 90% warning, event
history), server-enforced trial-to-read-only lockout, an organization settings page
(name/contact, Pro+-gated logo), all scoped to the caller's own organization via RLS. Ships as
a new `api/src/modules/tenant` backend module and two Vue views reusing the `AdminShell.vue`
layout pattern from `001-org-management` with a Tenant Admin nav set.

## Technical Context

**Language/Version**: TypeScript 5.x, Node.js 20, Vue 3 (same as `001`/`002`)

**Primary Dependencies**: Express, `@supabase/supabase-js`, Vue Router, Pinia. Logo upload uses
Supabase Storage (already part of the constitution's "Lean, Supabase-Native Stack" primitives)
rather than a hand-rolled file upload path.

**Storage**: Supabase Postgres — reuses `organizations`, `usage_ledger`, `events` from `002`;
adds `organizations.contact_email`, `organizations.contact_phone`, `organizations.logo_url`
columns (no new tables). Logo binary goes to a new Supabase Storage bucket `organization-logos`.

**Testing**: Vitest + Supertest (contract tests for `/api/tenant/*` routes)

**Target Platform**: Same as `001`/`002`

**Project Type**: Web application, extending the existing `api/` + `web/` structure

**Performance Goals**: Dashboard should load within typical interactive-UI latency (SC-001:
<5s to determine plan-limit status) — no new performance targets beyond what `002`/`001`
already assume.

**Constraints**: The read-only lockout (FR-005) MUST be enforced server-side wherever event/
broadcast creation will eventually be checked (constitution Principle III) — this feature
defines the *status derivation and gate check* as a reusable service function; the actual
event-creation endpoint that calls it belongs to M4 and does not exist yet, so this feature
also exposes the check as a small helper other modules can call, rather than only inlining it
in a UI it doesn't otherwise own.

**Scale/Scope**: Single-organization-scoped views; no cross-tenant concerns beyond what `002`'s
RLS already guarantees.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|---|---|---|
| I. Human-Interpreted Audio Only | No audio/AI/video path touched. | PASS |
| II. Link-Based Identity for Translators & Audience | Not touched — Tenant Admin only, already an account-holding role per `002`. | PASS |
| III. Server-Enforced Plan Limits | The read-only gate (FR-005/FR-006) is implemented as a backend function (`ensureReadOnlyIfLapsed(org)`), not a client-side-only check; usage/90%-warning figures are computed server-side from `usage_ledger`, matching `001`'s existing rollup pattern. | PASS |
| IV. Multi-Tenant Isolation via Supabase RLS | All reads/writes go through a request-scoped Supabase client relying on `002`'s existing RLS (`organization_id = current_org_id()`) — Tenant Admin never needs the `is_super_admin()` branch. No new bypass introduced. | PASS |
| V. Uninterrupted Pause/Resume | Not applicable. | N/A |
| VI. Lean, Supabase-Native Stack | Logo upload uses Supabase Storage (native primitive) rather than a custom file server; no new infrastructure. | PASS |

No violations requiring Complexity Tracking justification.

## Project Structure

### Documentation (this feature)

```text
specs/003-tenant-onboarding/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
└── tasks.md
```

### Source Code (repository root)

```text
api/src/modules/tenant/               # NEW
├── tenant.routes.ts                   # GET /dashboard, GET /settings, PATCH /settings,
│                                      #   POST /settings/logo
├── tenant.controller.ts
└── tenant.service.ts                  # includes ensureReadOnlyIfLapsed(org) — reusable status-gate helper

api/src/middleware/
└── requireTenantAdmin.ts              # NEW — 403s any caller whose role !== 'tenant_admin'

web/src/
├── views/tenant-admin/
│   ├── Dashboard.vue                  # NEW — replaces the 002 placeholder Dashboard.vue for
│   │                                  #   tenant_admin role; usage cards, 90% banner, event history
│   └── OrganizationSettings.vue       # NEW — name/contact form, Pro+-gated logo upload
├── stores/
│   └── tenant.ts                      # NEW — Pinia store wrapping /api/tenant/*
└── router/index.ts                    # MODIFIED — /dashboard now requires tenant_admin role and
                                       #   renders the real Dashboard.vue; add /settings route
```

**Structure Decision**: Extends `api/`/`web/` as with `001`. The existing `002` placeholder
`web/src/views/Dashboard.vue` is replaced by this feature's real
`web/src/views/tenant-admin/Dashboard.vue` for the `tenant_admin` role — `002` explicitly
documented that placeholder as temporary. No new top-level layout is introduced;
`AdminShell.vue` from `001` is reused with a Tenant Admin-specific nav item set (Dashboard,
Settings) passed in, since the shell's sidebar content already varies by what's linked, not by
a hardcoded role.

## Complexity Tracking

*No constitution violations — table intentionally omitted.*
