# Phase 1 Data Model: Link & Room Provisioning

No schema changes — `event_languages`, `translators`, and `translator_assignments` already
exist from `002-platform-foundation-auth`'s migrations with every column this feature needs.

## Entities used

### `event_languages` (read + write, via join-based RLS through `events`)
- Read (FR-001): `translator_link_token`, `audience_link_token`, `language_code`, `status` —
  surfaced per room on the event detail view.
- Written (FR-003): `audience_link_token` replaced on regenerate (research.md #2).
- Written (FR-005): `translator_password_hash` replaced on reset (research.md #3).

### `translators` (create + read, organization-scoped)
- Created/matched (FR-007): `organization_id`, `name`, `email` — upserted by `(organization_id,
  email)` so repeated assignment of the same person doesn't create duplicate directory entries
  (Edge Cases).

### `translator_assignments` (create + replace)
- Created (FR-007): `event_language_id` (unique — one active assignment per room),
  `translator_id`, `invited_at`. Assigning a new translator to an already-assigned room deletes
  the prior row and inserts a new one (Edge Cases: replace, not duplicate).

## Validation rules

- A room resolved for any action in this feature MUST belong to an event whose
  `organization_id` matches the caller's own (enforced by RLS join, not re-checked ad hoc —
  research.md #1).
- Translator `email` MUST be a syntactically valid email (basic format check); `name`
  non-empty.
- Regenerate/reset operate on exactly one room at a time, identified by `event_languages.id`
  (not by event id + language code) — the frontend already has the room id from the event
  detail response added by `004`.

## State transitions owned by this feature

- **Audience link regenerate**: `event_languages.audience_link_token` → new random value.
  No other column changes. Irreversible (old value is overwritten, not archived —
  research.md #2).
- **Translator password reset**: `event_languages.translator_password_hash` → new bcrypt hash
  of a freshly generated password, returned once in plaintext in the response only.
- **Translator assignment**: `translators` upsert (create if new email, else reuse) +
  `translator_assignments` delete-then-insert for the target room.

## Explicitly out of scope for this feature (data implications)

- No new column for audience link expiry (spec.md's Assumptions — deferred to whichever module
  serves the link, `M7`).
- No `admin_action_log`-style audit trail for these actions (research.md #2) — that pattern is
  reserved for Super Admin cross-tenant actions per `001-org-management`; a Tenant Admin acting
  on their own org's rooms isn't a cross-tenant action.
- No email-provider integration or outbox table — the "invite" is a same-request response
  payload only (spec.md's Assumptions).
