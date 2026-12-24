# VocNix Constitution

## Core Principles

### I. Audio-Only Human Translation
VocNix is strictly a **real-time, audio-only human translation** platform. Do not introduce video streaming, synthetic/AI voice translation, or simulated/placeholder audio pipelines in production features. All live broadcasts connect real human translators to listeners over WebRTC (LiveKit).

### II. Tenant & Room Isolation (NON-NEGOTIABLE)
Every feature touching data, rooms, or auth must preserve strict multi-tenant and channel boundaries:
- Organization Admins (`admin`) are strictly scoped to their own organization via `resolveOrganizationContext(req)` / `resolveRequestOrganization(req)` in `lib/auth/organization-context.ts`.
- Super Admins (`super_admin`) access tenant dashboards only via explicit impersonation (`vocnix_impersonate_org` cookie or `?impersonate=true`).
- Audience LiveKit tokens (`lib/livekit/tokenService.ts`) must remain read-only (`canPublish: false`, `canSubscribe: true`, `canPublishData: false`).
- Audience pages (`/listen/[eventToken]`) enforce single-language locking once a channel is selected or joined via direct link (`?lang=` / `?room=`).

### III. Bandwidth-First Real-Time Design
Live audio defaults to **Mono** (`use_mono: true` / `useMono: true`, `channelCount: 1`, `AudioPresets.speech` 24 kbps, `dtx: true`, `red: true`) with an explicit per-event Stereo opt-in (`AudioPresets.musicStereo`). Keep both `snake_case` and `camelCase` field conventions intact where models already expose both (`use_mono`/`useMono`, `is_demo`/`isDemo`). Real-time endpoints must opt out of caching (`export const dynamic = 'force-dynamic'` and `Cache-Control: no-store`).

### IV. Dual Persistence & Graceful Fallback
`lib/db/repository.ts` is the unified data access layer supporting Supabase PostgreSQL (primary) and in-memory state persisted to `data/vocnix_db.json` (offline/local fallback). Any new persistent entity or column **must**:
1. Add a sequential SQL migration in `supabase/migrations/` (starting at `009_*.sql`).
2. Update shared domain types in `lib/types/database.ts`.
3. Update both the Supabase query path and the local `DataStore` / `persistStoreToDisk` / `loadStoreFromDisk` fallback in `lib/db/repository.ts`.

### V. Spec-First & Verified Delivery
All new features must start with a Spec Kit specification before implementation. Every change must be verified before merging or deploying:
- Run **`npx tsc --noEmit`** explicitly (`next.config.js` ignores TypeScript and ESLint errors during `next build`).
- Add or run relevant integration test scripts (`node tests/test_*.mjs`) against `http://localhost:3000`.
- Run `npm run build` for UI, route, or config changes.

### VI. Zero Secrets in Git & Minimal Scope
Never commit `.env*`, API keys, service-role keys, LiveKit secrets, password manuals, or files under `infra/`. Keep changes focused on the active spec — do not opportunistically refactor unrelated sections of `app/admin/page.tsx`, `app/dashboard/page.tsx`, or `lib/db/repository.ts`. Preserve backward-compatible API response shapes (`{ success: boolean, error?: string }`) and Next.js 14.2 route handler conventions.

## Technology & Platform Constraints

- **Stack:** Next.js `14.2.15` (App Router), React `18.3.1`, TypeScript `5.9.3` (`strict: true`), Tailwind CSS `3.4.14`.
- **Real-Time & Media:** LiveKit (`livekit-client`, `livekit-server-sdk`, self-hosted at `wss://lk.vocnix.site` in prod), client-side MP3 recording via `@breezystack/lamejs`.
- **Database, Auth & Email:** Supabase PostgreSQL with RLS, Edge-compatible HMAC-SHA256 `vocnix_session` cookie (keep <4 KB; no base64 avatars in cookies), `bcryptjs`, Resend HTTP API.
- **Deployment:** Vercel (`https://vocnix.site`, cron `/api/cron/reset-demo-usage` at `0 0 * * *` UTC).
- **Dual App Mode:** `NEXT_PUBLIC_APP_MODE` (`admin` | `super_admin`) switches landing pages via `lib/config/app-mode.ts`.

## Development Workflow (Spec Kit)

Every new feature follows this Spec Kit lifecycle:
1. **`/speckit-specify`** — Create a feature spec under `specs/<feature-num>-<name>/spec.md`.
2. **`/speckit-clarify`** *(optional)* — Resolve ambiguities before planning.
3. **`/speckit-plan`** — Produce the technical implementation plan (`plan.md`), referencing `AGENTS.md` and this constitution.
4. **`/speckit-tasks`** — Break the plan into ordered, actionable tasks (`tasks.md`).
5. **`/speckit-analyze`** *(optional)* — Check cross-artifact consistency before coding.
6. **`/speckit-implement`** — Execute tasks incrementally with minimal, scoped edits.
7. **`/speckit-converge`** — Assess implementation against the spec and capture remaining gaps as tasks.

## Governance

- This constitution supersedes ad-hoc conventions for all new features and refactors in VocNix.
- Runtime project context, directory map, commands, and environment guidance live in [`AGENTS.md`](../../AGENTS.md).
- Any amendment to a **Core Principle** requires updating this document with a version bump (`MAJOR` for principle removals/redefinitions, `MINOR` for new principles or material expansions, `PATCH` for clarifications) and updating `AGENTS.md` if operational commands or constraints change.
- Pull requests and agent-assisted changes must verify compliance with tenant isolation, audio-only scope, dual DB/fallback persistence, zero leaked secrets, and a clean `npx tsc --noEmit`.

**Version**: 1.0.0 | **Ratified**: 2026-12-24 | **Last Amended**: 2026-12-24
