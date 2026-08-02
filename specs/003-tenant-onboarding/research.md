# Phase 0 Research: Tenant Onboarding & Organization Settings

## 1. Read-only lockout derivation

- **Decision**: `read_only` is lazily persisted, not cron-updated. `tenant.service.ts` exports
  `ensureReadOnlyIfLapsed(org)`: if `org.status === 'trial' AND org.trial_ends_at < now()`, it
  writes `status = 'read_only'` on that row (idempotent — a no-op if already `read_only`) and
  returns the up-to-date status; otherwise it returns `org.status` unchanged. Every endpoint
  that reads or gates on an organization's status in this feature (dashboard load, settings
  load, the future M4 event-creation check) calls this first, so the persisted column is always
  brought current on first touch rather than only computed in memory.
- **Rationale**: `001-org-management`'s list/detail views read `organizations.status` directly
  as a stored column for their Trial/Read-only badges (see that feature's `data-model.md`). A
  purely in-memory derivation here would make `001`'s Super Admin views show a stale "Trial"
  badge for an org whose trial has actually lapsed, until something else writes the column.
  Lazily persisting on first touch keeps a single source of truth (the `status` column) correct
  for every consumer, while still avoiding a scheduled job (Principle VI) — SC-002's "within one
  normal page load/request" is satisfied because the very next request that touches the org
  (from either this feature or `001`'s own reads) performs the write.
- **Alternatives considered**: A Postgres `pg_cron` job flipping `status` at `trial_ends_at` —
  rejected as unnecessary scheduled infrastructure. A purely in-memory check never written back
  — rejected per the cross-feature inconsistency above.

## 2. Where the read-only gate physically lives for M4 (not yet built)

- **Decision**: `ensureReadOnlyIfLapsed()` lives in `api/src/modules/tenant/tenant.service.ts` and is
  exported for reuse, rather than duplicated inline wherever M4's future event-creation
  endpoint lands.
- **Rationale**: Constitution Principle III requires server-enforced limits; since M4 doesn't
  exist yet, this feature can't wire the check into an event-creation endpoint that isn't
  built, but it can make sure the check exists as a single reusable unit so M4 doesn't
  reinvent (or diverge from) the read-only definition.
- **Alternatives considered**: Deferring the helper entirely to M4 — rejected, since this
  feature's own FR-006 ("reject new-event-creation attempts... with a message") requires *some*
  server-side representation of the gate to exist and be testable now, even before M4 calls it.

## 3. Logo storage

- **Decision**: Supabase Storage, a single public-read bucket `organization-logos`, one object
  per organization keyed by `organizations.id`, with `organizations.logo_url` storing the
  public URL. Upload goes through the backend (not directly from the browser to Storage) so the
  Pro/Enterprise plan gate (FR-008) is enforced server-side, not just hidden in the UI.
- **Rationale**: Supabase Storage is a native primitive per constitution Principle VI. Backend
  scoping keeps the plan-gate check server-authoritative, consistent with Principle III's
  general posture even though logo access isn't itself a "plan limit" in the minutes/events
  sense — it's still a paid-tier gate that shouldn't be client-side-only.
- **Alternatives considered**: Direct browser-to-Storage upload with a signed URL — rejected for
  this feature since it would require duplicating the plan check into a Storage RLS policy
  rather than the simpler single-server-side-check path, for a low-volume, infrequent upload.

## 4. Organization settings fields

- **Decision**: Add `contact_email`, `contact_phone` (nullable), and `logo_url` (nullable) to
  `organizations`. `name` already exists from `002`.
- **Rationale**: Matches spec.md's Assumptions (single admin contact email + optional phone,
  no multi-contact address book) and `001-org-management`'s existing "admin contact email"
  display, which currently has no backing column — this feature adds it.
- **Alternatives considered**: A separate `organization_contacts` table — rejected as
  over-engineering for a single-contact assumption explicitly documented in spec.md.
