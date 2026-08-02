# Phase 0 Research: Audience Listening

## 1. Room resolution and language switcher

- **Decision**: `GET /api/audience/room/:audienceLinkToken` resolves the room by token (service-
  role client, per plan.md's documented exception), then fetches every sibling
  `event_languages` row sharing the same `event_id` to populate the language switcher — each
  sibling's own `audience_link_token` is what the frontend links to when switching (spec.md's
  reconciliation of the mock's shared-link appearance vs. the actual per-room schema).
- **Rationale**: Keeps `audience_link_token` as the sole per-room identity (no schema change),
  while still delivering the mock's "pick your language for this event" UX.
- **Alternatives considered**: Adding a per-event audience link distinct from per-room links —
  rejected as a schema change with no clear owner for its own regenerate/expiry lifecycle,
  when the per-room model already covers everything except the convenience switcher.

## 2. Room state → graceful UI state mapping

- **Decision**: `event_languages.status` (already `inactive`/`live`/`paused` per
  `006-translator-broadcast`'s data-model.md) is returned directly by the room-resolution
  endpoint and drives the frontend's three states: `inactive` → "hasn't started yet",
  `live` → Play control, `paused` → "translator paused" (distinct message, FR-006's three-way
  distinction). Additionally, if the parent `events.status = 'ended'`, that takes precedence
  over room `status` and shows the "event has ended" message (FR-003).
- **Rationale**: Reuses the exact status value `006` already writes on Start/Pause/Resume/End —
  no new state machine, no polling a separate "is anyone broadcasting" signal.
- **Alternatives considered**: Deriving state from `broadcast_sessions` directly (checking for
  an open row) — rejected as redundant; `event_languages.status` is already the derived,
  up-to-date signal `006` maintains for exactly this purpose.

## 3. LiveKit subscription (read-only) for listeners

- **Decision**: The frontend connects to the same LiveKit room (`roomName = event_languages.id`,
  matching `006`) with a token minted server-side granting `roomJoin: true, canPublish: false,
  canSubscribe: true`. The listener auto-subscribes to the translator's published audio track
  and plays it through a standard HTML/Web Audio element via `livekit-client`.
- **Rationale**: Listeners never publish anything (Principle I — human-interpreted audio only,
  one direction); `canPublish: false` is the enforcement of that at the LiveKit grant level, not
  just a UI convention.
- **Alternatives considered**: A separate, simpler audio-relay service instead of LiveKit for
  listeners — rejected; constitution Principle VI names LiveKit as the one self-hosted media
  platform for this project, and subscribing listeners to the same room the translator
  publishes into is exactly what a single SFU room is for.

## 4. Listener identity persistence (per explicit user instruction)

- **Decision**: `web/src/lib/listenerIdentity.ts` reads a UUID from `localStorage` on load; if
  absent, generates one (`crypto.randomUUID()`) and persists it. This UUID becomes
  `audience-<uuid>` as the LiveKit participant identity on every connect. If `localStorage`
  throws (private-browsing restrictions, Edge Cases), the function falls back to an in-memory
  UUID for that page load only — the page still works, just without cross-refresh stability.
- **Rationale**: Directly implements FR-010/SC-003/SC-004 exactly as instructed — mirrors
  `006-translator-broadcast`'s stable-identity approach, adapted for a client-generated (not
  server-derived) identity since there's no login step to derive it from.
- **Alternatives considered**: A server-issued anonymous session cookie — rejected as
  unnecessary state/infrastructure for a value that only needs to be stable within one
  browser, which `localStorage` already provides with zero server involvement.

## 5. Listener-count sampling into `listener_snapshots`

- **Decision**: `006-translator-broadcast`'s existing `heartbeat()` (already called every 20s
  while a room is actively broadcasting, already computing a listener count via
  `RoomServiceClient.listParticipants`) is extended to also insert a `listener_snapshots` row
  (`event_language_id`, `listener_count`, `captured_at`) each time it runs. The audience-facing
  `GET /api/audience/room/:audienceLinkToken/listener-count` endpoint (polled by listener
  screens every ~15s for the on-screen count) independently queries `listParticipants` itself
  for a fresher, non-persisted read — it does not read from `listener_snapshots` (which is a
  historical sample store for dashboards, not the live-count source of truth).
- **Rationale**: Avoids a second scheduled/polling mechanism purely for persistence
  (constitution Principle VI) by piggybacking on infrastructure `006` already runs; keeps the
  audience-facing live count independently fresh (not bound to `006`'s 20s cadence, and not
  dependent on a broadcast session heartbeat having fired yet if a listener joins first).
- **Alternatives considered**: Having the audience module itself write `listener_snapshots` on
  every listener's count-poll — rejected: would create far more frequent, redundant snapshot
  rows than the dashboard use case (periodic sampling, not high-frequency logging) needs.

## 6. Distinguishing translator vs. audience participants in the count

- **Decision**: The listener count (both in `006`'s heartbeat and this feature's
  listener-count endpoint) counts only participants whose LiveKit identity starts with
  `audience-`, explicitly excluding the `translator-<eventId>-<languageCode>` identity.
- **Rationale**: `006`'s heartbeat previously approximated this as "participants minus 1"
  (assuming exactly one non-listener participant, the translator) — this feature's addition of
  many real audience participants makes an explicit identity-prefix check more precise than a
  minus-one approximation, and this plan updates `006`'s heartbeat to the same explicit check
  for consistency.
- **Alternatives considered**: Keeping the "minus 1" approximation — rejected now that a second
  identity scheme (`audience-<uuid>`) exists to check against explicitly; the prefix check is no
  more complex and is exact rather than assumed.
