# API Contract: Rooms (`api/src/modules/rooms`)

Base path: `/api/rooms`. All routes require `Authorization: Bearer <token>` AND
`role === 'tenant_admin'` (reuses `requireTenantAdmin`). Every route resolves its room's parent
event and verifies it belongs to the caller's own organization via RLS.

## GET /api/rooms/:eventId

Lists all rooms for the given event, including link values (unlike `004`'s
`GET /api/events/:id`, which intentionally omits them).

**Response `200`**:
```json
{
  "rooms": [
    {
      "id", "languageCode", "status",
      "translatorLink": "https://.../t/<translatorLinkToken>",
      "audienceLink": "https://.../l/<audienceLinkToken>",
      "translator": { "name", "email" } | null
    }
  ]
}
```
**Response `404`** if the event doesn't belong to the caller's org.

## POST /api/rooms/:roomId/regenerate-audience-link

**Response `200`**: `{ "room": { "id", "audienceLink" } }`

## POST /api/rooms/:roomId/reset-translator-password

**Response `200`**: `{ "room": { "id", "translatorLink" }, "translatorPassword": "<plaintext, shown once>" }`

## POST /api/rooms/:roomId/assign-translator

**Request**: `{ "name": "string, required", "email": "string, required, valid email" }`

**Response `200`**:
```json
{
  "room": { "id" },
  "translator": { "name", "email" },
  "invite": {
    "translatorLink": "...",
    "translatorPassword": "<plaintext, only present if freshly reset by this call>"
  }
}
```
`invite.translatorPassword` is omitted when the room already had a previously-revealed password
(this call does not silently rotate an existing, already-shared password — see research.md #4).

## Cross-cutting contract rules

- No route accepts an organization id — every room is resolved and authorized purely via its
  parent event's RLS-enforced organization membership (FR-008).
- `GET /:eventId` is the only route in this contract (or `004`'s events contract) that returns
  raw link values — `004`'s `GET /api/events/:id` deliberately does not, per that feature's own
  contract.
- Regenerate/reset responses never include the *old* token/password — only the new one.
