# Feature Specification: Audience Link WhatsApp & Web Preview (007)

**Status:** Implementing  
**Created:** 2026-12-24  
**Constitution Alignment:** Audio-only human translation, no sensitive token/password leaks, public read-only audience UX.

## 1. Problem Statement
When an organizer or translator shares an event's audience link on WhatsApp (or Slack, Telegram, iMessage, X, LinkedIn), crawlers only read server-rendered OpenGraph metadata. Because `/listen/[eventToken]` is a client component and `/[eventSlug]/listen` had no `generateMetadata`, link previews currently display generic VocNix branding instead of the event's logo, name, description, and available translation languages.

## 2. User Requirements
When either audience link format is shared:
- Common link: `https://vocnix.site/<event-name>-<eventId>/listen` (with optional `?lang=<code>`)
- Token link: `https://vocnix.site/listen/<eventToken>` (with optional `?lang=<code>` or `?room=<roomId>`)

The WhatsApp / social link preview MUST display:
1. **Organization Logo** (rendered cleanly into the preview image; falls back to organization initials badge or VocNix mark if absent/unreadable/unsupported format such as WebP or broken URL).
2. **Event Name** (in `og:title`, `twitter:title`, `<title>`, and prominently in the preview card image).
3. **Event Description** (in `og:description`, `twitter:description`, and the preview card image when present).
4. **Available Translations** (language names listed in `og:description` and rendered as pill badges in the preview card image; highlights the targeted language when `?lang=` or `?room=` is specified).

## 3. Technical Design
- **Shared metadata utility** ([`lib/utils/audience-metadata.ts`](../../lib/utils/audience-metadata.ts)):
  - Resolves public absolute HTTPS origin (`x-forwarded-proto`/`host`, `NEXT_PUBLIC_APP_URL`, fallback `https://vocnix.site`).
  - Builds `Metadata` with `title`, `description`, `openGraph`, and `twitter` (`summary_large_image`).
  - Includes `?v=<updatedAt>` cache-buster on the `og:image` URL so updated logos/descriptions/languages show fresh previews.
  - Never exposes `translator_password`, `translatorPassword`, or `secure_room_token`.
- **Dynamic OG image endpoint** ([`app/api/og/event/route.tsx`](../../app/api/og/event/route.tsx)):
  - Node.js runtime (`next/og` `ImageResponse`), outputs a `1200×630` PNG card (`image/png`) which WhatsApp renders reliably.
  - Accepts `?token=<publicAccessToken>` or `?id=<eventId>` (plus optional `&lang=<code>`).
  - Safely embeds PNG/JPEG logos (remote HTTPS fetched with 2.5s timeout + 2 MB size cap, or inline PNG/JPEG `data:` URIs); gracefully falls back to initials badge on WebP/SVG/network failure so the endpoint never returns 500.
  - Sends `Cache-Control: public, max-age=300, s-maxage=300, stale-while-revalidate=600`.
- **Audience routes:**
  - `app/[eventSlug]/listen/page.tsx`: export `generateMetadata`.
  - `app/listen/[eventToken]/page.tsx`: thin Server Component exporting `generateMetadata` that renders existing client component moved to `app/listen/[eventToken]/AudienceListenClient.tsx`.

## 4. Security & Privacy Constraints
- Strictly read-only public preview endpoint; never leaks `translator_password`, `translatorPassword`, `secure_room_token`, or admin email/contact info.
- Remote logo fetches validate `https:` / `http:` protocol (blocking private/metadata hosts like `169.254.169.254`, `localhost`, `127.0.0.1`), enforce a 2.5s abort timeout, and cap response bytes at 2 MB.

## 5. Acceptance Criteria
- Fetching HTML of `/listen/<eventToken>` (with and without `?lang=`) returns `og:title`, `og:description`, `og:image` (absolute `image/png` URL), `og:url`, and `twitter:card=summary_large_image`.
- Fetching HTML of `/<event-name>-<eventId>/listen` returns the same rich OpenGraph tags.
- `GET /api/og/event?token=...` and `GET /api/og/event?id=...` return HTTP 200 with `Content-Type: image/png` and dimensions `1200x630`.
- Response HTML and OG route never expose `translator_password` or `secure_room_token`.
- `npx tsc --noEmit` and `npm run build` pass with zero errors.
