# Implementation Plan: LiveKit Server Configuration Management

**Branch**: `011-livekit-config-management` | **Date**: 2026-08-02 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/011-livekit-config-management/spec.md`

## Summary

Move LiveKit server credentials out of `.env` and into a new `livekit_configs` table, managed
exclusively by Super Admin (add/edit/delete, set-default). Add an optional `livekit_config_id`
foreign key to both `organizations` and `events`. Every LiveKit-dependent action in
`006-translator-broadcast` and `007-audience-listening` resolves its server via a shared resolver:
event mapping → organization mapping → platform default. Extends `001-org-management` (new
Super Admin management surface + org mapping UI), `004-event-management` (event mapping),
`006-translator-broadcast`, and `007-audience-listening` — no new top-level module beyond the
Super Admin config-management surface itself, per spec.md's Assumptions.

## Technical Context

**Storage**: New table `livekit_configs` (`id`, `name`, `url`, `api_key`, `api_secret`,
`is_default`, timestamps), with a partial unique index enforcing exactly one `is_default = true`
row. New nullable `livekit_config_id` FK (`ON DELETE SET NULL`) on `organizations` and `events`.

**Constraints**: Resolution must be a same-request lookup (no caching layer — SC-002 requires
edits to take effect on the very next request). `translator.service.ts` and
`audience.service.ts` already operate via the service-role client (documented RLS exception), so
the resolver reads `livekit_configs` the same way — no new RLS bypass introduced beyond what
those two modules already have.

## Constitution Check

| Principle | Check | Status |
|---|---|---|
| IV. Multi-Tenant Isolation via Supabase RLS | `livekit_configs` is Super-Admin-only end to end: RLS restricts all access to `is_super_admin()`, and the management routes sit behind the existing `requireSuperAdmin` middleware — same pattern as every other Super Admin-only table. | PASS |
| VI. Lean Supabase-Native Stack | Storing credentials in Postgres instead of `.env` is exactly this principle's spirit (config lives in Supabase, not scattered infra files) — this feature is a *better* fit for VI than the `.env` approach it replaces. | PASS |

Secrets stored in plaintext (not encrypted at rest) is an explicit, informed trade-off from the
Super Admin (spec.md Assumptions) — flagged here for visibility, not a silent gap. Mitigated by
the table being reachable only through the Super-Admin trust boundary, identical to every other
sensitive table already in this posture (`admin_action_log`, `organizations.suspended_prior_status`).

## Project Structure

```text
api/supabase/migrations/0011_livekit_configs.sql   # NEW — table + RLS + FK columns (schema only,
                                                    #   no secret values committed to the migration)

api/src/lib/livekit/resolveConfig.ts   # NEW — resolveLiveKitConfig(eventId): event → org → default

api/src/modules/livekitConfigs/
├── livekitConfigs.service.ts      # NEW — list/create/update/remove/setDefault
├── livekitConfigs.controller.ts   # NEW
└── livekitConfigs.routes.ts       # NEW — mounted at /api/livekit-configs, requireSuperAdmin

api/src/modules/organizations/
├── organizations.service.ts     # MODIFIED — setLiveKitConfig() for an org, setEventLiveKitConfig()
│                                #   for one event; getById() exposes both current mappings
├── organizations.controller.ts  # MODIFIED
└── organizations.routes.ts      # MODIFIED — POST /:id/livekit-config,
                                  #   POST /:id/events/:eventId/livekit-config

api/src/modules/translator/translator.service.ts   # MODIFIED — every RoomServiceClient/AccessToken
                                                    #   construction now resolves config per event
                                                    #   instead of a module-level singleton from env

api/src/modules/audience/audience.service.ts   # MODIFIED — same resolution for mintListenerToken()
                                                #   and getListenerCount()

api/src/config/env.ts   # MODIFIED — LIVEKIT_* no longer required (superseded by the DB); kept
                         # optional only as the one-off seed source for the migration script

web/src/stores/livekitConfigs.ts                  # NEW
web/src/views/super-admin/LiveKitConfigs.vue       # NEW — list/add/edit/delete/set-default
web/src/views/super-admin/OrganizationDetail.vue   # MODIFIED — org-level config picker,
                                                    #   per-event config picker in the events table
web/src/layouts/navItems.ts                        # MODIFIED — new Super Admin nav entry
web/src/router/index.ts                            # MODIFIED — new route
```

## Complexity Tracking

*No constitution violations — table intentionally omitted.*
