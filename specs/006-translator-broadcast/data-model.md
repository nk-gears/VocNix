# Phase 1 Data Model: Translator Broadcast

## Schema addition (new migration in `api/supabase/migrations/`)

- `broadcast_sessions.paused_at timestamptz` — nullable. Set when a Pause begins, cleared on
  Resume; see research.md #3 for why the existing `paused_seconds` running-total column alone
  is insufficient across multiple pause/resume cycles.

## Entities used

### `event_languages` (read via service-role, per plan.md's documented RLS exception)
- Read at login: `translator_link_token` (resolved from the URL), `translator_password_hash`,
  `event_id`, `language_code`, `status`.
- Updated: `status` transitions among `inactive` → `live` (Start) → `paused` (Pause) → `live`
  (Resume) → `inactive` (End/auto-stop). These are the same three values the mock's UI badges
  already imply (Broadcasting/Paused/ended-state), formalized here as the actual column values.

### `events` (read via service-role)
- Read at login: `status` (reject if `ended`), `only_assigned_translator_can_broadcast`.
- Read via join: `organization_id` (needed to check the org's status/plan/usage).

### `organizations` (read via service-role)
- Read at login and on Start/heartbeat: `status` (reject if `suspended`/`read_only`), `plan`
  (for the minute-limit lookup).

### `translator_assignments` + `translators` (read via service-role)
- Read only when `only_assigned_translator_can_broadcast` is true, to resolve the assigned
  translator's `email` for the login check (research.md #6).

### `broadcast_sessions` (create + update)
- Created on Start: `event_language_id`, `started_at = now()`, `ended_at = null`,
  `paused_seconds = 0`.
- Updated on Pause: `paused_at = now()`.
- Updated on Resume: `paused_seconds += (now - paused_at)`, `paused_at = null`.
- Finalized on End/auto-stop: if `paused_at` is still set, apply the same close-out math first;
  then `ended_at = now()`, `minutes_translated = (ended_at - started_at - paused_seconds) / 60`.

### `usage_ledger` (create)
- One row written when a session finalizes (End or auto-stop): `organization_id`, `event_id`,
  `event_language_id`, `minutes = minutes_translated`, `billing_period` (current
  `YYYY-MM`, matching the format already used by `001`/`003`/`004`), `recorded_at = now()`.

## Validation rules

- Login rejects if: password doesn't match `translator_password_hash`; event `status =
  'ended'`; organization `status IN ('suspended', 'read_only')`; or (when gated)
  the provided email doesn't match the room's assigned translator.
- Start rejects if: a `broadcast_sessions` row for this room already has `ended_at IS NULL`
  (FR-013 — no concurrent sessions); or the organization's current usage already meets/exceeds
  its plan's minute limit (FR-010).
- Pause/Resume/End/heartbeat all require an existing open (`ended_at IS NULL`)
  `broadcast_sessions` row for the room named in the caller's session token; absence is a 409,
  not a 404 (the room exists, there's just no active session to act on).

## State transitions owned by this feature

- **Login → session token**: no DB write; purely issues the short-lived JWT (research.md #1).
- **Start**: creates the `broadcast_sessions` row; `event_languages.status → 'live'`; mints and
  returns a LiveKit access token.
- **Pause**: `broadcast_sessions.paused_at` set; `event_languages.status → 'paused'`.
- **Resume**: `broadcast_sessions.paused_at` cleared, `paused_seconds` incremented;
  `event_languages.status → 'live'`.
- **End** (translator-initiated) / **auto-stop** (cap-triggered, server-initiated): finalizes
  `broadcast_sessions`, writes `usage_ledger`, `event_languages.status → 'inactive'`; auto-stop
  additionally force-disconnects the LiveKit participant (research.md #4).
