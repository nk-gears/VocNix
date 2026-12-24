# Feature Specification: Common Event Audience Link (`/<event-name>-<eventId>/listen`)

**Feature Branch**: `006-common-audience-link`

**Created**: 2026-12-24

**Status**: Approved for Implementation

**Input**: User description: "Also for the audience link, can you also create a common link for that event, so that audience can choose the language button they want to listen which will automatically takes to the right link. May be if the querystring doesn't have a lang, /<event-name>-<eventId>/listen"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Share One Common Link or QR Code per Event (Priority: P1)

As an Organization Admin, I want a single readable event link (`/<event-name>-<eventId>/listen`) and QR code right on the event card in `/dashboard`, so I can print or share one link for the entire audience instead of separate links per language.

### User Story 2 - Audience Chooses Language Button & Enters Directly (Priority: P1)

As an audience member visiting `/<event-name>-<eventId>/listen`, I want to see the event header and big tappable buttons for every available language (e.g., Tamil, Hindi, Malayalam). Tapping a button takes me directly to `/listen/<public_access_token>?lang=<code>`, which locks my session to that language and connects my audio.

### User Story 3 - Direct `?lang=` / `?room=` Pass-Through (Priority: P2)

If someone visits `/<event-name>-<eventId>/listen?lang=ml` (or `?room=<roomId>`), the server redirects immediately to `/listen/<public_access_token>?lang=ml` without an extra selection screen.

## Functional Requirements

- **FR-001**: System MUST provide a shared URL helper generating `/<slugified-event-title>-<eventId>/listen`.
- **FR-002**: Visiting `/<event-name>-<eventId>/listen` without `?lang`/`?room` MUST render the event's available languages as tappable buttons linking to `/listen/<public_access_token>?lang=<code>`.
- **FR-003**: Visiting `/<event-name>-<eventId>/listen` with `?lang` or `?room` MUST redirect straight to `/listen/<public_access_token>` preserving the parameter.
- **FR-004**: `/dashboard` event cards MUST expose **Common Audience Link** (copy) and **QR Code** buttons using the common URL.
- **FR-005**: The common audience page MUST NEVER expose `translator_password` or `secure_room_token`.
- **FR-006**: Existing `/listen/<public_access_token>?lang=<code>` direct links MUST remain unchanged.
