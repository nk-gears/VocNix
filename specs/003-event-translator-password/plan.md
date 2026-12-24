# Implementation Plan: Event-Specific Default Translator Password

**Branch**: `003-event-translator-password` | **Date**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

## Technical Context

- **Migration**: `supabase/migrations/010_event_translator_password.sql` — adds `translator_password TEXT` column on `events` table
- **Types**: `lib/types/database.ts` — add `translator_password?: string` and `translatorPassword?: string` on `Event`
- **Repository (`lib/db/repository.ts`)**:
  - Add `generateEventTranslatorPassword()` (random `VNX-XXXXXX`) and `deriveDefaultEventTranslatorPassword(eventId)` (deterministic HMAC-SHA256 `VNX-XXXXXX` keyed by `SESSION_SECRET`) so every event — including legacy rows without the column populated — always resolves a non-empty event-specific password
  - Add `resolveEventTranslatorPassword(event)` helper used across `createEvent`, `editEvent`, `getEvents`, `getEventById`, `getEventByPublicToken`, and `getRoomBySecureToken`
  - Handle `isSchemaColumnError` cleanly on `createEvent` / `editEvent` so environments awaiting migration `010` do not crash
- **API Enforcement (`app/api/livekit/translator-token/route.ts`)**:
  - Check caller session (`getSessionFromRequest(req)`): if `super_admin`, or `admin` belonging to `event.organization_id`, bypass anonymous password requirement
  - Otherwise require `translatorPassword` (or `password`) matching `event.translator_password` via `crypto.timingSafeEqual`
  - Return `401` with `{ success: false, requiresPassword: true, invalidPassword, error, roomPreview }` on missing/invalid password (never return the password itself)
- **Event APIs (`app/api/events/route.ts`, `app/api/events/[id]/route.ts`)**:
  - Accept optional `translator_password` / `translatorPassword` on `POST` and `PATCH`
  - Preserve dual snake_case + camelCase in returned events
- **Translator UI (`app/translator/room/[token]/page.tsx`)**:
  - Handle `requiresPassword: true` with a branded Translator Access Gate form (event title, language, org logo, password input, show/hide toggle, error feedback)
  - Store verified password in `sessionStorage` keyed by room `token` for refresh convenience within the same tab
- **Dashboard UI (`app/dashboard/page.tsx`)**:
  - Create Event modal: optional Translator Password input (auto-generates default if blank)
  - Edit Event modal: view/edit Translator Password input (leaving blank preserves or regenerates default)
  - Event card: show copyable Translator Password badge with show/hide toggle
  - Translator Invite Email modal: show event's Translator Password beside the booth link
- **Security Guarantee**:
  - Never expose `translator_password` / `translatorPassword` in `app/api/audience/event/[eventToken]/route.ts`, `app/api/livekit/audience-token/route.ts`, or unauthenticated translator responses.

## Constitution Check

- **I. Audio-Only Human Translation**: Compliant.
- **II. Tenant & Room Isolation**: Compliant — strengthens translator booth protection against unauthorized anonymous publishing.
- **III. Bandwidth-First Real-Time Design**: Compliant.
- **IV. Dual Persistence & Graceful Fallback**: Compliant — migration `010_event_translator_password.sql` + schema-column retry + local store fallback.
- **V. Spec-First & Verified Delivery**: Compliant — will run `npx tsc --noEmit`, `test_translator_password.mjs`, `test_mono_stereo_audio.mjs`, `test_always_free_plan.mjs`, `test_announcements.mjs`.
- **VI. Zero Secrets & Minimal Scope**: Compliant.
