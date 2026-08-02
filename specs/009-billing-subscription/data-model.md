# Phase 1 Data Model: Billing & Subscription

## Schema additions (new migration in `api/supabase/migrations/`)

- **`redeem_codes`** (new table): `id`, `code` (unique, not null), `plan` (`basic`/`pro`/
  `enterprise`), `duration_days` (integer), `amount` (numeric), `status` (`unused`/`redeemed`,
  default `unused`), `redeemed_by_organization_id` (nullable, FK → `organizations`),
  `redeemed_at` (nullable), `created_by` (FK → `users`, the issuing Super Admin), `created_at`.
- **`organizations.cancel_at_period_end`**: `boolean not null default false` — Story 3's
  "won't renew" marker.
- **`subscriptions.change_source`** check constraint widened: `'self_service'` |
  `'super_admin_manual'` | `'voucher_redemption'`.

## Entities used

### `redeem_codes` (create by Super Admin, claim by Tenant Admin)
- Created (FR-001): `plan`, `duration_days`, `amount`, `created_by`.
- Claimed (FR-002/FR-003, research.md #1): atomic conditional update sets `status='redeemed'`,
  `redeemed_by_organization_id`, `redeemed_at`.

### `organizations` (read + write)
- Redemption updates `plan` (denormalized field, matching `001-org-management`'s existing
  `changePlan` pattern) and, if currently `trial`/`read_only`, sets `status='active'` (FR-006).
- `cancel_at_period_end` toggled by Story 3's action; cleared automatically by any successful
  redemption (FR-009).

### `subscriptions` (create)
- Redemption inserts a new row: `plan`, limits from `limitsForPlan()` (the same shared source
  every other module reads, per `008-usage-tracking`'s audit), `current_period_start = now()`,
  `current_period_end = now() + duration_days`, `change_source = 'voucher_redemption'` — mirrors
  `001-org-management`'s `changePlan()` shape exactly, with a new `change_source` value.

### `invoices` (create)
- Redemption inserts one row: `organization_id`, `subscription_id` (the row just created),
  `amount` (from the code), `status = 'paid'`, `issued_at = now()`. No `pdf_url` (spec.md's
  Assumptions — no PDF generation).

## Validation rules

- Redemption rejects (FR-004) when: no `redeem_codes` row matches the code at all
  (`INVALID_CODE`); or a row matches but `status != 'unused'` (`ALREADY_REDEEMED`) — computed
  via a follow-up read only after the atomic claim attempt itself returns no row
  (research.md #1).
- Redemption rejects (FR-005) when the organization's current `status = 'suspended'`.
- Code generation (Super Admin) validates `plan` is one of the three known plans, `durationDays`
  is a positive integer, `amount` is non-negative.

## State transitions owned by this feature

- **Generate code**: no row → `redeem_codes` (`status='unused'`).
- **Redeem code**: `redeem_codes.status` → `'redeemed'` (atomic, research.md #1);
  `organizations.plan`/`status` updated; `organizations.cancel_at_period_end` cleared; new
  `subscriptions` row created; new `invoices` row created.
- **Mark won't-renew**: `organizations.cancel_at_period_end` → `true`. Cleared automatically by
  the next successful redemption, not by a separate explicit action.
- **Lapse to cancelled**: (owned by `003`'s extended `ensureReadOnlyIfLapsed()`, research.md #3)
  `organizations.status` → `'cancelled'` when `cancel_at_period_end = true` and the latest
  subscription's `current_period_end` has passed, checked lazily on next touch — not a scheduled
  job.
