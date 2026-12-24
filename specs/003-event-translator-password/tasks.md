# Tasks: Event-Specific Default Translator Password

## Phase 1: Schema & Types

- [X] T001 Add sequential SQL migration in `supabase/migrations/010_event_translator_password.sql` adding `translator_password TEXT` to `events`
- [X] T002 [P] Add `translator_password?: string` and `translatorPassword?: string` to `Event` in `lib/types/database.ts`

## Phase 2: Repository & Helpers (US1)

- [X] T003 [US1] Add `generateEventTranslatorPassword()`, `deriveDefaultEventTranslatorPassword()`, and `resolveEventTranslatorPassword()` in `lib/db/repository.ts` and wire into `createEvent`, `editEvent`, `getEvents`, `getEventById`, `getEventByPublicToken`, and `getRoomBySecureToken`

## Phase 3: API Enforcement (US1 & US2)

- [X] T004 [US1] Accept and validate optional `translator_password` / `translatorPassword` in `app/api/events/route.ts` and `app/api/events/[id]/route.ts`
- [X] T005 [US2] Enforce constant-time event password verification for anonymous callers in `app/api/livekit/translator-token/route.ts` (allowing authenticated org-admin/super-admin bypass and returning `401` with `requiresPassword: true` + `roomPreview` otherwise)

## Phase 4: UI (US2 & US3)

- [X] T006 [P] [US2] Add branded Translator Access Password gate to `app/translator/room/[token]/page.tsx` when `requiresPassword: true`
- [X] T007 [P] [US3] Add Translator Password input (Create/Edit modals), show/hide + copy badge on event card, and display in Translator Invite Email modal in `app/dashboard/page.tsx`

## Phase 5: Verification

- [X] T008 Update `test_mono_stereo_audio.mjs` to pass `translatorPassword` to `/api/livekit/translator-token`
- [X] T009 Create `test_translator_password.mjs` covering auto-default generation, anonymous rejection (`401`), wrong password rejection, valid password access (`200`), custom password update, and zero audience leakage
