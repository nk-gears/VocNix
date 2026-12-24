# Tasks: Mobile Wake Lock & Background Audio Keep-Alive

- [X] T001 Create reusable `lib/audio/useWakeLock.ts` hook (Screen Wake Lock acquire/release/auto-reacquire on `visibilitychange` + safe Media Session metadata helper)
- [X] T002 Wire `useWakeLock` + Media Session metadata + visibility playback/heartbeat resume + **Screen Awake** indicator into `app/listen/[eventToken]/page.tsx`
- [X] T003 Wire `useWakeLock` + Media Session metadata + **Screen Awake** indicator into `app/translator/room/[token]/page.tsx`
- [X] T004 Verify with `npx tsc --noEmit`
