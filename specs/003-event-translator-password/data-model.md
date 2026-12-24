# Data Model: Event-Specific Default Translator Password

## Entity: `Event` (`lib/types/database.ts` / `public.events`)

- **`translator_password`** (`TEXT`, nullable in DB for backward compatibility with legacy rows; always resolved non-empty in application layer)
- **`translatorPassword`** (camelCase API alias matching `translator_password`)
- **Format**: Default generated format is `VNX-XXXXXX` (6 uppercase hex characters).
- **Custom Value Rules**: Trimmed string; if provided and `< 4` chars, rejected by API with `400`; if omitted or blank on create/edit, auto-generated/derived default is used.
- **Legacy Fallback**: `deriveDefaultEventTranslatorPassword(eventId)` computes `VNX-` + first 6 uppercase hex chars of HMAC-SHA256(`SESSION_SECRET` fallback, `eventId`).
- **Exposure Policy**:
  - Allowed: Org Admin / Super Admin APIs (`/api/events`, `/api/events/[id]`, `/dashboard`)
  - Forbidden: Audience APIs (`/api/audience/*`, `/api/livekit/audience-token`) and unauthenticated translator responses (`/api/livekit/translator-token` 401/200)
