# Implementation Plan: Super Admin Event Moderation (Pause)

**Branch**: `010-admin-event-moderation` | **Date**: 2026-08-01 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/010-admin-event-moderation/spec.md`

## Summary

Add a Super Admin-only, per-event `admin_paused` flag: pausing an event force-finalizes any
active broadcast session on its rooms (reusing `006-translator-broadcast`'s existing
`finalizeSession`/LiveKit-disconnect logic) and blocks all translator/audience access to that
event's rooms with a distinct message, until un-paused. Extends `001-org-management`
(new nested routes + org detail UI), `004-event-management` (Tenant Admin's own views reflect
the flag), `006-translator-broadcast`, and `007-audience-listening` (both check the flag before
granting access) — no new top-level module, per spec.md's Assumptions.

## Technical Context

**Storage**: One column addition — `events.admin_paused boolean not null default false`.

**Constraints**: The pause/unpause action and the force-disconnect it triggers MUST complete
within the same request (SC-002 — "within one request", not a heartbeat/poll cycle). Reuses
`006`'s already-service-role-scoped `finalizeSession()` directly (no access-token threading
needed, since that module already operates via the service-role client for the documented
Translator-identity RLS exception).

## Constitution Check

| Principle | Check | Status |
|---|---|---|
| III. Server-Enforced Plan Limits | Not applicable — this is an abuse-moderation control, not a plan limit. | N/A |
| IV. Multi-Tenant Isolation via Supabase RLS | Pause/unpause is a Super Admin action reached only via `requireSuperAdmin`, resolved via the existing `is_super_admin()` RLS branch — no new bypass. Every pause/unpause is written to `admin_action_log`, matching `001`'s existing auditability requirement. | PASS |
| V. Uninterrupted Pause/Resume | This feature's "pause" is a different concept from Principle V's translator Pause (mute-without-disconnect) — an admin pause is a hard stop (FR-003: finalize + disconnect), not a mute. No conflict, but flagged here to avoid confusing the two "pause" concepts in code/naming (service functions use `adminPause`/`forceEndBroadcastIfActive`, not `pause`, to keep this distinction clear). | PASS |

## Project Structure

```text
api/supabase/migrations/0010_events_admin_paused.sql   # NEW

api/src/modules/organizations/
├── organizations.service.ts     # MODIFIED — getById() includes adminPaused per event;
│                                #   new pauseEvent()/unpauseEvent()
├── organizations.controller.ts  # MODIFIED
└── organizations.routes.ts      # MODIFIED — POST /:id/events/:eventId/pause, /unpause

api/src/modules/translator/translator.service.ts   # MODIFIED — login()/start() check
                                                    #   event.admin_paused; new exported
                                                    #   forceEndBroadcastIfActive()

api/src/modules/events/events.service.ts   # MODIFIED — list()/getById() expose adminPaused
                                            #   so the Tenant Admin's own view reflects it (FR-009)

api/src/modules/audience/audience.service.ts   # MODIFIED — resolveRoom() checks
                                                #   event.admin_paused before all three
                                                #   audience endpoints

web/src/views/super-admin/OrganizationDetail.vue   # MODIFIED — events list + Pause/Resume button
web/src/views/tenant-admin/EventDetail.vue          # MODIFIED — "Paused by Administrator" banner
```

## Complexity Tracking

*No constitution violations — table intentionally omitted.*
