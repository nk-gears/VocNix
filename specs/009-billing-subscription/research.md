# Phase 0 Research: Billing & Subscription

## 1. Single-use redemption safety under concurrency

- **Decision**: Redemption is a single atomic conditional update executed through the
  request-scoped (RLS-governed) Supabase client:
  `UPDATE redeem_codes SET status='redeemed', redeemed_by_organization_id=:orgId,
  redeemed_at=now() WHERE code=:code AND status='unused' RETURNING *`. If it returns no row, a
  follow-up `SELECT` distinguishes "code doesn't exist" from "already redeemed" purely for the
  error message — the safety guarantee itself comes entirely from the `WHERE status='unused'`
  clause, which Postgres's row-level locking makes safe across concurrent requests/processes:
  only one concurrent UPDATE can ever match and claim a given row.
- **Rationale**: Directly satisfies FR-011/SC-002 without introducing application-level locking
  (which wouldn't be safe across multiple Node processes/server instances anyway). No custom
  Postgres function needed, unlike `004`'s `create_event_with_rooms` — that RPC existed to make
  a *multi-row* insert atomic; this is a single-row conditional update, which PostgREST/Postgres
  already makes atomic on its own.
- **Alternatives considered**: A Postgres advisory lock or a custom RPC wrapping the update in
  an explicit transaction — rejected as unnecessary; a single `UPDATE ... WHERE` statement is
  already one atomic operation with no room for a race between the check and the write.

## 2. RLS shape for `redeem_codes`

- **Decision**: Three separate policies rather than one blanket one:
  - INSERT: `WITH CHECK (is_super_admin())` — only Super Admin generates codes.
  - SELECT: `USING (status = 'unused' OR redeemed_by_organization_id = current_org_id() OR
    is_super_admin())` — any authenticated Tenant Admin can look up an unused code (needed to
    redeem one), but only sees their own organization's redeemed history otherwise.
  - UPDATE: `USING (status = 'unused' OR is_super_admin()) WITH CHECK
    (redeemed_by_organization_id = current_org_id() OR is_super_admin())` — any Tenant Admin can
    claim an unused row, but the `WITH CHECK` guarantees the row they end up writing is
    attributed to their own organization, never an arbitrary one supplied by a crafted request.
- **Rationale**: `redeem_codes` doesn't fit the project's usual "every tenant table has a
  literal `organization_id` column scoping it from creation" shape — a code has no
  organization until redeemed. Splitting the policy by operation is what correctly expresses
  "anyone can attempt to claim an unused code, but only the true caller's own org can end up
  owning the result," which a single combined policy can't express as precisely.
- **Alternatives considered**: Scoping `SELECT`/`UPDATE` of unused codes to Super Admin only,
  requiring a Super Admin-mediated redemption API instead — rejected: the whole point of this
  feature is a Tenant Admin self-serving a redemption directly, per spec.md's User Story 1.

## 3. Extending the read-only lockout to cover lapsed paid periods

- **Decision**: `003-tenant-onboarding`'s `ensureReadOnlyIfLapsed()` gains a second lapse
  condition: if `organizations.cancel_at_period_end = true` and the organization's latest
  `subscriptions.current_period_end` has passed, it sets `status = 'cancelled'` (an existing,
  previously-unused enum value in `docs/DB-SCHEMA.md`'s `organizations.status`), the same
  lazy-on-first-touch way the trial-lapse condition already works. The function is not renamed;
  its existing callers (`003`'s dashboard, `004`'s event creation, `006`'s broadcast start)
  automatically gain this second check with no call-site changes.
- **Rationale**: Reuses the exact lazy-check pattern already established rather than a second,
  parallel status-derivation function; keeps `organizations.status` as the single source of
  truth every other feature already reads directly, per that pattern's original design intent.
- **Alternatives considered**: A separate `ensureNotCancelled()` helper called independently —
  rejected: would require updating every existing caller to add a second call, whereas
  extending the existing function's body gets the same coverage for free.

## 4. Code format

- **Decision**: `crypto.randomBytes(6).toString('base64url').toUpperCase()` (roughly 8
  characters), formatted for human entry (e.g. manually typed from an email) rather than pasted
  as a long link token.
- **Rationale**: Unlike link tokens (`004`/`005`), which are only ever clicked, a voucher code
  is meant to be typed in by a Tenant Admin — shorter, uppercase, unambiguous characters reduce
  transcription errors, matching the mock's implied "enter a code" UX (distinct from the
  link-based flows elsewhere in the product).
- **Alternatives considered**: Reusing the same 32-character token format as translator/audience
  links — rejected as needlessly hard to type manually for a value a human enters by hand.

## 5. Revenue summary computation

- **Decision**: `GET /api/billing/revenue-summary` sums `amount` across all `redeem_codes` rows
  with `status = 'redeemed'`, grouped by `plan`, computed on read (no separate rollup table).
- **Rationale**: At this project's scale (solo/small-team MVP, constitution Principle VI), a
  direct aggregate query is simpler and sufficiently fast; a materialized rollup would be
  premature.
- **Alternatives considered**: A scheduled job pre-computing a revenue rollup table — rejected
  as unnecessary infrastructure for a query this cheap at current scale.
