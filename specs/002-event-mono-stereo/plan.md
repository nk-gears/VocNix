# Implementation Plan & Audit: Per-Event Mono / Stereo Audio Configuration

**Branch**: `002-event-mono-stereo` | **Date**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

## Existing Implementation Audit (Already Built)

All requirements are already implemented in the repository:
- **Migration**: `supabase/migrations/007_event_use_mono.sql` (`events.use_mono BOOLEAN NOT NULL DEFAULT true`)
- **Types**: `lib/types/database.ts` (`use_mono?: boolean`, `useMono?: boolean` on `Event` and `Organization`)
- **Repository**: `lib/db/repository.ts` (`createEvent`, `editEvent`, `getEvents`, `getEventById`, `getEventByPublicToken`)
- **Audio Engine**: `lib/audio/AudioService.ts` (`channelCount: 1` + `AudioPresets.speech` 24 kbps + `dtx: true` + `red: true` for Mono; `channelCount: 2` + `AudioPresets.musicStereo` for Stereo)
- **APIs**: `app/api/events/route.ts`, `app/api/events/[id]/route.ts`, `app/api/livekit/translator-token/route.ts`, `app/api/livekit/audience-token/route.ts`, `app/api/audience/event/[eventToken]/route.ts`
- **UI**: `app/dashboard/page.tsx` (Create & Edit modals + table badge), `app/translator/room/[token]/page.tsx` (badge), `app/listen/[eventToken]/page.tsx` (badge)
- **Docs & Tests**: `audio-channel.md`, `test_mono_stereo_audio.mjs`

## Remaining Polish

- Ensure `handleEditEvent` in `app/dashboard/page.tsx` sends both `use_mono` and `useMono` for parity with `handleCreateEvent`.
- Re-run `test_mono_stereo_audio.mjs` after implementing Spec 003 (translator password).
