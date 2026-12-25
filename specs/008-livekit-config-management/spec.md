# Feature Specification: LiveKit Server Configuration Management (008)

**Status:** Implementing  
**Created:** 2026-12-24  
**Origin:** Ported from archived `011-livekit-config-management` (commit `51b45da`) to the active Next.js App Router platform.  
**Constitution Alignment:** Super Admin governance only, write-only API secrets, audio-only human translation, strict backward compatibility with `.env` LiveKit configuration.

## 1. Problem Statement
VocNix currently supports only one LiveKit server configured via `LIVEKIT_URL`, `LIVEKIT_API_KEY`, and `LIVEKIT_API_SECRET` environment variables. When operating multiple self-hosted LiveKit servers (e.g., for regional scaling or failover during an outage), Super Admins need to manage multiple server configs from the database and route individual organizations or events to a specific LiveKit server without redeploying.

## 2. Requirements
1. **Super Admin CRUD** (`/api/admin/livekit-configs` & `/api/admin/livekit-configs/[id]`):
   - Add, edit, list, set default, and delete LiveKit server configs (`name`, `url`, `api_key`, `api_secret`, `is_default`).
   - `url` must start with `ws://` or `wss://`.
   - `api_secret` is **write-only**: never returned in any API list/response payload. Leaving `apiSecret` empty during an edit preserves the stored secret.
   - First created config automatically becomes `is_default: true`.
   - Deleting the active default config is rejected with HTTP `409` until another config is set as default.
   - Only `super_admin` may manage configs or assign `livekit_config_id` on organizations or events.
2. **Resolution Precedence** (`Repository.resolveEffectiveLiveKitConfig({ eventId, organizationId })`):
   1. Event's `livekit_config_id`
   2. Organization's `livekit_config_id`
   3. Platform `is_default = true` row in `livekit_configs`
   4. Environment variables (`LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`) via `getLiveKitConfig()`
3. **Database & Offline Fallback:**
   - Migration `supabase/migrations/011_livekit_configs.sql` adds `public.livekit_configs` (with partial unique index on `is_default = true` and RLS enabled with no public policies) plus nullable `livekit_config_id` foreign keys (`ON DELETE SET NULL`) on `public.organizations` and `public.events`.
   - No secrets are ever hardcoded in SQL migrations.
   - Local JSON/memory `DataStore` fallback mirrors all CRUD and mapping operations when Supabase is unconfigured or table/column migrations haven't been run yet.
4. **Super Admin UI (`/admin`):**
   - `LiveKitConfigsPanel` component showing all registered servers (with default badge, masked key, Add/Edit/Set Default/Delete actions), `.env` fallback indicator, and per-event server override dropdown.
   - **Edit Organization** modal includes a **LiveKit Server** dropdown (`Use Platform Default` or any registered config).

## 3. Acceptance Criteria
- Adding/editing/setting default/deleting LiveKit configs works via Super Admin UI and API (and rejects non-`super_admin` with `401`/`403`).
- `api_secret` is never leaked by any GET/POST/PATCH endpoint or UI response.
- Translator and audience token endpoints resolve the effective LiveKit server in exact precedence order (`event` → `org` → `default` → `.env`) and return the matched `wsUrl`.
- Existing deployments keep working seamlessly via `.env` fallback even before migration `011` is executed in Supabase.
- `npx tsc --noEmit` and `npm run build` succeed with zero errors.
