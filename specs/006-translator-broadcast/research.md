# Phase 0 Research: Translator Broadcast

## 1. Translator session token and DB access model

- **Decision**: On successful password (+ optional email) verification,
  `translator.service.ts` issues a `jsonwebtoken`-signed token (`TRANSLATOR_SESSION_SECRET`,
  HS256, ~12h expiry) whose payload is `{ roomId: event_languages.id }` only — no translator
  identity beyond that. Every subsequent route in this module requires this token (via
  `requireTranslatorSession` middleware) and uses it purely to scope a single
  `supabaseAdmin` (service-role) query to that one `roomId`. No request-scoped/RLS client is
  used anywhere in this module, since there is no `auth.uid()` for RLS to key off.
- **Rationale**: The constitution prohibits a Translator `users` row (Principle II), so there
  is no Supabase session to hand this caller — RLS has structurally nothing to authorize
  against. The plan.md Constitution Check treats this the same way the constitution treats
  Super Admin's cross-tenant path: an explicit, narrow, justified exception, not a blanket
  bypass — every query is hard-scoped to the one room in the verified token, never a broader
  organization- or platform-level query.
- **Alternatives considered**: A Supabase anonymous/service session per translator — rejected,
  adds complexity without changing the fundamental issue (still not `auth.uid()`-keyable to a
  specific room via RLS without inventing a `translator_id` claim system, which itself would be
  a de facto account). Passing the *link token* directly on every request instead of a signed
  session — rejected: would mean re-verifying the bcrypt password on every heartbeat call
  (expensive and unnecessary once already authenticated for the session).

## 2. LiveKit room/track model for Start/Pause/Resume/End

- **Decision**: LiveKit room name = `event_languages.id` (the room UUID already uniquely
  identifies this exactly). On Start, the backend mints a LiveKit access token
  (`livekit-server-sdk`'s `AccessToken`) granting `roomJoin: true, canPublish: true,
  canSubscribe: false` for that room, identity `translator-<eventId>-<languageCode>` (stable,
  human-readable identity per event/language pair, rather than the opaque room UUID — chosen so
  it reads clearly in the LiveKit dashboard/logs; the room name itself remains the room UUID).
  The frontend
  (`web/src/lib/livekit.ts`) connects with `livekit-client`, publishes a microphone audio
  track. **Pause** calls `track.mute()` (or `localParticipant.setMicrophoneEnabled(false)`) —
  the room connection stays open. **Resume** calls the unmute equivalent on the same
  connection — no reconnect. **End** calls `room.disconnect()` client-side and the backend
  finalizes `broadcast_sessions`.
- **Rationale**: `setMicrophoneEnabled(false)`/track mute is exactly LiveKit's supported
  "stop sending audio without leaving the room" primitive — directly satisfies constitution
  Principle V's requirement in the SDK's own terms, no custom signaling needed.
- **Alternatives considered**: Disconnecting and reconnecting on Pause/Resume — explicitly
  rejected, this is exactly the behavior Principle V calls out as a defect, not an
  implementation detail.

## 3. `paused_seconds`/`minutes_translated` computation

- **Decision**: Add `broadcast_sessions.paused_at timestamptz` (nullable). Pause sets
  `paused_at = now()`. Resume computes `paused_seconds += extract(epoch from (now() -
  paused_at))` and clears `paused_at`. End (or auto-stop) first applies the same "close out any
  open pause" logic if `paused_at` is still set (translator ended while paused), then computes
  `minutes_translated = (ended_at - started_at - paused_seconds) / 60`.
- **Rationale**: The existing schema only stores a running total (`paused_seconds`), not an
  in-progress pause's start — without `paused_at`, there'd be no way to know how much of the
  *current* pause to add on Resume. This is the minimal addition that makes the existing
  columns' intent (a running total) actually computable across multiple pause/resume cycles.
- **Alternatives considered**: Storing a full pause-interval history table — rejected as more
  than this feature needs; only the running total is ever read elsewhere (`usage_ledger`
  rollups), not individual pause intervals.

## 4. Heartbeat interval and cap enforcement

- **Decision**: The translator's broadcast page calls `POST /api/translator/heartbeat` every 20
  seconds while Start-ed (not while Paused — no cap-relevant time accrues during a pause). The
  handler recomputes the current session's elapsed active minutes so far
  (`now - started_at - paused_seconds`, converted to minutes) plus the organization's
  already-recorded `usage_ledger` sum for the current billing period; if that total meets or
  exceeds the plan's `minutesLimit`, the handler finalizes the session (same logic as End),
  writes `usage_ledger`, calls LiveKit's `RoomServiceClient.removeParticipant` to force-
  disconnect, and responds `{ autoStopped: true }` so the same request that would have been a
  no-op heartbeat is also how the client learns to show the notification and stop its own UI.
- **Rationale**: Matches `003-tenant-onboarding`'s established lazy-check pattern
  (`ensureReadOnlyIfLapsed()`) rather than introducing a scheduled job (Principle VI). 20
  seconds is short enough that SC-004's "bounded delay" is a small, predictable worst-case
  overage (at most ~20 seconds of over-cap broadcasting), while not spamming the backend.
- **Alternatives considered**: A server-side cron/scheduled sweep of all active sessions —
  rejected as new infrastructure for a check that a client already actively polling (for the
  listener count anyway) can piggyback for free.

## 5. Live listener count

- **Decision**: The same heartbeat response includes `listenerCount`, computed via
  `RoomServiceClient.listParticipants(roomId)` minus 1 (the translator's own participant) —
  never negative, floored at 0.
- **Rationale**: Reuses the heartbeat round-trip already required for cap enforcement (research
  #4) instead of a second polling loop; matches spec.md's Assumption that this is honest
  best-effort ahead of `M7` actually joining listeners to the room.
- **Alternatives considered**: LiveKit webhooks for participant join/leave — rejected as
  unneeded complexity (a second inbound endpoint, webhook signature verification) for a count
  that's already cheaply pollable at the existing heartbeat cadence.

## 6. `only_assigned_translator_can_broadcast` email check

- **Decision**: `POST /api/translator/login` accepts an optional `email` field. If the room's
  parent event has `only_assigned_translator_can_broadcast = true`, `email` is required and
  must case-insensitively match the `translators.email` joined via
  `translator_assignments.event_language_id`; if the toggle is false, `email` is ignored even
  if provided.
- **Rationale**: Implements FR-012/spec.md's Assumption directly — a lightweight identity
  check using data `005-link-provisioning` already collects, with no new account/session
  concept.
- **Alternatives considered**: Requiring the assigned translator's password specifically
  (distinct from a room-wide password) — rejected as a larger schema/UX change than the open
  decision calls for; the mock's translator login screen has no such per-person password field.
