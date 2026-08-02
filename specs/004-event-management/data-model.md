# Phase 1 Data Model: Event Management

No schema changes — both `events` and `event_languages` already exist from
`002-platform-foundation-auth`'s migrations with every column this feature needs.

## Entities used

### `events` (create, read, update-status)
- Created (FR-001): `organization_id` (from caller's context), `created_by` (caller's user id),
  `title`, `starts_at`, `location` (nullable), `default_speaker_language`, `status` (defaults
  `'upcoming'`), `only_assigned_translator_can_broadcast` (FR-011).
- Read (FR-006/FR-007): list scoped to caller's org, optionally filtered by `status`.
- Updated (FR-008): `status` set to `'ended'` on End Event; no other column changes.

### `event_languages` (create, update-status)
- Created (FR-005): one row per selected target language, with `event_id`,
  `language_code`, `translator_link_token`, `translator_password_hash`, `audience_link_token`
  (all generated per `research.md` #1), `status` defaulting to `'inactive'`.
- Updated (FR-008): on End Event, every room under that event gets `status = 'inactive'`
  (rooms have no direct "ended" concept in the current schema — `inactive` is the existing
  default/rest state, and this feature does not introduce a new status value for it).

## Validation rules

- `title`: required, non-empty.
- `starts_at`: required, valid timestamp (Edge Cases: past dates are allowed).
- `default_speaker_language` and each target language code: must be in the supported-languages
  allowlist (`research.md` #4).
- At least one target language required (FR-004) — zero-language event creation rejected.
- Target-language count MUST NOT exceed the organization's plan `languageLimit` (FR-003).
- Active-event count (`status IN ('upcoming','live')`) MUST NOT exceed the organization's plan
  `eventLimit` before creating a new one (FR-002) — checked as "current active count + 1 <=
  limit" (Enterprise's `null` limit never blocks).

## State transitions owned by this feature

- **Create**: no row → `events` (`status='upcoming'`) + N `event_languages` rows, ideally in one
  transaction (a Postgres function, mirroring `002`'s `signup_organization` RPC pattern) so a
  partial failure never leaves an event with zero rooms or a room-count mismatch with what was
  requested.
- **End**: `events.status` → `'ended'` (from `'upcoming'` or `'live'`); all of that event's
  `event_languages.status` → `'inactive'`. Ending an already-`'ended'` event is a no-op
  (FR-009) — reported as a clear response, not an error.

## Explicitly out of scope for this feature (data implications)

- `translator_assignments` (assigning a specific translator to a room) — `M5`.
- Any write to `broadcast_sessions` or `listener_snapshots` — `M6`/`M7`.
- Deriving `events.status = 'live'` — requires an actual broadcasting room (`M6`); this
  feature never sets `'live'` itself.
