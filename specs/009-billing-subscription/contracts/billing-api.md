# API Contract: Billing (`api/src/modules/billing`)

Base path: `/api/billing`. Tenant Admin routes require `role === 'tenant_admin'`
(`requireTenantAdmin`); Super Admin routes require `role === 'super_admin'`
(`requireSuperAdmin`) — applied per-route, not router-wide (plan.md, mirroring `rooms`'s style).

## GET /api/billing/me *(Tenant Admin)*

**Response `200`**:
```json
{
  "organization": {
    "plan", "status", "cancelAtPeriodEnd",
    "renewsAt": "ISO datetime | null"
  },
  "invoices": [
    { "id", "amount", "status", "issuedAt", "plan" }
  ]
}
```

## POST /api/billing/redeem *(Tenant Admin)*

**Request**: `{ "code": "string, required" }`

**Responses**:
- `200 OK` — `{ "organization": { "plan", "status", "renewsAt" }, "invoice": { "id", "amount", "issuedAt" } }`
- `404 Not Found` — `{ "error": { "code": "INVALID_CODE", "message": "..." } }`
- `409 Conflict` — `{ "error": { "code": "ALREADY_REDEEMED", "message": "..." } }`
- `403 Forbidden` — `{ "error": { "code": "ORG_SUSPENDED", "message": "..." } }`

## POST /api/billing/cancel-at-period-end *(Tenant Admin)*

**Request**: `{ "cancel": boolean }`

**Response `200`**: `{ "organization": { "cancelAtPeriodEnd": true } }`

## POST /api/billing/codes *(Super Admin)*

**Request**: `{ "plan": "basic"|"pro"|"enterprise", "durationDays": number, "amount": number }`

**Response `201`**: `{ "code": { "code": "ABC123XY", "plan", "durationDays", "amount", "status": "unused" } }`

## GET /api/billing/revenue-summary *(Super Admin)*

**Response `200`**:
```json
{
  "totalRevenue": 4270.00,
  "byPlan": [{ "plan", "revenue", "redemptionCount" }]
}
```

## Cross-cutting contract rules

- `POST /redeem`'s single-use guarantee (FR-011) is enforced by an atomic conditional update —
  no client-visible behavior difference under concurrency beyond exactly one caller receiving
  `200` and the other(s) receiving `409 ALREADY_REDEEMED`.
- Tenant Admin routes never accept an organization id — resolved from the caller's own context,
  same pattern as every other Tenant Admin-facing module.
