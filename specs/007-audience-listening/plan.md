# Implementation Plan: Audience Listening

**Branch**: `007-audience-listening` | **Date**: 2026-07-31 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/007-audience-listening/spec.md`

## Summary

Build the anonymous, no-signup listener experience: resolve a room from its
`audience_link_token`, show the event/language and sibling-language switcher, gate Play behind
the room's live/paused/not-started state, and connect read-only to the same LiveKit room `006`
publishes into. Listener identity is a `localStorage`-held UUID reused as the LiveKit
participant identity across refreshes. Listener-count sampling into `listener_snapshots`
extends `006`'s existing translator heartbeat rather than adding a second polling loop. Ships
as a new `api/src/modules/audience` backend module (public, no auth at all — even lighter than
`006`'s custom-session model) and a new `web/src/views/audience/` route tree.

## Technical Context

**Language/Version**: TypeScript 5.x, Node.js 20, Vue 3 (same as prior features)

**Primary Dependencies**: Express, `@supabase/supabase-js` (service-role admin client — same
justified RLS exception as `006`, since anonymous audience members have no Supabase identity
either), `livekit-server-sdk` (already added in `006`), `livekit-client` (already added in
`006`, frontend).

**Storage**: Supabase Postgres — reuses `event_languages`, `events`, `listener_snapshots`; no
schema changes.

**Testing**: Vitest + Supertest (contract tests for `/api/audience/*` routes)

**Target Platform**: Same as prior features; audience page targets mobile browsers primarily
(per the mock's `.phone`-styled layout).

**Project Type**: Web application, extending the existing `api/` + `web/` structure

**Performance Goals**: SC-001 (<15s from link to audio, given an active broadcast).

**Constraints**: This module's routes are **entirely public** — no `requireAuth`, no
translator-style session token either, since audience members are fully anonymous (constitution
Principle II). Every route resolves its room purely from the `audienceLinkToken` in the URL/body
and is read-only with respect to broadcast state (never starts/stops/pauses a session — that
remains exclusively `006`'s). The one write this module performs is `listener_snapshots`
inserts, piggybacked onto `006`'s existing heartbeat (research.md), not a new write path
triggered by anonymous requests directly.

**Scale/Scope**: 4 user stories (entry/language switch, play/stop, graceful states, listener
count). No new tables.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|---|---|---|
| I. Human-Interpreted Audio Only | Subscribes to the translator's own human audio only; no ASR/MT/video. | PASS |
| II. Link-Based Identity for Translators & Audience | Audience members get no `users` row, no session token, no account — access is purely the `audience_link_token` in the URL, exactly as Principle II requires. The `localStorage` UUID (FR-010) is explicitly documented (spec.md Assumptions) as a client-side connection-stability convenience, never server-issued/verified as a credential. | PASS |
| III. Server-Enforced Plan Limits | Not applicable — this feature only subscribes to already-metered broadcasts; it writes no `usage_ledger` rows and enforces no limits itself (that remains `006`'s). | N/A |
| IV. Multi-Tenant Isolation via Supabase RLS | **Documented exception, same category as `006`**: anonymous audience requests use the service-role client because there is no `auth.uid()` to key RLS off of. Every query is hard-scoped to the one room named by the caller's `audienceLinkToken` — never a broader query, never another organization's data reachable through this path. | PASS (justified exception, documented) |
| V. Uninterrupted Pause/Resume | This feature is the audience-facing half of that guarantee: a connected listener's LiveKit subscription is never disconnected on translator Pause (only the translator's track is muted) — Resume requires no listener reconnect (FR-007). | PASS |
| VI. Lean, Supabase-Native Stack | No new dependencies beyond what `006` already introduced (`livekit-client`/`livekit-server-sdk`). Listener-count sampling reuses `006`'s heartbeat rather than new scheduled infrastructure. | PASS |

No violations requiring Complexity Tracking justification beyond the same documented RLS
exception category already accepted in `006-translator-broadcast`'s plan.md, applied here for
the analogous reason (anonymous audience members have no `auth.uid()` either).

## Project Structure

### Documentation (this feature)

```text
specs/007-audience-listening/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
└── tasks.md
```

### Source Code (repository root)

```text
api/src/modules/audience/              # NEW
├── audience.routes.ts                  # GET /room/:audienceLinkToken,
│                                       #   POST /room/:audienceLinkToken/token,
│                                       #   GET /room/:audienceLinkToken/listener-count
├── audience.controller.ts
└── audience.service.ts

api/src/modules/translator/
└── translator.service.ts               # MODIFIED — heartbeat() also writes a
                                        #   listener_snapshots row (research.md)

web/src/views/audience/                # NEW — public, no AdminShell, no translator session store
├── SelectLanguage.vue
└── Listen.vue

web/src/lib/
└── listenerIdentity.ts                  # NEW — localStorage-backed UUID (spec.md FR-010)

web/src/router/index.ts                  # MODIFIED — add /l/:token (select-language) and
                                          #   /audience/listen/:token (listen) routes, both public
```

**Structure Decision**: A new, entirely public backend module — even more permissive than
`006`'s (no session token at all, since there's no login step for audience members). Listener-
count sampling is added as a small extension to `006`'s existing heartbeat rather than a new
module, per research.md's piggyback decision. Frontend gets its own route tree, matching the
pattern already set by `006`'s translator views (outside `AdminShell`).

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|---------------------------------------|
| Service-role (non-RLS) DB access in `audience.service.ts` | Audience members have no Supabase-recognized identity at all (not even the custom session token `006`'s translators get) — RLS has nothing to authorize against. | Identical reasoning to `006-translator-broadcast`'s accepted exception, one step further removed (no session concept whatsoever, by design — constitution Principle II explicitly wants audience access to require nothing beyond the link). Every query remains hard-scoped to the one room named in the URL. |
