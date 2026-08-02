# Phase 1 Data Model: Audience Listening

No schema changes — `event_languages`, `events`, and `listener_snapshots` already exist from
`002-platform-foundation-auth`'s migrations with every column this feature needs.

## Entities used

### `event_languages` (read via service-role, per plan.md's documented RLS exception)
- Read at room resolution: `audience_link_token` (resolved from the URL), `event_id`,
  `language_code`, `status`.
- Read for the language switcher: every sibling row sharing the same `event_id` (their
  `language_code` + `audience_link_token`, per research.md #1).

### `events` (read via service-role)
- Read at room resolution: `title`, `status` (to detect `ended`, taking precedence over room
  `status` per research.md #2).

### `listener_snapshots` (create — written by `006`'s heartbeat, not this module directly)
- One row per `006` heartbeat tick while a room is actively broadcasting:
  `event_language_id`, `listener_count`, `captured_at`. This feature's own endpoints never
  write to this table themselves (research.md #5).

## Validation rules

- Room resolution rejects (with a clear, distinct message per FR-003) when: the token doesn't
  match any room; or the parent event's `status = 'ended'`.
- The listener LiveKit token endpoint additionally reflects the room's current `status`
  (`inactive`/`live`/`paused`) in its response so the frontend can show the correct graceful
  state (research.md #2) — it does not refuse to mint a token for a `paused` room, since a
  listener may already be connected and waiting for Resume (FR-007).

## State transitions owned by this feature

None. This feature is read-only with respect to `events`/`event_languages`/broadcast state —
it only ever reads `status` (maintained exclusively by `006-translator-broadcast`) and
contributes to `listener_snapshots` indirectly via `006`'s heartbeat (research.md #5), never
via its own write path.
