# Phase 0 Research: Organization Management for Admin Role

## 1. Impersonation mechanism

- **Decision**: No separate auth token/session is minted for impersonation. The Super Admin
  stays authenticated as themselves; the frontend sets an `impersonatingOrganizationId` in the
  Pinia store and sends it as an `X-Impersonate-Org-Id` header on subsequent requests. The
  backend's `requireSuperAdmin`-gated routes validate the header, scope reads/writes to that
  org (still via the existing `is_super_admin()` RLS branch — no new bypass), and write an
  `admin_action_log` row per FR-011. Ending impersonation just clears the header/store state.
- **Rationale**: Constitution Principle IV requires cross-tenant access to be "explicit,
  auditable" via the *existing* Super Admin path — minting a second, Tenant-Admin-shaped JWT
  would be a second, harder-to-audit access path and duplicate what `002`'s RLS already
  provides. This keeps a single source of truth for "who is really acting" (`auth.uid()` is
  always the Super Admin), matching FR-011's requirement that impersonated actions be
  attributable to the Super Admin, not indistinguishable from the real Tenant Admin.
- **Alternatives considered**: Supabase "sign in as user" (service-role-generated magic link)
  — rejected, because it would swap `auth.uid()` to the Tenant Admin's, making actions
  indistinguishable from that Tenant Admin's own (violates FR-011 directly).

## 2. Admin action logging strategy

- **Decision**: Each mutating route handler in `organizations.service.ts` writes its own
  `admin_action_log` row inside the same function, after a successful state change — not a
  generic middleware, since each action has a distinct `action` string and payload worth
  recording (e.g. `plan_changed: basic -> pro`).
- **Rationale**: `002`'s `adminActionLogger` middleware concept (from that module's tasks.md)
  was designed as a fallback/observability net; for this feature's specific, known mutation
  set, an explicit log call per action is clearer to audit and test than inferring "was this a
  cross-tenant write" generically.
- **Alternatives considered**: Postgres trigger on `organizations`/`subscriptions` UPDATE —
  rejected: triggers can't easily capture *which Super Admin* performed the action distinctly
  from `updated_by`-style columns without extra schema, and the spec wants the log to read
  clearly (FR-007's "distinguishable from self-service actions").

## 3. List endpoint shape (search/filter/pagination)

- **Decision**: `GET /api/organizations?search=&status=&plan=&limit=&offset=` — simple query
  params, default `limit=50`. Search matches `organizations.name` via `ilike`.
- **Rationale**: Matches FR-001/FR-002 exactly (name search, status/plan filter); `limit`/`offset`
  is the simplest thing that works at MVP scale (Principle VI — don't over-build for a scale
  the spec doesn't call out).
- **Alternatives considered**: Cursor-based pagination — rejected as premature for a
  solo-maintainer MVP with no stated scale requirement beyond "184 orgs" in the mock.

## 4. Suspend side effect on live broadcast sessions

- **Decision**: On suspend, the service updates any `broadcast_sessions` row with
  `event_language_id` under the org and `ended_at IS NULL` to set `ended_at = now()`. This is a
  DB-level "mark as ended" only — no LiveKit/WebRTC room teardown call is made, since that
  transport doesn't exist yet (M6 not built).
- **Rationale**: Directly implements the FR-004 requirement at the data layer without
  fabricating a dependency on M6's not-yet-built broadcast transport. Flagged explicitly in
  `plan.md`'s Constitution Check per the constitution's "must not silently assume scope" rule.
- **Alternatives considered**: Deferring the DB update entirely until M6 — rejected, since
  `usage_ledger`/reporting correctness (an org's minutes shouldn't keep accruing against a
  suspended org) benefits from `ended_at` being set now, independent of the transport-layer work.

## 5. Frontend chart library

- **Decision**: Chart.js, loaded via the existing `mock/js/app.js` pattern (`initLineChart`,
  `initDoughnut` helpers), ported into `web/src/lib/charts.ts` as thin Vue-friendly wrappers.
- **Rationale**: The mock's Super Admin dashboard already uses Chart.js for the revenue trend
  and plan-mix visuals (`mock/super-admin/dashboard.html`); reusing it keeps the built product
  visually identical to the agreed-upon mock without introducing a second charting library.
- **Alternatives considered**: A Vue-native chart wrapper library (`vue-chartjs`) — considered
  but skipped for MVP; a thin manual wrapper avoids an extra dependency for two chart instances
  (Principle VI).
