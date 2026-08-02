# API Contract: Tenant (`api/src/modules/tenant`)

Base path: `/api/tenant`. All routes require `Authorization: Bearer <token>` AND
`role === 'tenant_admin'` (enforced by `requireTenantAdmin`). Every route operates on the
caller's own organization only (resolved server-side from the JWT, never from a request param).

## GET /api/tenant/dashboard

**Response `200`**:
```json
{
  "organization": { "id", "name", "plan", "status" },
  "usage": {
    "minutesUsed", "minutesLimit", "warningAt90Percent": true,
    "activeEvents", "eventLimit"
  },
  "events": [{ "id", "title", "startsAt", "status", "minutesConsumed" }],
  "readOnly": { "isReadOnly": true, "reason": "trial_ended" | "suspended" | null }
}
```
`readOnly.reason` is `"trial_ended"` when read-only was derived from a lapsed trial,
`"suspended"` when the organization's status is `suspended` (a `001-org-management` Super Admin
action), and `null` when not read-only — this is what lets the frontend show a distinguishable
message per FR-010.

## GET /api/tenant/settings

**Response `200`**:
```json
{ "organization": { "id", "name", "contactEmail", "contactPhone", "logoUrl", "plan" } }
```

## PATCH /api/tenant/settings

**Request**: `{ "name"?: string, "contactEmail"?: string, "contactPhone"?: string }`

**Response `200`**: `{ "organization": { "id", "name", "contactEmail", "contactPhone" } }`

## POST /api/tenant/settings/logo

**Request**: `multipart/form-data` with a single `logo` file field (PNG/JPEG/SVG, capped size —
see `research.md`/`data-model.md`).

**Response `200`**: `{ "organization": { "id", "logoUrl" } }`
**Response `403`** `{ "error": { "code": "PLAN_UPGRADE_REQUIRED", "message": "..." } }` if the
organization's plan is not Pro/Enterprise (FR-008).
**Response `422`** `{ "error": { "code": "VALIDATION_ERROR", "message": "..." } }` for an
invalid file type or oversized file (Edge Cases).

## Cross-cutting contract rules

- Every route resolves `organization_id` from the caller's own JWT-derived context (via the
  same `current_org_id()` RLS mechanism as `002`) — no route accepts an org id as input, so
  there is no path by which a Tenant Admin could address another organization (FR-009).
- `GET /dashboard` and `GET /settings` both call `ensureReadOnlyIfLapsed()` (research.md #1)
  before reading `status`, so the response always reflects a freshly-reconciled status even if
  no other request has touched this organization since its trial lapsed.
