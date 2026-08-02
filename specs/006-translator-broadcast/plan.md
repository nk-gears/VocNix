# Implementation Plan: Translator Broadcast

**Branch**: `006-translator-broadcast` | **Date**: 2026-08-01 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/006-translator-broadcast/spec.md`

## Summary

Build the translator's password-gated broadcast page: link+password entry (no platform
account) issuing a short-lived, room-scoped session token; Start/Pause/Resume/End wired to
LiveKit (self-hosted, credentials in `.env`) for real audio and to `broadcast_sessions` for
lifecycle bookkeeping; a periodic heartbeat that both drives the live listener count/timer
display and enforces the organization's monthly minute cap server-side, auto-stopping and
notifying when crossed. Ships as a new `api/src/modules/translator` backend module (with its
own non-Supabase auth middleware) and a new `web/src/views/translator/` route tree outside the
existing `AdminShell` layout (translators aren't Tenant/Super Admins).

## Technical Context

**Language/Version**: TypeScript 5.x, Node.js 20, Vue 3 (same as prior features)

**Primary Dependencies**: Express, `@supabase/supabase-js` (still needed for
`event_languages`/`broadcast_sessions`/`usage_ledger` reads/writes via the service-role admin
client, since translators have no Supabase session of their own — see research.md #1),
`bcryptjs` (existing), `jsonwebtoken` (new — signs/verifies the translator's own short-lived
session token), `livekit-server-sdk` (new — mints room-scoped access tokens, force-disconnects
on auto-stop), `livekit-client` (new, frontend — publishes/mutes the translator's mic track).

**Storage**: Supabase Postgres — reuses `event_languages`, `broadcast_sessions`,
`usage_ledger`, `organizations`. One schema addition: `broadcast_sessions.paused_at` (nullable
timestamp), needed to compute `paused_seconds` across a Pause→Resume cycle (data-model.md).

**Testing**: Vitest + Supertest (contract tests for `/api/translator/*` routes)

**Target Platform**: Same as prior features; the translator page targets mobile browsers too
(per the mock's `.phone`-styled layout), since translators may join from a phone.

**Project Type**: Web application, extending the existing `api/` + `web/` structure

**Performance Goals**: SC-001 (<30s from link to live audio); heartbeat interval bounds SC-004's
"short, bounded delay" for cap enforcement — plan.md fixes this at 20 seconds (research.md #4).

**Constraints**: Translators are explicitly not Supabase-authenticated (constitution Principle
II), so every route in this module must resolve authorization from the custom translator
session token, never from `req.user` (which is Supabase-JWT-derived and won't exist for these
requests). All `event_languages`/`broadcast_sessions`/`usage_ledger` access in this module goes
through the **service-role admin client**, not a request-scoped RLS client — this is the one
legitimate, narrowly-scoped exception to "always use RLS," because translators have no
Supabase-recognized identity for RLS to key off of. The service layer, not the database, is
therefore the tenant/room boundary for this module (see research.md #1's justification and
guardrails).

**Scale/Scope**: One active session per room at a time (FR-013); 4 user stories (entry auth,
start/pause/resume/end, timer/listener count/usage accrual, auto-stop).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|---|---|---|
| I. Human-Interpreted Audio Only | Streams the translator's own human-produced audio only; no ASR/MT/video introduced. | PASS |
| II. Link-Based Identity for Translators & Audience | Translators remain account-less: auth is link token + password (+ optional email match, FR-012) producing a short-lived, room-scoped session token — not a `users` row, not a Supabase session. Regenerating the audience link or resetting the translator password (`005`) immediately invalidates the old credential as already guaranteed by those features; this module doesn't weaken that. | PASS |
| III. Server-Enforced Plan Limits | Start is rejected server-side when already at cap (FR-010); an in-progress session is force-stopped server-side the moment the cap is crossed (FR-011), computed from `usage_ledger` + the live session's elapsed time, never client-reported. | PASS |
| IV. Multi-Tenant Isolation via Supabase RLS | **Documented exception, not a violation**: this module's DB access uses the service-role client because translators have no RLS-recognized identity (see Technical Context/Constraints and research.md #1). Every query is still explicitly scoped by the service layer to the one room the translator's session token names — never a broader query. This is the same category of "explicit, narrow, justified exception" the constitution anticipates for Super Admin access, applied here for the analogous reason (no `auth.uid()` to key RLS off of). | PASS (justified exception, documented) |
| V. Uninterrupted Pause/Resume | This is the feature that directly implements Principle V: Pause mutes the local audio track via the LiveKit client SDK without calling `disconnect()`; Resume unmutes on the same connection (research.md #2). | PASS |
| VI. Lean, Supabase-Native Stack | LiveKit is explicitly named in the constitution's own Technology Stack section — not a new addition, just this module's first actual use of it. `jsonwebtoken` is a minimal, standard, dependency-light library for the one non-Supabase-session token this architecture requires. | PASS |

No violations requiring Complexity Tracking justification beyond the documented RLS exception
above, which the constitution's own Principle IV text anticipates ("Super Admin access that
crosses tenant boundaries... MUST go through an explicit, auditable RLS policy/service-role
path" — this module is the Translator-equivalent case: a legitimate non-RLS-keyable actor,
handled via an explicit, narrowly-scoped service-role path rather than a blanket bypass).

## Project Structure

### Documentation (this feature)

```text
specs/006-translator-broadcast/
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
└── 0008_broadcast_sessions_paused_at.sql   # NEW

api/src/modules/translator/            # NEW
├── translator.routes.ts                # POST /login, GET /session, POST /livekit-token,
│                                        #   POST /start, /pause, /resume, /end, /heartbeat
├── translator.controller.ts
└── translator.service.ts               # session token issue/verify, LiveKit token minting,
                                        #   broadcast lifecycle, usage accrual, cap enforcement

api/src/middleware/
└── requireTranslatorSession.ts          # NEW — verifies the custom JWT, not Supabase's

api/src/lib/
└── planLimits.ts                        # NEW — extracts the Basic/Pro/Enterprise limits table
                                        #   duplicated across 001/004 (now a 3rd consumer;
                                        #   rule-of-three extraction, per 004's research.md note)

web/src/views/translator/              # NEW — outside AdminShell; translators aren't Tenant/Super Admin
├── TranslatorLogin.vue                  # link/password/email(if gated) entry
└── TranslatorBroadcast.vue              # Start/Pause/Resume/End, timer, listener count

web/src/lib/
└── livekit.ts                           # NEW — thin wrapper around livekit-client for
                                        #   connect/publish/mute/unmute/disconnect

web/src/router/index.ts                  # MODIFIED — add /t/:token route (translator login),
                                          #   public (no requiresAuth — this is not a Supabase session)
```

**Structure Decision**: A new backend module with its own auth middleware, since this is the
first feature whose caller is genuinely unauthenticated-by-Supabase. A new frontend route tree
outside `AdminShell` for the same reason — translators never see the Tenant/Super Admin
sidebar. `planLimits.ts` is extracted now because this module is the third consumer of the same
static table (`001-org-management`, `004-event-management`, and now this), crossing the
"rule of three" threshold both `004-event-management/research.md` and
`005-link-provisioning`'s duplication implicitly deferred.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|---------------------------------------|
| Service-role (non-RLS) DB access in `translator.service.ts` | Translators have no Supabase-recognized identity (no `auth.uid()`), so RLS — which is keyed entirely off `auth.uid()` via `current_org_id()`/`is_super_admin()` — has nothing to authorize against for this caller. | Issuing translators a real (if minimal) Supabase account so RLS could apply was rejected outright: it directly violates constitution Principle II, which explicitly prohibits modeling Translators as platform user accounts. The service-role path is therefore not a shortcut but the only constitutionally-compliant option, made safe by scoping every query to the single room named in the caller's verified session token. |
