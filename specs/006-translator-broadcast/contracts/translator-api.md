# API Contract: Translator (`api/src/modules/translator`)

Base path: `/api/translator`. **This module does not use `requireAuth`/Supabase JWTs at all**
(no Translator platform account exists — constitution Principle II). `POST /login` is public;
every other route requires `Authorization: Bearer <translator session token>` issued by
`/login`, verified by `requireTranslatorSession` (a custom JWT, not Supabase's).

## POST /api/translator/login

**Request**:
```json
{ "translatorLinkToken": "string, required", "password": "string, required", "email": "string, optional" }
```
`email` is required only when the room's event has `onlyAssignedTranslatorCanBroadcast: true`.

**Responses**:
- `200 OK` — `{ "sessionToken": "...", "room": { "eventTitle", "languageCode" } }`
- `401 Unauthorized` — `{ "error": { "code": "INVALID_CREDENTIALS", "message": "..." } }`
  (wrong password, or wrong/missing email when gated — same generic message either way, per
  spec.md's password-entry pattern from `002`).
- `403 Forbidden` — `{ "error": { "code": "EVENT_ENDED" | "ORG_SUSPENDED" | "ORG_READ_ONLY", "message": "..." } }`

## GET /api/translator/session

**Response `200`**: `{ "room": { "eventTitle", "languageCode", "status" }, "activeSession": { "startedAt", "pausedAt" } | null }`

## POST /api/translator/livekit-token

**Response `200`**: `{ "token": "...", "url": "wss://..." , "roomName": "<event_language.id>" }`

## POST /api/translator/start

**Responses**:
- `200 OK` — `{ "session": { "startedAt" }, "livekit": { "token", "url", "roomName" } }`
- `409 Conflict` — `{ "error": { "code": "ALREADY_BROADCASTING", "message": "..." } }` (FR-013)
- `403 Forbidden` — `{ "error": { "code": "PLAN_LIMIT_REACHED", "message": "..." } }` (FR-010)

## POST /api/translator/pause

**Response `200`**: `{ "session": { "pausedAt" } }`
**Response `409`** if no active session.

## POST /api/translator/resume

**Response `200`**: `{ "session": { "pausedSeconds" } }`
**Response `409`** if no active or no *paused* session.

## POST /api/translator/end

**Response `200`**: `{ "session": { "minutesTranslated" } }`
**Response `409`** if no active session.

## POST /api/translator/heartbeat

Called every 20s while Start-ed (research.md #4). Not called while Paused.

**Response `200`**:
```json
{
  "listenerCount": 3,
  "elapsedActiveSeconds": 482,
  "autoStopped": false
}
```
When the org's cap is crossed during this call:
```json
{ "autoStopped": true, "reason": "PLAN_LIMIT_REACHED", "session": { "minutesTranslated": 118 } }
```

## Cross-cutting contract rules

- No route accepts an organization, event, or room id as a path/body parameter — every route
  after `/login` resolves the room exclusively from the verified session token (data-model.md's
  RLS-exception guardrail: hard-scoped to one room, never a broader query).
- Only `/login` and `/livekit-token`/`/start` responses ever include LiveKit credentials; other
  responses never leak the access token.
