# Phase 0 Research: Link & Room Provisioning

## 1. Room-scoping authorization without a direct `organization_id` on `event_languages`

- **Decision**: `rooms.service.ts` always resolves a room through a join to its parent event
  (`event_languages` → `events`) using the request-scoped Supabase client, relying on `002`'s
  existing join-based RLS policy (`event_languages_isolation`) rather than re-checking
  organization membership in application code.
- **Rationale**: This is exactly the tenancy model `002`'s `data-model.md` designed for
  `event_languages` — a second, hand-rolled ownership check in this feature would duplicate
  (and risk diverging from) the RLS policy that's already the source of truth.
- **Alternatives considered**: Adding a denormalized `organization_id` to `event_languages` —
  rejected as an unnecessary schema change; the join-based policy already satisfies constitution
  Principle IV without it.

## 2. Audience link regeneration mechanics

- **Decision**: `POST /:roomId/regenerate-audience-link` generates a fresh
  `crypto.randomBytes(24).toString('base64url')` and `UPDATE`s `audience_link_token` in place —
  the old value is simply overwritten (not archived), so any code path resolving a room by
  audience token naturally stops finding it via the old value the instant the update commits.
- **Rationale**: Simplest mechanism that satisfies FR-003's "immediately invalidating" — no
  separate revocation list or expiry table needed, since the token *is* the lookup key.
- **Alternatives considered**: Keeping a history of past tokens for audit purposes — rejected as
  unrequested scope; `admin_action_log`-style auditing wasn't asked for in this feature's spec
  (that pattern is reserved for Super Admin actions per `001-org-management`).

## 3. Translator password reset mechanics

- **Decision**: `POST /:roomId/reset-translator-password` generates a fresh password (same
  `crypto.randomBytes(9).toString('base64url')` approach as `004`'s initial generation),
  bcrypt-hashes it, `UPDATE`s `translator_password_hash`, and returns the **plaintext** new
  password once in the response body (never persisted in plaintext) — the Tenant Admin's only
  chance to see/share it, mirroring how the `004`-created initial password was never
  recoverable until this reset exists.
- **Rationale**: Directly resolves `004`'s Assumption that rooms are "not practically usable by
  a translator until M5's password-reset flow generates and reveals a usable credential" — this
  is that flow. Returning it once (not storing/logging plaintext) matches standard credential-
  reset practice.
- **Alternatives considered**: Emailing the password directly to the translator — deferred per
  spec.md's Assumptions (no email provider yet); the Tenant Admin instead receives it to relay
  themselves via the "invite payload" (research.md #4).

## 4. Translator assignment + "invite" payload

- **Decision**: `POST /:roomId/assign-translator` accepts `{ name, email }`; it upserts a
  `translators` row (matched by `organization_id` + `email`), replaces any existing
  `translator_assignments` row for that `event_language_id` (delete-then-insert, since the
  column is unique per room), and — because a translator freshly assigned to a room has no
  password yet revealed (research.md #3) — the response includes the room's current translator
  link and either a freshly reset password (if none has ever been revealed) or a note that a
  password already exists and can be reset separately. The Tenant Admin copies this payload
  into whatever channel they choose (email client, chat, etc.) themselves.
- **Rationale**: Fulfills FR-007 without inventing an email-sending dependency, consistent with
  spec.md's Assumptions.
- **Alternatives considered**: Requiring a separate explicit "reset password" call before
  assignment is meaningful — rejected as extra friction; folding an automatic first-password
  reveal into assignment when one has never been shown keeps the "assign and immediately hand
  off" flow to one action, matching SC-005's <1 minute target.

## 5. QR code rendering

- **Decision**: `qrcode` (npm), used client-side only — `QRCode.toDataURL(audienceLink)`
  rendered into an `<img>`. No server-side generation, no stored image.
- **Rationale**: The audience link itself is the only input; rendering it as a QR code is a
  pure, stateless client-side transformation, so doing it in the browser avoids an unnecessary
  backend round-trip and avoids storing/serving a generated image asset.
- **Alternatives considered**: Server-side QR generation (returning a data URL or image from
  the API) — rejected as unneeded backend work for a value already available client-side once
  the audience link is fetched.
