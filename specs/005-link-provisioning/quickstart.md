# Quickstart: Link & Room Provisioning

## Prerequisites

- `002`, `001`, `003`, `004` already set up and running.
- A Tenant Admin account with at least one event with rooms (created via `004`'s Create Event).

## Setup

```bash
cd api
npm install   # picks up no new backend deps beyond what 004 already added
npm run dev

cd ../web
npm install   # picks up the new `qrcode` dependency
npm run dev
```

Open an event's detail page as a Tenant Admin; each room now shows real links and a QR code.

## Validation scenarios

1. **View links + QR code (User Story 1, SC-001)**
   - Open an event with 2+ rooms; confirm each shows a distinct translator link, audience link,
     and a QR code rendering the audience link.
   - Confirm no organization/event name is visible in either link's text.

2. **Regenerate audience link (User Story 2, SC-002)**
   - Note a room's current audience link, regenerate it, and confirm the response returns a
     different token.
   - Confirm the room's translator link is unchanged, and confirm a second room's links are
     unaffected.

3. **Reset translator password (User Story 3, SC-003)**
   - Reset a room's translator password; confirm a plaintext password is returned once.
   - Confirm the room's translator link URL and audience link are both unchanged.

4. **Assign a translator (User Story 4, SC-005)**
   - Assign a translator (name + email) to a room; confirm the response includes an invite
     payload with the translator link and a password.
   - Assign the same translator (same email) to a second room; confirm no duplicate `translators`
     row is created (reused directory entry).
   - Re-assign a different translator to the first room; confirm the prior assignment is
     replaced, not duplicated.

5. **Tenant isolation (FR-008, SC-004)**
   - Attempt any of the above against another organization's event/room id; confirm `404`.

See `contracts/rooms-api.md` for exact request/response shapes and `data-model.md` for the
underlying state transitions.
