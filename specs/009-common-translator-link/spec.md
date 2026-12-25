# Feature Specification: Common Event Translator Landing Page (009)

**Status:** Implementing  
**Created:** 2026-12-25  
**Constitution Alignment:** Event-specific translator password enforced server-side, strict tenant isolation, audio-only human translation, no unauthenticated token or password leaks.

## 1. Problem Statement
For multilingual events, organizers currently have to copy and share a separate `/translator/room/<secureToken>` URL for every single language channel. Organizers want a single shareable translator landing page per event where translators unlock once using the event's existing translator password, choose their language, and immediately enter their broadcast room.

## 2. Requirements
1. **Single Shareable URL per Event:**
   - Route: `/<event-name>-<eventId>/translate` (helper `buildCommonTranslatorPath(event)` in `lib/utils/event-links.ts`).
2. **Password Protection (Same Event Password):**
   - Uses the exact same event password managed in Event Management (`resolveEventTranslatorPassword(event)` / `verifyEventTranslatorPassword`).
   - Authenticated `super_admin` or the event's owning organization `admin` bypasses the password prompt automatically.
   - Unauthenticated HTML / SSR payload **must never** contain `secure_room_token` or `translator_password`.
3. **Single Unlock Flow (No Double Password Entry):**
   - Unlocking sets a signed HMAC-SHA256 `HttpOnly` cookie (`vocnix_trn_evt_<eventId>`) containing a short SHA-256 fingerprint of the event's current translator password (12h TTL).
   - Changing the event's translator password automatically invalidates all previously issued unlock cookies.
   - `POST /api/livekit/translator-token` accepts a valid unlock cookie for that event so clicking a language card opens `/translator/room/<token>` directly into the broadcast booth without asking for the password again.
   - Direct anonymous visits to `/translator/room/<token>` remain password-protected as before.
4. **Dashboard & Super Admin Integration:**
   - Event cards **and** the Edit Event modal in `app/dashboard/page.tsx` provide **Translator Portal Link** (copy), **QR**, and **Open** buttons alongside the Common Audience Link controls.
   - Super Admin `/admin` (`components/admin/LiveKitConfigsPanel.tsx` events table) also provides **Copy Audience Link** and **Copy Translator Portal Link** (+ Open) buttons for every event across all organizations.

## 3. Acceptance Criteria
- Visiting `/<event-name>-<eventId>/translate` unauthenticated shows the password gate and leaks zero `secure_room_token` values or `translator_password`.
- Submitting the wrong password returns HTTP `401` and stays locked.
- Submitting the correct password sets the signed cookie, returns the language cards with translator room links, and clicking a language opens `/translator/room/<token>` directly without re-prompting.
- Changing the event password invalidates the previous unlock cookie.
- `npx tsc --noEmit` and `npm run build` pass with zero errors.
