# API Contract: Events (`api/src/modules/events`)

Base path: `/api/events`. All routes require `Authorization: Bearer <token>` AND
`role === 'tenant_admin'` (reuses `requireTenantAdmin` from `003-tenant-onboarding`). Every
route operates on the caller's own organization only.

## GET /api/events

Query params: `status` (optional, one of `upcoming|live|ended`).

**Response `200`**:
```json
{
  "events": [
    { "id", "title", "startsAt", "location", "status", "languageCount" }
  ]
}
```

## GET /api/events/:id

**Response `200`**:
```json
{
  "event": {
    "id", "title", "startsAt", "location", "status",
    "defaultSpeakerLanguage", "onlyAssignedTranslatorCanBroadcast",
    "languages": [{ "id", "languageCode", "status" }]
  }
}
```
**Response `404`** if the event doesn't belong to the caller's org (or doesn't exist).

## POST /api/events

**Request**:
```json
{
  "title": "string, required",
  "startsAt": "ISO datetime, required",
  "location": "string, optional",
  "defaultSpeakerLanguage": "string, required, from supported-languages allowlist",
  "targetLanguages": ["string, 1+ required, from supported-languages allowlist"],
  "onlyAssignedTranslatorCanBroadcast": "boolean, optional, default false"
}
```

**Responses**:
- `201 Created` — `{ "event": { "id", "title", "status": "upcoming", "languageCount" } }`
- `422 Unprocessable Entity` — validation failure (missing title, invalid language code, zero
  target languages).
- `403 Forbidden` — `{ "error": { "code": "PLAN_LIMIT_EXCEEDED", "message": "..." } }` when
  active-event or per-event-language limits would be exceeded (FR-002/FR-003).
- `403 Forbidden` — `{ "error": { "code": "ORG_READ_ONLY", "message": "..." } }` or
  `{ "error": { "code": "ORG_SUSPENDED", "message": "..." } }` when the organization is
  read-only/suspended (FR-010), using `003`'s `ensureReadOnlyIfLapsed()`-derived status.

## POST /api/events/:id/end

**Response `200`**: `{ "event": { "id", "status": "ended" } }`
**Response `200`** (no-op case) — `{ "event": { "id", "status": "ended" }, "noop": true }` when
already ended (FR-009) — same status code, `noop` flag distinguishes it for the frontend
without treating it as an error.

## Cross-cutting contract rules

- Every route resolves `organization_id` from the caller's own JWT-derived context — no route
  accepts an org id as input (FR-012).
- `POST /api/events` performs room creation for every target language atomically with the
  event row (data-model.md's transactional Create) — a partial failure must not leave an event
  with a room-count mismatch.
- This contract does not expose room link tokens/passwords in any response — those remain
  `M5`'s to reveal, per spec.md's Assumptions.
