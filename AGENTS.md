# AGENTS.md — VocNix Project Context & Engineering Guide

> This file gives AI coding agents (and teammates using vibe coding) complete, accurate context for working in the **VocNix** repository. Read this before making changes.
>
> **Spec-Driven Development (Required):** All new features must be built using **Spec Kit** (`.specify/` + `.agents/skills/speckit-*`). Start every new feature with `/speckit-specify` and follow the principles in [`.specify/memory/constitution.md`](.specify/memory/constitution.md).

---

## 1. Project Overview

**VocNix** is a multi-tenant SaaS platform for **real-time, audio-only human translation** across live events, conferences, and multilingual broadcasts.

- **Production Domain:** `https://vocnix.site` (also `https://app.vocnix.site`), deployed on Vercel
- **Real-Time Audio Engine:** LiveKit (self-hosted at `wss://lk.vocnix.site` in production, managed via DigitalOcean droplet helper script)
- **Database & Auth:** Supabase PostgreSQL with Row Level Security (RLS) + automatic in-memory / `data/vocnix_db.json` fallback in [`lib/db/repository.ts`](lib/db/repository.ts)
- **Email:** Resend HTTP API ([`lib/email/resend.ts`](lib/email/resend.ts))

### Hard Product Constraints
- **Audio-only & human translation only:** Do **not** add video streaming or synthetic/AI voice translation features.
- **No secrets in git:** Never commit `.env*`, API keys, service-role keys, LiveKit secrets, or password manuals. Keep secrets in `.env.local` / Vercel Environment Variables / gitignored `infra/`.
- **Do not weaken tenant or room isolation:** Audience tokens must stay read-only (`canPublish: false`, `canPublishData: false`), and organization admins must remain scoped strictly to their own organization.

---

## 2. Tech Stack

- **Framework:** Next.js `14.2.15` (App Router) + React `18.3.1`
- **Language:** TypeScript `5.9.3` (`strict: true`, path alias `@/*` → repo root)
- **Styling:** Tailwind CSS `3.4.14` (`clsx`, `tailwind-merge`, `lucide-react`)
- **Real-Time Audio:** `livekit-client` `^2.22.2`, `livekit-server-sdk` `^2.18.0`
- **Audio Recording:** `@breezystack/lamejs` `^1.2.7` (client-side MP3 recording in translator room)
- **Database:** `@supabase/supabase-js` `^2.115.0`
- **Auth & Crypto:** `bcryptjs` + Web Crypto HMAC-SHA256 signed cookies (Edge-compatible)
- **QR Codes:** `qrcode` `^1.5.4`

---

## 3. Repository Structure

```text
app/
  page.tsx                        # Switches landing page by NEXT_PUBLIC_APP_MODE
  layout.tsx                      # Root layout & navigation shell
  admin/                          # Super Admin Command Center (/admin) + auth pages
  super-admin/                    # Super Admin login/signup/setup/forgot-password routes
  dashboard/                      # Organization Admin console (/dashboard) & profile
  login/                          # /login (redirects to /admin/login), /login/admin, /login/super-admin
  auth/reset-password/            # Password reset completion page
  translator/room/[token]/        # Translator live broadcast, MP3 recorder & announcements console
  listen/[eventToken]/            # Audience portal (no login, language lock, volume, announcements)
  api/
    health/                       # Supabase + LiveKit diagnostics (safe, no secrets leaked)
    auth/                         # login, logout, signup, me, google, callback, forgot/reset-password,
                                  # check-username, setup-super-admin, admin-direct, super-admin-direct
    admin/                        # Super Admin APIs: overview, organizations, impersonate, profile, provision-user
    dashboard/stats/              # Tenant dashboard metrics
    events/                       # Event CRUD & dynamic language channel management
    organization/                 # Tenant profile & logo upload
    translators/                  # Translator directory & email notifications
    livekit/                      # Server-minted translator-token & audience-token endpoints
    rooms/[roomId]/stats/         # Authoritative live listener counts
    rooms/[roomId]/announcements/ # GET/POST persistent room announcements
    sessions/[sessionId]/         # Translator broadcast session lifecycle (pause/resume/stop)
    audience/                     # event/[eventToken], heartbeat, leave
    billing/                      # plans & invoices
    profile/                      # Current user profile & password update
    cron/reset-demo-usage/        # Daily Vercel cron (0 0 * * * in vercel.json)
components/
  landing/                        # AdminLandingPage.tsx, SuperAdminLandingPage.tsx
  NavAuthLinks.tsx, QRCodeModal.tsx, ThemeScript.tsx, ThemeToggle.tsx
lib/
  audio/AudioService.ts           # LiveKit Room wrapper, mono/stereo pipeline, VU meter, DataChannel announcements
  audio/mp3Recorder.ts            # Client-side MP3 encoding via lamejs
  auth/session.ts                 # HMAC-SHA256 vocnix_session cookie sign/verify & SUPER_ADMIN_EMAILS check
  auth/organization-context.ts    # Multi-tenant org resolver & Super Admin impersonation support
  auth/password.ts                # Password hashing & policy validation
  config/app-mode.ts              # NEXT_PUBLIC_APP_MODE ('admin' | 'super_admin')
  db/supabase.ts                  # Supabase anon/admin clients & health check
  db/repository.ts                # Unified data access layer (Supabase + local JSON/memory fallback) — LARGE (~4,065 lines)
  livekit/tokenService.ts         # LiveKit AccessToken minting & strict grant scoping
  email/resend.ts & templates.ts  # Transactional email via Resend
  logger/logger.ts                # Structured logging
  types/database.ts               # Shared TypeScript domain interfaces
supabase/migrations/              # Sequential SQL migrations: 001 through 012
desk-apps/                        # Browser-free Line-In desktop app (Python core + macOS launcher; see docs/DeskWebApp.md)
scripts/droplet-ssh.sh            # Interactive DigitalOcean LiveKit droplet SSH/ops script
middleware.ts                     # Route & API RBAC guards (cookie verification + impersonation)
```

---

## 4. Core Architecture & Non-Obvious Invariants

### Auth, Roles & Middleware
- **Two roles:** `'admin'` (Organization Admin → `/dashboard`) and `'super_admin'` (Platform Owner → `/admin`).
- **Session cookie:** `vocnix_session` signed with HMAC-SHA256 (`SESSION_SECRET` / `NEXTAUTH_SECRET`) via Web Crypto in [`lib/auth/session.ts`](lib/auth/session.ts) so it works in Edge Middleware.
  - Keep cookies small (<4 KB): never store base64 data URLs/avatars inside the session cookie.
- **Route guards in [`middleware.ts`](middleware.ts):**
  - `/api/admin/*` requires `super_admin` (except `/api/admin/organizations/logo`, which also allows `admin`).
  - `/api/dashboard/*` requires `admin` or `super_admin`.
  - `/admin/*` and `/super-admin/*` (non-auth pages) require `super_admin`.
  - `/dashboard/*` requires an active session; a `super_admin` visiting `/dashboard` is redirected to `/admin` unless impersonating via `vocnix_impersonate_org` cookie or `?impersonate=true`.
- **Tenant scoping:** Always resolve the active organization via `resolveOrganizationContext(req)` or `resolveRequestOrganization(req)` in [`lib/auth/organization-context.ts`](lib/auth/organization-context.ts).
- **Direct bypass routes:** `/api/auth/super-admin-direct` and `/api/auth/admin-direct` exist for quick testing/bypass; keep their security implications in mind and do not rely on them for new production features.

### Dual App Mode
- `NEXT_PUBLIC_APP_MODE` (or `NEXT_PUBLIC_APP_ROLE`) toggles the landing page between `admin` (default) and `super_admin` via [`lib/config/app-mode.ts`](lib/config/app-mode.ts).

### LiveKit Audio & Strict Grants
- Room names are generated dynamically per event + language (`evt_<id>_lang_<code>`).
- Token grants in [`lib/livekit/tokenService.ts`](lib/livekit/tokenService.ts):
  - **Translator:** `roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: true` (4h TTL)
  - **Audience:** `roomJoin: true, canPublish: false, canSubscribe: true, canPublishData: false` (6h TTL)
- **Mono by default (bandwidth saver):** Events default to `use_mono: true` / `useMono: true` (`channelCount: 1`, `AudioPresets.speech` 24 kbps, `dtx: true`, `red: true`), with a per-event Stereo toggle (`channelCount: 2`, `AudioPresets.musicStereo`). See [`docs/audio-channel.md`](docs/audio-channel.md) for full details.
- **Keep both snake_case and camelCase** (`use_mono` and `useMono`, `is_demo` and `isDemo`) where API/DB models already expose both, to avoid breaking existing UI and tests.

### Real-Time Translator → Audience Announcements
- Uses a dual delivery path so messages are both instant and persistent:
  1. **Real-time:** `AudioService.sendAnnouncement()` publishes JSON over LiveKit WebRTC DataChannel (`reliable: true`, `topic: 'announcement'`); audience receives via `RoomEvent.DataReceived` → `onAnnouncementReceived`.
  2. **Persistence:** `POST /api/rooms/[roomId]/announcements` stores announcements for late-joining or refreshing listeners, who fetch `GET /api/rooms/[roomId]/announcements`.
- Audience pages stay read-only (cannot broadcast announcements).

### Audience Language Locking
- On `/listen/[eventToken]`, once a listener selects a language (or arrives via `?lang=<code>` / `?room=<roomId>` / existing lock in cookie or `localStorage`), the client locks to that single language room and purges other languages from client state.

### Data Layer & Offline Fallback
- [`lib/db/repository.ts`](lib/db/repository.ts) is **~4,065 lines** — always read targeted sections/line ranges (`grep` + bounded reads) rather than reading the entire file.
- When Supabase is configured and reachable, it writes/reads PostgreSQL. When Supabase is unconfigured or unreachable (network/DNS errors), it falls back cleanly to in-memory state persisted to `data/vocnix_db.json` (gitignored).
- When adding a new persistent entity or column:
  1. Add a sequential SQL migration in `supabase/migrations/` (next number: `009_*.sql`).
  2. Update types in [`lib/types/database.ts`](lib/types/database.ts).
  3. Update **both** the Supabase path and the local `DataStore` / `persistStoreToDisk` / `loadStoreFromDisk` fallback in [`lib/db/repository.ts`](lib/db/repository.ts).

### Live Endpoints & Caching
- Real-time API routes (stats, announcements, health, auth, etc.) export:
  ```ts
  export const dynamic = 'force-dynamic';
  export const revalidate = 0; // where applicable
  ```
  and send `Cache-Control: no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0` headers.

---

## 5. Local Development Commands

```bash
# Install dependencies
npm install

# Configure environment (fill in Supabase & LiveKit values)
cp .env.example .env.local

# Run dev server on http://localhost:3000
npm run dev

# Run dev server with .env.production.local
npm run dev:prod

# Type-check (CRITICAL — next.config.js ignores TS/ESLint errors during build!)
npx tsc --noEmit

# Lint
npm run lint

# Production build & start
npm run build
npm start

# DigitalOcean LiveKit droplet interactive helper
npm run droplet
```

> **Gotcha:** [`next.config.js`](next.config.js) sets `typescript.ignoreBuildErrors: true` and `eslint.ignoreDuringBuilds: true`. Always run **`npx tsc --noEmit`** explicitly to catch type errors — `npm run build` alone will **not** fail on TypeScript errors!

---

## 6. Environment Variables

See [`.env.example`](.env.example) for the complete template. Key groups:
- **App:** `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_APP_MODE` (`admin` | `super_admin`), `NODE_ENV`
- **LiveKit:** `LIVEKIT_URL`, `NEXT_PUBLIC_LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`
- **Supabase:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- **Auth:** `SESSION_SECRET`, `SUPER_ADMIN_EMAILS`, `SUPER_ADMIN_SETUP_KEY` (optional), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
- **Email:** `RESEND_API_KEY`, `EMAIL_FROM`

> `lib/email/resend.ts` and `.gitignore` also reference gitignored files under `infra/`. Never commit anything inside `infra/`.

---

## 7. Testing & Verification

Integration test scripts live under `tests/` and target **`http://localhost:3000`** (start the dev server first):

```bash
node tests/test_always_free_plan.mjs             # Always Free unrestricted plan
node tests/test_translator_password.mjs          # Event-specific default translator password
node tests/test_announcements.mjs                # Translator-audience announcements API
node tests/test_mono_stereo_audio.mjs            # Default mono & per-event stereo toggle
node tests/test_multilingual_audience_links.mjs  # Direct language links & room isolation
node tests/test_auth_system.mjs                  # Auth signup/login/RBAC flows
node tests/test_e2e_platform.mjs                 # End-to-end platform acceptance checks
node tests/test_super_admin.mjs                  # Super Admin governance APIs
node tests/test_supabase_listener_sync.mjs       # Listener count sync
node tests/test_livekit_connection.mjs           # LiveKit connectivity check
```

> **Caution:** `tests/legacy/test_supabase_live.mjs` contains legacy hardcoded Supabase test configuration — inspect it before running so you don't accidentally hit an unintended database, and do not copy hardcoded keys from it into new code.

For quick health checks against local or prod:
```bash
curl -s http://localhost:3000/api/health
curl -s https://vocnix.site/api/health
```

---

## 8. Git & Deployment Workflow

- **Remotes:**
  - `origin`: `git@github.com:nk-gears/VocNix.git`
  - `upstream`: `git@github.com:raksha932/VocNix.git`
- **Production Deploy (Vercel):**
  ```bash
  npx vercel --prod --yes
  ```
- **Vercel Cron:** [`vercel.json`](vercel.json) runs `/api/cron/reset-demo-usage` daily at `0 0 * * *` UTC and configures permissive CORS headers on `/api/*`.

---

## 9. Agent Working Conventions & Spec Kit Workflow

**All new features must go through Spec Kit** before coding:
1. `/speckit-specify` — Write the feature spec in `specs/<num>-<name>/spec.md`
2. `/speckit-clarify` *(optional)* — Resolve ambiguities before planning
3. `/speckit-plan` — Create the technical plan (`plan.md`) aligned with [`.specify/memory/constitution.md`](.specify/memory/constitution.md)
4. `/speckit-tasks` — Generate actionable tasks (`tasks.md`)
5. `/speckit-analyze` *(optional)* — Check cross-artifact consistency
6. `/speckit-implement` — Implement tasks cleanly
7. `/speckit-converge` — Check the codebase against the spec and append any remaining work

> Teammates using another coding agent can install its Spec Kit adapter alongside Antigravity (`agy`) via:
> `uvx --from git+https://github.com/github/spec-kit.git specify integration install <name>` (e.g., `claude`, `cursor_agent`, `copilot`, `codex`, `gemini`, `opencode`).

Engineering rules:
1. **Verify changes:** Run `npx tsc --noEmit`, relevant `node tests/test_*.mjs` scripts (with dev server running), and `npm run build` for UI/route/config changes.
2. **Keep edits minimal and scoped:** Don't refactor unrelated sections of `app/admin/page.tsx`, `app/dashboard/page.tsx`, or `lib/db/repository.ts`.
3. **Preserve backward compatibility:** Keep dual DB/memory fallback paths, existing API response shapes (`success: boolean`, `error?: string`), and `use_mono`/`useMono` conventions intact.
4. **Be careful with Next.js route params:** Existing routes use `{ params }: { params: { roomId: string } }` (or `Promise<...>` in newer routes like announcements). Keep compatible with Next.js 14.2.
5. **Check auth & security boundaries:** Verify `middleware.ts`, `getSessionFromRequest(req)`, and `resolveOrganizationContext(req)` whenever adding or changing API routes.
6. **Clean up temp files:** Remove any temporary test artifacts or pulled `.env` files if created during debugging.

---

## 10. Related Documentation

- [`README.md`](README.md) — High-level platform overview and architecture
- [`docs/Get-Started.md`](docs/Get-Started.md) — Local developer onboarding & droplet CLI quick reference
- [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) — Vercel deployment checklist & env var guide
- [`docs/audio-channel.md`](docs/audio-channel.md) — Reusable Mono vs. Stereo WebRTC bandwidth architecture
- [`docs/DeskWebApp.md`](docs/DeskWebApp.md) — Browser-free Desktop Line-In Booth app (`desk-apps/`, macOS now & Windows planned)
- [`tests/README.md`](tests/README.md) — Integration test suite guide
