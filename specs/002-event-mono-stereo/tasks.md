# Tasks: Per-Event Mono / Stereo Audio Configuration

- [X] T001 Audit existing `use_mono` / `useMono` schema (`supabase/migrations/007_event_use_mono.sql`), types (`lib/types/database.ts`), repository (`lib/db/repository.ts`), APIs, `lib/audio/AudioService.ts`, and UI
- [X] T002 Send both `use_mono` and `useMono` from `handleEditEvent` in `app/dashboard/page.tsx` for full parity with `handleCreateEvent`
- [X] T003 Verify Mono default (`use_mono: true` / `useMono: true`), Stereo `PATCH` toggle, and audience API propagation against running local server (`test_mono_stereo_audio.mjs` also updated for Spec 003 `translatorPassword`; full LiveKit token-minting check requires LiveKit env vars)
