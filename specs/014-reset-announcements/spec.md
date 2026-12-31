# Feature Specification: Reset Announcements (014)

**Status:** Implementing  
**Created:** 2026-12-31  
**Constitution Alignment:** Audio-only human translation, strict room/tenant isolation (audience remains strictly read-only), dual DataChannel + DB persistence sync.

## 1. Problem Statement
In the translator room (`/translator/room/[token]`), translators can broadcast text announcements to listeners, but there is currently no way to:
1. Quickly clear/reset the announcement compose box text before sending.
2. Reset/clear all previously broadcasted announcements for the room (for example, between sessions or after fixing a typo) so they disappear for both the translator and listening audience.

## 2. Requirements
1. **Composer Reset (`Clear`):**
   - Provide a **Clear** button in the announcement compose box whenever draft text is non-empty to immediately reset the textarea.
2. **Room Announcements Reset (`Reset Announcements`):**
   - Provide a **Reset Announcements** button in the Broadcasted Announcements header (enabled when `announcements.length > 0`) with a confirmation prompt.
   - **Backend (`DELETE /api/rooms/[roomId]/announcements`):**
     - Requires authorization for the specific room: authenticated `super_admin`, owning organization `admin`, OR matching `secureRoomToken` accompanied by a valid event unlock cookie (`vocnix_trn_evt_<eventId>`) or valid event translator password. Audience members and unrelated users receive HTTP `401`/`403`.
     - Deletes all announcements for `room_id` in Supabase `room_announcements` and removes them from the local `DataStore` fallback (`persistStoreToDisk`).
   - **Real-time (`AudioService.clearAnnouncements()`):**
     - Broadcasts `{ type: 'announcements_cleared', roomId }` over LiveKit WebRTC DataChannel (`reliable: true`, `topic: 'announcement'`) when connected (`live` or `paused`).
   - **Audience (`AudienceListenClient.tsx`):**
     - Handles `onAnnouncementsCleared` immediately by clearing `announcements` and dismissing any active announcement alert banner.
     - Polling fallback also clears when `GET /api/rooms/[roomId]/announcements` returns `[]`.
   - Audience remains strictly read-only (no reset/delete UI or permissions).

## 3. Acceptance Criteria
- Clicking **Clear** in the compose box empties draft text immediately without broadcasting.
- Clicking **Reset Announcements** and confirming removes all announcements from the database, clears the translator history list, and clears live audience screens immediately (and stays empty after refresh).
- Unauthenticated `DELETE /api/rooms/[roomId]/announcements` requests are rejected (`401`/`403`).
- `npx tsc --noEmit` and `npm run build` pass with zero errors.
