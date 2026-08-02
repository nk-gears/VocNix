# API Contract: Organizations (`api/src/modules/organizations`)

Base path: `/api/organizations`. All routes require `Authorization: Bearer <token>` AND
`role === 'super_admin'` (enforced by `requireSuperAdmin` middleware, mounted after the
existing `requireAuth` from `002`). Non-Super-Admin callers get `403 FORBIDDEN` before any
route body runs (FR-013).

## GET /api/organizations

Query params: `search` (name substring, optional), `status` (optional, one of
`trial|active|read_only|suspended|cancelled`), `plan` (optional, one of
`basic|pro|enterprise`), `limit` (default 50), `offset` (default 0).

**Response `200`**:
```json
{
  "organizations": [
    {
      "id", "name", "plan", "status", "trialEndsAt",
      "minutesUsed", "minutesLimit",
      "activeEvents", "eventLimit"
    }
  ],
  "total": 184
}
```

## GET /api/organizations/:id

**Response `200`**:
```json
{
  "organization": {
    "id", "name", "plan", "status", "trialEndsAt",
    "subscription": { "renewsAt", "minutesLimit", "eventLimit", "languageLimit" },
    "usage": { "minutesUsed", "activeEvents" },
    "events": [{ "id", "title", "startsAt", "status", "languageCount", "minutesConsumed" }],
    "info": { "adminContactEmail", "signupDate", "segment", "billingStatus", "supportTicketCount" }
  }
}
```
**Response `404`** if no such organization.

## POST /api/organizations/:id/suspend

**Response `200`**: `{ "organization": { "id", "status": "suspended" } }`
**Response `409`** `{ "error": { "code": "ALREADY_SUSPENDED", "message": "..." } }` if already suspended (no-op, Edge Case).

## POST /api/organizations/:id/reactivate

**Response `200`**: `{ "organization": { "id", "status": "<restored status>" } }`
**Response `409`** `{ "error": { "code": "NOT_SUSPENDED", "message": "..." } }` if not currently suspended.

## POST /api/organizations/:id/change-plan

**Request**: `{ "plan": "basic" | "pro" | "enterprise" }`

**Response `200`**: `{ "organization": { "id", "plan" }, "subscription": { "minutesLimit", "eventLimit", "languageLimit" } }`

## POST /api/organizations/:id/extend-trial

**Request**: `{ "trialEndsAt": "2026-08-10T00:00:00Z" }`

**Response `200`**: `{ "organization": { "id", "status": "trial", "trialEndsAt" } }`
**Response `409`** `{ "error": { "code": "NOT_TRIAL_ELIGIBLE", "message": "..." } }` if org is not
currently `trial` or `read_only` (FR-008).

## POST /api/organizations/:id/impersonate

**Response `200`**: `{ "organizationId": "...", "startedAt": "..." }` — no session/token change;
records `admin_action_log` action `impersonate_start`. Frontend stores `organizationId` and
attaches `X-Impersonate-Org-Id` on subsequent requests until ended.

## POST /api/organizations/impersonate/end

**Response `200`**: `{ "ended": true }` — records `admin_action_log` action `impersonate_end`.

## Cross-cutting contract rules

- Every mutating route (`suspend`, `reactivate`, `change-plan`, `extend-trial`, `impersonate`,
  `impersonate/end`) MUST write exactly one `admin_action_log` row on success, in the same
  service function that performs the state change (FR-007, FR-011 — see `research.md` #2).
- Reads (`GET` routes) execute through a request-scoped Supabase client so the existing
  `is_super_admin()` RLS policy from `002` — not a new bypass — is what grants cross-org access.
