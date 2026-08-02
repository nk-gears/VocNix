# Phase 1 Data Model: Tenant Onboarding & Organization Settings

## Schema additions (new migration in `api/supabase/migrations/`)

- `organizations.contact_email text` — nullable initially (existing orgs from `002`/`001`
  won't have one set); shown/edited in Organization Settings (FR-007) and already referenced
  (unbacked) by `001-org-management`'s detail view.
- `organizations.contact_phone text` — nullable.
- `organizations.logo_url text` — nullable; public URL into the `organization-logos` Storage
  bucket. Preserved even if plan drops below Pro (FR-011) — no delete-on-downgrade logic.

No new tables. A new Supabase Storage bucket `organization-logos` (public read, backend-only
write via service role) is provisioned alongside this migration.

## Entities used

### `organizations` (read + write, own-org only via RLS)
- Dashboard (FR-001/FR-002): `plan`, `status`, `trial_ends_at` read to derive limits and
  read-only state; joined with `usage_ledger` rollup (current billing period) and `events`
  active count — same computation shape as `001-org-management`'s list endpoint, but scoped by
  RLS to the caller's own org rather than parameterized by an `:id` path.
- Settings (FR-007/FR-008): `name`, `contact_email`, `contact_phone`, `logo_url` read/write.

### `usage_ledger` (read only)
- Current-billing-period rollup for the 90%-warning check (FR-003) and minutes-used figure
  (FR-001) — reuses the same `billing_period` string format established in
  `001-org-management`'s service.

### `events` (read only)
- Active-events count (FR-002) and past-event history with per-event minutes (FR-004),
  computed the same way as `001-org-management`'s detail endpoint (sum of `usage_ledger.minutes`
  grouped by `event_id`).

## Derived / lazily-persisted state

- **Read-only status** (`ensureReadOnlyIfLapsed(org)`, per `research.md` #1): persists
  `status = 'read_only'` the first time a lapsed trial (`status === 'trial' AND
  trial_ends_at < now()`) is touched by any request in this feature, so `organizations.status`
  stays the single source of truth `001-org-management`'s views already read directly.
- **90%-warning flag**: `minutesUsed / minutesLimit >= 0.9` (Enterprise's `null` limit never
  triggers this, per plan definitions already established in `001-org-management`). Computed
  per request, not persisted — purely a display concern.
- **Logo-edit-locked flag**: `org.plan !== 'pro' && org.plan !== 'enterprise'` — used by the
  frontend to show an upgrade prompt instead of an active upload control (FR-008), and enforced
  again server-side on the upload endpoint (never trust the client-side flag alone).

## State transitions owned by this feature

- **Settings update**: `organizations.name`/`contact_email`/`contact_phone` updated directly;
  no status transition.
- **Logo upload**: `organizations.logo_url` updated after a successful Storage write, gated by
  the plan check server-side; rejected with a clear error (not a silent no-op) if the caller's
  plan doesn't qualify or the file fails validation (Edge Cases).
- **Read-only entry**: written by `ensureReadOnlyIfLapsed()` (see `research.md` #1) the first
  time any request in this feature touches a lapsed-trial organization. Any future module (M4)
  that also needs this check MUST call the same shared helper rather than reimplementing the
  lapse condition, so `organizations.status` never diverges from a second definition of "lapsed".
