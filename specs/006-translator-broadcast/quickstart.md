# Quickstart: Translator Broadcast

## Prerequisites

- `002`, `004`, `005` already set up.
- Root `.env` includes `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and a generated
  `TRANSLATOR_SESSION_SECRET`.
- An event with at least one room whose translator link/password you have (from `005`'s
  `POST /api/rooms/:roomId/reset-translator-password` or `assign-translator`).

## Setup

```bash
cd api
npx supabase db push   # applies broadcast_sessions.paused_at
npm run dev

cd ../web
npm run dev
```

Open the room's translator link (`http://localhost:5173/t/<translatorLinkToken>`).

## Validation scenarios

1. **Link + password entry (User Story 1, SC-001)**
   - Enter the correct password; confirm you land on the broadcast screen within seconds.
   - Enter an incorrect password; confirm a generic rejection.
   - Attempt entry on an ended event or a suspended/read-only organization; confirm a clear
     status-specific rejection.

2. **Start/Pause/Resume/End (User Story 2, SC-002)**
   - Start; confirm audio begins publishing (check via a second browser tab/device joined to
     the same LiveKit room, or the LiveKit dashboard's participant list).
   - Pause; confirm the LiveKit connection stays connected (no reconnect in dev tools network
     tab) while audio stops.
   - Resume; confirm audio resumes without any reconnect.
   - End; confirm the LiveKit room shows the translator disconnected and
     `broadcast_sessions.ended_at` is set.

3. **Timer, listener count, usage accrual (User Story 3, SC-003)**
   - Broadcast for a known duration with a deliberate pause; end it; confirm
     `broadcast_sessions.minutes_translated` excludes the paused time.
   - Confirm a `usage_ledger` row appears for the current billing period, and that
     `003-tenant-onboarding`'s dashboard reflects the new usage.

4. **Auto-stop at monthly cap (User Story 4, SC-004)**
   - On a test organization near its plan's minute limit, broadcast until the heartbeat crosses
     the cap; confirm the session is force-stopped within one heartbeat interval (~20s) and the
     translator sees a clear notification.
   - Attempt to Start a new broadcast on an organization already at cap; confirm immediate
     rejection.

5. **Concurrency (FR-013, SC-005)**
   - Attempt Start from a second tab/session for the same room while one is already active;
     confirm `409 ALREADY_BROADCASTING`.

See `contracts/translator-api.md` for exact request/response shapes and `data-model.md` for the
session lifecycle and usage-accrual rules.
