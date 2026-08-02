# Phase 1 Data Model: Platform Foundation & Auth

Source of truth for column-level detail is `docs/DB-SCHEMA.md`. This document adds the
RLS/auth-relevant detail this module is responsible for delivering: which tables exist, how
each is tenant-scoped, and what state transitions this module itself governs (signup/login),
as opposed to tables it merely provisions for later modules.

## Entities this module creates and directly governs

### `organizations`
- Created by: signup (User Story 1).
- Fields per `docs/DB-SCHEMA.md`: `id, name, slug, segment, plan, status, trial_ends_at,
  created_at, updated_at`.
- State this module sets at creation: `status = 'trial'`, `trial_ends_at = now() + 3 days`
  (per constitution/spec assumption), `plan = 'basic'` (default until M3/M9 billing exists).
- RLS: a Tenant Admin may `SELECT`/`UPDATE` only the row matching their own
  `organization_id`; Super Admin may `SELECT`/`UPDATE` all rows via the explicit
  `is_super_admin()` policy branch.

### `users`
- Created by: signup (Tenant Admin) or out-of-band provisioning (Super Admin — no
  self-service path per Edge Cases).
- Fields: `id, organization_id (nullable), role, name, email, password_hash, created_at`.
  Note: with Supabase Auth, `password_hash` is managed by Supabase's own `auth.users` table;
  this module's `public.users` row stores `role` and `organization_id` and is linked 1:1 to
  `auth.users.id`.
- Validation: `role IN ('super_admin', 'tenant_admin')` only (constitution Principle II) —
  enforced by a `CHECK` constraint, not just application code.
- Validation: `organization_id` required (`NOT NULL`) when `role = 'tenant_admin'`; must be
  `NULL` when `role = 'super_admin'` — enforced via a `CHECK` constraint referencing both
  columns.
- RLS: a user may always `SELECT` their own row; a Tenant Admin may `SELECT` other `users`
  rows only within their own `organization_id`; Super Admin bypasses via explicit policy.

## Entities this module provisions (schema + RLS only — behavior owned by later modules)

All remaining tables from `docs/DB-SCHEMA.md` are created in this module's migrations so
dependent modules (M2–M9) don't need schema changes to onboard (Success Criterion SC-004), but
their business logic (limits enforcement, broadcast state machine, link tokens) is explicitly
out of this module's scope:

| Table | Owning module | This module's responsibility |
|---|---|---|
| `subscriptions` | M9 (Billing) | Table + `organization_id` RLS only |
| `invoices` | M9 (Billing) | Table + `organization_id` RLS only |
| `events` | M4 (Event Management) | Table + `organization_id` RLS only |
| `event_languages` | M5 (Link & Room Provisioning) | Table + RLS scoped via `events.organization_id` join |
| `translators` | M5 | Table + `organization_id` RLS only |
| `translator_assignments` | M5 | Table + RLS scoped via `event_languages` → `events.organization_id` |
| `broadcast_sessions` | M6 (Translator Broadcast) | Table + RLS scoped via `event_languages` → `events.organization_id` |
| `listener_snapshots` | M7 (Audience Listening) | Table + RLS scoped via `event_languages` → `events.organization_id` |
| `usage_ledger` | M8 (Usage Tracking) | Table + `organization_id` RLS only |

For tables without a direct `organization_id` column (`event_languages`,
`translator_assignments`, `broadcast_sessions`, `listener_snapshots`), the RLS policy resolves
tenancy via a join back to `events.organization_id`, per constitution Principle IV ("every
tenant-scoped table... MUST have Supabase RLS policies that scope access to the caller's
`organization_id`" — join-based scoping still satisfies this since the effective boundary is
still `organization_id`).

## Access Policy Boundary (the module's core non-table deliverable)

Represented as two SQL helper functions used across all RLS policies, not a table:

- `current_org_id() RETURNS uuid` — `SECURITY DEFINER` function that looks up
  `public.users.organization_id` for `auth.uid()`.
- `is_super_admin() RETURNS boolean` — `SECURITY DEFINER` function that checks
  `public.users.role = 'super_admin'` for `auth.uid()`.

Every tenant-scoped table's policy is shaped as:

```sql
USING ( organization_id = current_org_id() OR is_super_admin() )
```

(or the join-based equivalent for tables without a direct `organization_id`). Super Admin
actions performed through this path must be logged distinguishably from Tenant Admin
self-service actions (FR-008) — recorded via an `admin_action_log` table (`id, actor_user_id,
organization_id, action, created_at`) written by the backend whenever a request is served
through the Super Admin policy branch. This table is new relative to `docs/DB-SCHEMA.md` and
must be added to that document in the same change (Development Workflow requirement).

## State transitions owned by this module

- Signup: no row → `organizations` (status=`trial`) + `users` (role=`tenant_admin`), atomic
  (single transaction / Postgres function) so a failure partway never leaves an orphaned user
  or organization.
- Login: credential check only; no state transition (Supabase Auth issues a JWT).

No other state transitions (suspend, plan change, broadcast start/stop, etc.) belong to this
module — see `specs/001-org-management` and the roadmap's M4/M6 for those.
