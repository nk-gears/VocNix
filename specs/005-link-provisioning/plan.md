# Implementation Plan: Link & Room Provisioning

**Branch**: `005-link-provisioning` | **Date**: 2026-07-31 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/005-link-provisioning/spec.md`

## Summary

Make `004-event-management`'s rooms actually usable: reveal each room's translator/audience
links with a client-rendered QR code, let the Tenant Admin regenerate a room's audience link or
reset its translator password independently, and let them assign a translator (reusing an
org-scoped directory) to a room — returning an invite payload instead of sending real email
(spec.md's Assumptions). Ships as a new `api/src/modules/rooms` backend module (kept distinct
from `events` since it operates on `event_languages`/`translators`/`translator_assignments`,
not `events` itself) and extends `EventDetail.vue` from `004` rather than adding new top-level
views.

## Technical Context

**Language/Version**: TypeScript 5.x, Node.js 20, Vue 3 (same as prior features)

**Primary Dependencies**: Express, `@supabase/supabase-js`, `bcryptjs` (already added in `004`
for password hashing), `qrcode` (new — lightweight client-side QR rendering, no service
dependency, satisfies constitution Principle VI).

**Storage**: Supabase Postgres — reuses `event_languages`, `translators`,
`translator_assignments` from `002`; no new tables/columns.

**Testing**: Vitest + Supertest (contract tests for `/api/rooms/*` routes)

**Target Platform**: Same as prior features

**Project Type**: Web application, extending the existing `api/` + `web/` structure

**Performance Goals**: Link retrieval/regeneration should feel instant (SC-001: <10s to find a
room's links) — no new performance target.

**Constraints**: Every room-scoped action MUST verify the room's parent event belongs to the
caller's own organization (RLS join-based policy from `002` already does this at the DB layer;
the service layer must not bypass it). Regenerate/reset MUST be genuinely irreversible for the
old token/password (no soft-invalidation that still half-works).

**Scale/Scope**: Room-level actions within a single event; 4 user stories (view links, regen
audience link, reset translator password, assign translator).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|---|---|---|
| I. Human-Interpreted Audio Only | No audio/AI/video path touched. | PASS |
| II. Link-Based Identity for Translators & Audience | Directly implements Principle II's requirements: regenerating immediately invalidates the previous token (FR-003), reset immediately invalidates the previous password (FR-005), and no org/event/room identifiers are encoded in any link (FR-009) — reuses `004`'s generation approach. | PASS |
| III. Server-Enforced Plan Limits | Not applicable — no new limit-bearing resource is created here (rooms already exist from `004`, which enforced the per-event language limit at creation). | N/A |
| IV. Multi-Tenant Isolation via Supabase RLS | All reads/writes go through a request-scoped Supabase client relying on `002`'s existing join-based RLS on `event_languages` (via `events.organization_id`) — no new bypass. | PASS |
| V. Uninterrupted Pause/Resume | Not applicable — no broadcast session logic in this feature. | N/A |
| VI. Lean, Supabase-Native Stack | `qrcode` is a small, dependency-free client-side rendering library, not a service; no transactional email provider is introduced (spec.md's Assumptions explicitly defer that rather than silently adding one). | PASS |

No violations requiring Complexity Tracking justification.

## Project Structure

### Documentation (this feature)

```text
specs/005-link-provisioning/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
└── tasks.md
```

### Source Code (repository root)

```text
api/src/modules/rooms/                # NEW
├── rooms.routes.ts                    # GET /:eventId, POST /:roomId/regenerate-audience-link,
│                                      #   POST /:roomId/reset-translator-password,
│                                      #   POST /:roomId/assign-translator
├── rooms.controller.ts
└── rooms.service.ts

web/src/
├── views/tenant-admin/EventDetail.vue # MODIFIED — replace the placeholder "Rooms" panel from
│                                      #   004 with real link/QR/regenerate/reset/assign UI
├── components/rooms/
│   ├── RoomCard.vue                   # NEW — per-room links, QR code, action buttons
│   └── AssignTranslatorDialog.vue     # NEW
├── stores/
│   └── rooms.ts                       # NEW — Pinia store wrapping /api/rooms/*
└── package.json                       # MODIFIED — add `qrcode` dependency
```

**Structure Decision**: A new `rooms` backend module (distinct from `events`) since it owns a
different resource shape (`event_languages`/`translators`/`translator_assignments`) with its
own authorization checks, even though it's always accessed in the context of a parent event.
Frontend extends `004`'s `EventDetail.vue` rather than introducing a new route, since rooms are
inherently sub-resources of an event, matching the mock's single-page `event-detail.html`
layout.

## Complexity Tracking

*No constitution violations — table intentionally omitted.*
