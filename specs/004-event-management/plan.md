# Implementation Plan: Event Management

**Branch**: `004-event-management` | **Date**: 2026-07-30 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/004-event-management/spec.md`

## Summary

Build the Tenant Admin's event CRUD surface: create an event with target languages
(server-enforced against plan limits), view all events in one list, and end an event
(deactivating its rooms). Creating an event also creates its `event_languages` rooms with
securely-generated (but not yet user-facing) link tokens/password, satisfying the existing
schema's non-null constraints — full room-management UX (QR codes, regeneration, password
reset, translator invite) remains `M5`'s scope, per spec.md's Assumptions. Ships as a new
`api/src/modules/events` backend module and three Vue views under `web/src/views/tenant-admin/`.

## Technical Context

**Language/Version**: TypeScript 5.x, Node.js 20, Vue 3 (same as `001`/`002`/`003`)

**Primary Dependencies**: Express, `@supabase/supabase-js`, Vue Router, Pinia. `node:crypto`
(`randomBytes`) for link tokens; `bcryptjs` for the room's initial (not-yet-user-facing)
translator password hash — no new external service.

**Storage**: Supabase Postgres — reuses `events`, `event_languages` from `002`; no new tables
or columns needed (both already exist with the exact fields this feature writes).

**Testing**: Vitest + Supertest (contract tests for `/api/events/*` routes)

**Target Platform**: Same as `001`/`002`/`003`

**Project Type**: Web application, extending the existing `api/` + `web/` structure

**Performance Goals**: List/create/end should feel instant at MVP scale (SC-001: <2 min to
create an event; SC-003: <10s to locate any event) — no new performance target beyond typical
interactive dashboard latency.

**Constraints**: Plan-limit checks (active-event count, per-event language count) MUST be
server-side only (constitution Principle III), reusing the same Basic/Pro/Enterprise limits
lookup already established in `001-org-management` rather than a second source of truth. Event
creation/ending MUST be blocked for Suspended/Read-only organizations, reusing `003`'s
`ensureReadOnlyIfLapsed()` and status checks rather than re-deriving that condition.

**Scale/Scope**: Single-organization-scoped views; 4 user stories (create, list, end,
translator-restriction toggle).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|---|---|---|
| I. Human-Interpreted Audio Only | No audio/AI/video path touched — event metadata and room *records* only, no broadcast logic. | PASS |
| II. Link-Based Identity for Translators & Audience | Rooms' `translator_link_token`/`audience_link_token` are generated via `crypto.randomBytes`, encode no org/event identifiers, and `translator_password_hash` is a real bcrypt hash — satisfies the security shape of Principle II even though the reveal/reset UX is M5's. No Translator/Audience platform account is created (none needed). | PASS |
| III. Server-Enforced Plan Limits | Active-event and per-event-language limits are checked server-side in `events.service.ts` before any insert, using `001-org-management`'s existing plan-limits lookup. | PASS |
| IV. Multi-Tenant Isolation via Supabase RLS | All reads/writes go through a request-scoped Supabase client relying on `002`'s existing RLS (`organization_id = current_org_id()` on `events`; join-based policy on `event_languages`). No new bypass. | PASS |
| V. Uninterrupted Pause/Resume | Not applicable — no broadcast session logic in this feature. | N/A |
| VI. Lean, Supabase-Native Stack | No new infrastructure; `bcryptjs` is a small, already-common hashing library (no service dependency). | PASS |

No violations requiring Complexity Tracking justification.

## Project Structure

### Documentation (this feature)

```text
specs/004-event-management/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
└── tasks.md
```

### Source Code (repository root)

```text
api/src/modules/events/               # NEW
├── events.routes.ts                   # GET /, GET /:id, POST /, POST /:id/end
├── events.controller.ts
└── events.service.ts                  # includes room (event_languages) creation + plan-limit checks

web/src/
├── views/tenant-admin/
│   ├── Events.vue                     # NEW — list, filterable by status
│   ├── CreateEvent.vue                # NEW — title/date/location/languages/toggle form
│   └── EventDetail.vue                # NEW — detail + "End Event" action
├── stores/
│   └── events.ts                      # NEW — Pinia store wrapping /api/events/*
├── layouts/navItems.ts                # MODIFIED — add Events/Create Event to tenantAdminNavItems
└── router/index.ts                    # MODIFIED — add /events, /events/new, /events/:id routes
```

**Structure Decision**: Extends `api/`/`web/` as with prior features. Backend module mirrors
the shape of `organizations`/`tenant` modules. Frontend reuses `AdminShell.vue` with an
expanded Tenant Admin nav (Dashboard, Events, Settings) via `navItems.ts`.

## Complexity Tracking

*No constitution violations — table intentionally omitted.*
