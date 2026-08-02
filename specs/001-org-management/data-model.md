# Phase 1 Data Model: Organization Management for Admin Role

No new tables — this feature reads/writes tables already created by
`002-platform-foundation-auth`'s migrations (`docs/DB-SCHEMA.md`). This document describes the
additional query/columns needed and the two small schema additions this feature requires.

## Schema additions (new migration in `api/supabase/migrations/`)

- `organizations.suspended_prior_status text` — nullable. Records the status
  (`active`/`trial`/`read_only`) an organization was in immediately before being suspended, so
  Reactivate (FR-005) can restore it exactly, per spec Acceptance Scenario 2. Set on suspend,
  cleared on reactivate.
- `subscriptions.change_source text not null default 'self_service' check (change_source in
  ('self_service', 'super_admin_manual'))` — distinguishes a Super Admin's manual plan change
  from a future self-service upgrade (FR-006/FR-007), per Key Entities' "Subscription" note.

## Entities used

### `organizations` (read + write)
- List view (FR-001): `id, name, plan, status, trial_ends_at`, joined with a rollup of
  `usage_ledger.minutes` for the current `billing_period` and a count of `events` with
  `status = 'live'` or `'upcoming'` for "active events vs. limit".
- Detail view (FR-003): same plus `subscriptions` (current row for renewal date + limits),
  `events` history (all rows for the org, ordered by `starts_at desc`), and a placeholder
  `support_ticket_count` (Assumption: sourced from an external system not built here — hardcoded
  to `0` with a `// TODO(M9 or support integration)` marker, not a fabricated backend feature).

### `subscriptions` (read + write)
- Change Plan (FR-006) inserts a new row with the new plan's limits and
  `change_source = 'super_admin_manual'`; does not mutate the prior row (history preserved per
  Key Entities: "billing-plan record (current and historical)").
- Plan limits per plan tier (`minutes_limit`, `event_limit`, `language_limit`) are a small
  static lookup table in `organizations.service.ts` (not a DB table) — Basic/Pro/Enterprise
  values aren't specified numerically in spec.md/docs, so this plan uses SPECIFICATION.md's
  existing plan definitions as the source of truth at implementation time.

### `events` (read only)
- Event history rows for the detail view; minutes consumed per event comes from summing
  `usage_ledger.minutes` grouped by `event_id`.

### `admin_action_log` (write only, from this feature's perspective)
- One row per mutating action: `actor_user_id` (the Super Admin's `auth.uid()`),
  `organization_id` (the acted-upon org), `action` (e.g. `"suspend"`, `"reactivate"`,
  `"plan_change:basic->pro"`, `"trial_extend:2026-08-05"`, `"impersonate_start"`,
  `"impersonate_end"`), `created_at`.

## State transitions owned by this feature

- **Suspend**: `organizations.status` → `suspended`; `suspended_prior_status` set to the
  current status; any open `broadcast_sessions` under the org get `ended_at = now()` (see
  research.md #4); rejected (no-op, reported clearly per Edge Cases) if already `suspended`.
- **Reactivate**: `organizations.status` ← `suspended_prior_status`; `suspended_prior_status`
  cleared; rejected (no-op) if not currently `suspended`.
- **Change Plan**: new `subscriptions` row inserted with `change_source = 'super_admin_manual'`;
  `organizations.plan` (denormalized field) updated to match. Per FR-014/Edge Cases, does NOT
  touch already-running events/sessions even if the new limit is lower.
- **Extend Trial**: `organizations.trial_ends_at` updated; if current status is `read_only`,
  status returns to `trial` (FR-009). Rejected for any status other than `trial`/`read_only`
  (FR-008).
- **Impersonate start/end**: no `organizations` row change — purely an `admin_action_log` entry
  plus frontend-side state (see research.md #1). Allowed even when the org is `suspended`
  (Edge Cases: impersonated view must still reflect the real Suspended state).
