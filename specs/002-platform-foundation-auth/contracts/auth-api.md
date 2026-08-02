# API Contract: Auth (`api/src/modules/auth`)

Base path: `/api/auth`. All responses JSON. Errors use `{ "error": { "code": string, "message": string } }`.

## POST /api/auth/signup

Creates an organization + its first Tenant Admin account, atomically.

**Request body**:
```json
{
  "organizationName": "string, required, 1-200 chars",
  "email": "string, required, valid email",
  "password": "string, required, min 8 chars",
  "adminName": "string, required, 1-200 chars"
}
```

**Responses**:
- `201 Created` — `{ "user": { "id", "email", "role": "tenant_admin" }, "organization": { "id", "name", "status": "trial", "trialEndsAt" }, "session": { "accessToken", "refreshToken" } }`
- `409 Conflict` — `{ "error": { "code": "EMAIL_TAKEN", "message": "..." } }` when email already registered (FR-004). MUST NOT create a partial organization/user row.
- `422 Unprocessable Entity` — validation failure (missing organizationName, weak password, etc.)

## POST /api/auth/login

**Request body**:
```json
{ "email": "string, required", "password": "string, required" }
```

**Responses**:
- `200 OK` — `{ "user": { "id", "email", "role", "organizationId" }, "session": { "accessToken", "refreshToken" } }`
- `401 Unauthorized` — `{ "error": { "code": "INVALID_CREDENTIALS", "message": "Incorrect email or password." } }`. Generic message regardless of whether the email exists (Acceptance Scenario 3 — must not leak account existence).

## GET /api/auth/me

Requires `Authorization: Bearer <accessToken>`, verified against Supabase JWKS.

**Responses**:
- `200 OK` — `{ "user": { "id", "email", "role", "organizationId" } }`
- `401 Unauthorized` — missing/invalid/expired token.

## Cross-cutting contract rules

- Every route other than `/signup` and `/login` in the wider `api/` MUST require a valid
  Supabase JWT (enforced by shared auth middleware), and MUST resolve to a request-scoped
  Supabase client so Postgres RLS — not application code — is the tenant boundary for any
  subsequent data access (constitution Principle IV).
- Translator/Audience link-based auth (constitution Principle II) is explicitly NOT part of
  this contract — those roles never call `/api/auth/*`; they are addressed by M5-M7's own
  link-token endpoints.
- Super Admin's cross-tenant access path is not a separate REST route in this module; it is
  the same `/api/auth/login` + `GET /me` flow, with authorization differing only via the RLS
  policy branch keyed on `role = 'super_admin'` (see `data-model.md`).
