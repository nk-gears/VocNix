# API Contract: Audience (`api/src/modules/audience`)

Base path: `/api/audience`. **Fully public — no auth of any kind** (not even `006`'s custom
session token). Every route resolves its room purely from the `audienceLinkToken` in the URL.

## GET /api/audience/room/:audienceLinkToken

**Response `200`**:
```json
{
  "event": { "title", "status" },
  "room": { "languageCode", "status" },
  "availableLanguages": [
    { "languageCode", "audienceLinkToken" }
  ]
}
```
`availableLanguages` includes every sibling room for the same event (research.md #1), including
the current one.

**Response `404`** — `{ "error": { "code": "INVALID_LINK", "message": "..." } }` when the token
doesn't match any room.
**Response `410`** — `{ "error": { "code": "EVENT_ENDED", "message": "..." } }` when the parent
event has ended (FR-003).

## POST /api/audience/room/:audienceLinkToken/token

**Request**: `{ "listenerId": "string, required" }` (the `localStorage`-held UUID, research.md #4)

**Response `200`**:
```json
{ "token": "...", "url": "wss://...", "roomName": "<event_language.id>", "roomStatus": "inactive" | "live" | "paused" }
```
A token is minted (`canPublish: false, canSubscribe: true`) regardless of `roomStatus` — a
listener may connect and wait through `inactive`/`paused` states for the translator to
start/resume (FR-007, data-model.md).

**Response `404`/`410`** — same as `GET /room/:audienceLinkToken`.

## GET /api/audience/room/:audienceLinkToken/listener-count

**Response `200`**: `{ "listenerCount": 3 }` — computed live via the real-time transport's
participant list, filtered to `audience-` identities (research.md #6); not read from
`listener_snapshots` (that table is a historical sample store, not this endpoint's source).

## Cross-cutting contract rules

- No route ever accepts an organization, event, or arbitrary room id — only the
  `audienceLinkToken` from the URL, matching the same "no path to another tenant's data"
  guarantee as every other feature's tenant isolation, applied here via link-scoping instead of
  RLS (plan.md's documented exception).
- No route in this module ever starts, stops, or pauses a broadcast — that remains exclusively
  `006-translator-broadcast`'s.
