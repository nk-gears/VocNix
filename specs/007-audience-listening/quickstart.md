# Quickstart: Audience Listening

## Prerequisites

- `002`, `004`, `005`, `006` already set up.
- An event with a room whose translator is (or can be) actively broadcasting (`006`).

## Setup

```bash
cd api
npm run dev   # no new migration for this feature

cd ../web
npm run dev
```

Open a room's audience link (`http://localhost:5173/l/<audienceLinkToken>`, from `005`'s
`GET /api/rooms/:eventId` response).

## Validation scenarios

1. **Entry + language switcher (User Story 1, SC-001)**
   - Open a valid audience link; confirm the event name, current language, and every sibling
     language for the event are shown.
   - Switch to a different language; confirm you land on that language's own audience link.
   - Open an invalid token, and a token for an ended event; confirm distinct clear messages.

2. **Play/Stop (User Story 2)**
   - With a translator actively broadcasting (`006`), tap Play; confirm audio is heard.
   - Tap Stop; confirm playback stops.

3. **Graceful states (User Story 3, SC-002)**
   - Open the link before the translator starts; confirm a "not started yet" message, no Play
     control.
   - Start the translator; confirm the state updates to allow Play.
   - Pause the translator while a listener is connected; confirm a distinct "paused" message and
     that the listener isn't disconnected.
   - Resume; confirm the connected listener hears audio again without pressing Play.

4. **Listener count + snapshots (User Story 4, SC-005)**
   - Connect 2+ listeners to the same room; confirm the displayed count reflects them.
   - Confirm `listener_snapshots` accumulates rows for that room while `006`'s heartbeat runs.

5. **Persistent identity (SC-003, SC-004)**
   - Connect as a listener, note the LiveKit participant identity (`audience-<uuid>`), refresh
     the page, reconnect; confirm the same identity is reused (check LiveKit's participant list
     doesn't show two entries for the same browser session).

See `contracts/audience-api.md` for exact request/response shapes and `data-model.md` for the
read-only state model this feature relies on.
