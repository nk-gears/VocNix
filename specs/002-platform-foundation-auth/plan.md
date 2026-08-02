# Implementation Plan: Platform Foundation & Auth

**Branch**: `002-platform-foundation-auth` | **Date**: 2026-07-29 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/002-platform-foundation-auth/spec.md`

## Summary

Stand up the cross-cutting infrastructure every other VocNix module depends on: a Node.js
backend (`api/`) and a Vue.js frontend (`web/`), a Supabase Postgres schema covering every
entity in `docs/DB-SCHEMA.md`, Supabase Auth restricted to `super_admin`/`tenant_admin`
accounts, RLS policies scoping every tenant-owned table to `organization_id` with an explicit
auditable Super Admin cross-tenant path, environment/secret management via `.env` (already
present at repo root with empty Supabase keys), and baseline lint/type-check tooling for both
codebases. No end-user feature ships from this module; it unblocks M2–M9.

## Technical Context

**Language/Version**: Node.js 20 LTS (backend), TypeScript 5.x on both sides

**Primary Dependencies**: Express (backend HTTP API), `@supabase/supabase-js` (backend +
frontend Supabase client), Vue 3 + Vite (frontend), Pinia (frontend state), Vue Router

**Storage**: Supabase Postgres (free tier), accessed via Supabase Auth + RLS — no separate ORM;
raw SQL migrations under `api/supabase/migrations`

**Testing**: Vitest for both `api/` and `web/` (unit); Supertest for `api/` HTTP contract tests

**Target Platform**: Linux server (backend, containerizable), modern evergreen browsers
(frontend SPA)

**Project Type**: Web application (frontend + backend, per Option 2 below)

**Performance Goals**: Not yet load-bearing for this infra module — no specific throughput
target; auth requests should complete comfortably within normal interactive-UI latency
(sub-second) on Supabase free tier.

**Constraints**: Must not introduce infrastructure beyond Node.js/Vue/Supabase/LiveKit
(constitution Principle VI — Lean, Supabase-Native Stack). RLS is the only tenant boundary
(Principle IV) — no client-side-only filtering permitted.

**Scale/Scope**: Solo/small-team MVP (constitution VI); schema covers 10 tables from
`docs/DB-SCHEMA.md`; 2 login-capable roles (`super_admin`, `tenant_admin`).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|---|---|---|
| I. Human-Interpreted Audio Only | This module is auth/schema/infra only — no audio/AI/video path introduced. | PASS |
| II. Link-Based Identity for Translators & Audience | Schema's `users` table only supports `super_admin`/`tenant_admin`; Translators/Audience get no `users` row, authenticated later (M5-M7) via `event_languages` link tokens, not built here. | PASS |
| III. Server-Enforced Plan Limits | Not yet applicable — `subscriptions`/`usage_ledger` tables are created here but limit *enforcement* logic belongs to M4/M8. This module only ensures the tables/columns exist. | PASS (deferred correctly) |
| IV. Multi-Tenant Isolation via Supabase RLS | Every tenant-scoped table gets an RLS policy scoped to `organization_id`; Super Admin gets an explicit service-role-backed path (`is_super_admin()` policy check), not a blanket bypass. Deny-by-default (fail closed) is the explicit baseline. | PASS |
| V. Uninterrupted Pause/Resume | Not applicable to this module (no broadcast session logic here). | N/A |
| VI. Lean, Supabase-Native Stack | Uses Supabase Auth + RLS directly; no extra DB, no auth-as-a-service beyond Supabase; Express kept minimal (routing + validation only, no heavy framework). | PASS |

No violations requiring Complexity Tracking justification.

## Project Structure

### Documentation (this feature)

```text
specs/002-platform-foundation-auth/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output (/speckit-plan command)
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/           # Phase 1 output (/speckit-plan command)
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
api/                              # Node.js backend
├── src/
│   ├── config/                   # env loading, Supabase client factory
│   ├── middleware/                # auth (JWT verify), error handler, request logger
│   ├── modules/
│   │   └── auth/                 # signup, login, session — this module's only routes
│   │       ├── auth.routes.ts
│   │       ├── auth.controller.ts
│   │       └── auth.service.ts
│   ├── lib/supabase/              # admin client (service role) + request-scoped client
│   ├── app.ts
│   └── server.ts
├── supabase/
│   └── migrations/                # SQL: schema + RLS policies, timestamped
├── tests/
│   ├── contract/                  # Supertest: signup/login/RLS-denial contract tests
│   └── unit/
├── .env.example
├── package.json
├── tsconfig.json
└── .eslintrc.cjs

web/                               # Vue.js frontend
├── src/
│   ├── assets/                    # ported theme tokens from mock/css/theme.css
│   ├── components/
│   ├── views/
│   │   └── auth/                  # Signup.vue, Login.vue
│   ├── router/
│   ├── stores/                    # Pinia: auth/session store
│   ├── lib/supabase.ts            # frontend Supabase client (publishable key only)
│   ├── App.vue
│   └── main.ts
├── tests/unit/
├── index.html
├── .env.example
├── package.json
├── tsconfig.json
├── vite.config.ts
└── .eslintrc.cjs
```

**Structure Decision**: Option 2 (web application: frontend + backend), using `api/` and
`web/` as the top-level names (per explicit user instruction) rather than the template's
generic `backend/`/`frontend/`. `web/` visually derives its design tokens (colors, spacing,
typography, gradient) from `mock/css/theme.css` and the role-selection layout patterns in
`mock/index.html`, per the mock-as-reference-point instruction. Supabase migrations live under
`api/` since the backend owns schema/RLS as the service-role-holding side; the frontend never
talks to Postgres directly, only through Supabase Auth + PostgREST with the publishable key
plus RLS.

## Complexity Tracking

*No constitution violations — table intentionally omitted.*
