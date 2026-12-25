# Feature Specification: Translator 5-Minute Idle Timeout (010)

**Status:** Implementing  
**Created:** 2026-12-25  
**Constitution Alignment:** Authoritative usage billing, accurate live room status, no counting idle/abandoned broadcast time.

## 1. Problem Statement
If a translator starts broadcasting and closes the browser window abruptly (tab crash, battery death, lost connection) so `beforeunload`/`sendBeacon` never reaches the server, the `translator_sessions` row remains `'live'` and `translation_rooms.status` stays `'live'`. As a result, the platform keeps counting live broadcast minutes even though no audio is being streamed.

## 2. Requirements
1. **Heartbeat / Audio-Stream Liveness:**
   - Translator client sends heartbeat (`PATCH /api/sessions/[sessionId]` `{ action: 'resume' }`) every **15 seconds** while `broadcastState === 'live'` (and connected with an active audio stream).
   - Server updates `translator_sessions.last_heartbeat_at = now` (gracefully falling back to `translation_rooms.updated_at` if migration `012` has not yet been applied) and `translation_rooms.updated_at = now`.
2. **5-Minute Idle Auto-Stop (`TRANSLATOR_IDLE_TIMEOUT_MS = 5 * 60 * 1000`):**
   - If a `'live'` translator session has received no heartbeat/audio stream for **≥ 5 minutes**:
     - Transition `translator_sessions.status` → `'stopped'`.
     - Set `ended_at` to the **last active heartbeat timestamp** (`lastActiveAt`), **not** `now`.
     - Compute `duration_seconds` and `usage_records.minutes_used` using `lastActiveAt - started_at` so **zero idle minutes are counted**.
     - Transition `translation_rooms.status` → `'idle'` and reset `active_listener_count = 0`.
     - If no other rooms in the event remain `'live'`, revert `events.status` from `'live'` back to `'scheduled'`.
3. **Database & Offline Fallback:**
   - Migration `supabase/migrations/012_translator_idle_timeout.sql` adds nullable `last_heartbeat_at TIMESTAMPTZ` to `public.translator_sessions` and backfills existing rows.
   - Local JSON/memory fallback enforces the exact same 5-minute idle expiration and zero-idle-minute billing.
4. **Automatic Enforcement Points:**
   - Invoked inside `Repository.getOrganizationUsage()`, `Repository.getDashboardStats()` (via usage calculation), and `GET /api/rooms/[roomId]/stats`.

## 3. Acceptance Criteria
- Closing the translator browser without clicking Stop automatically marks the room `'idle'` and the session `'stopped'` once 5 minutes pass with no heartbeat.
- Recorded usage minutes stop at the last heartbeat timestamp (no idle minutes added).
- Works both before and after running migration `012_translator_idle_timeout.sql`.
- `npx tsc --noEmit` and `npm run build` pass with zero errors.
