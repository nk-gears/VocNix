# Phase 0 Research: Platform Foundation & Auth

No `NEEDS CLARIFICATION` markers remained in the Technical Context (all resolved directly
from the constitution's Technology Stack section and `docs/DB-SCHEMA.md`). This document
records the concrete choices made and why, plus alternatives considered.

## 1. Backend web framework

- **Decision**: Express 4.x with TypeScript.
- **Rationale**: Minimal, unopinionated, huge ecosystem for Supabase JWT verification
  middleware; matches constitution Principle VI (lean, no unnecessary framework weight like
  Nest's DI container for a solo-maintainer MVP).
- **Alternatives considered**: Fastify (faster, but smaller ecosystem overlap with existing
  Supabase examples); NestJS (rejected — too much structural overhead for a small team,
  violates "don't build abstractions... beyond what V1 scope requires").

## 2. Frontend build tooling

- **Decision**: Vue 3 (Composition API) + Vite + Pinia + Vue Router.
- **Rationale**: Vite is the standard modern Vue toolchain (fast dev server, native ESM),
  Pinia is the official Vuex successor, Vue Router is required for role-scoped views
  (Super Admin / Tenant Admin) mirroring the `mock/` folder's separate role directories.
- **Alternatives considered**: Nuxt (rejected — SSR/meta-framework overhead not needed for an
  authenticated SPA dashboard; adds infra surface against Principle VI).

## 3. Auth mechanism

- **Decision**: Supabase Auth (email/password) using `@supabase/supabase-js` on both sides:
  frontend signs in directly against Supabase Auth (publishable key) and receives a JWT;
  backend verifies that JWT via Supabase's JWKS endpoint (`SUPABASE_JWKS_URL`, already present
  in root `.env`) on every protected request rather than re-implementing session storage.
- **Rationale**: Constitution Principle VI mandates Supabase-native primitives over hand-rolled
  auth. Verifying JWTs via JWKS keeps the backend stateless.
- **Alternatives considered**: Custom JWT issuance in `api/` (rejected — duplicates what
  Supabase Auth already provides, direct constitution violation); server-side session cookies
  (rejected — adds session-store infra with no benefit over verifying Supabase's JWT).

## 4. Row Level Security approach

- **Decision**: Every tenant-scoped table gets `organization_id`-scoped RLS policies using
  `auth.jwt()` claims (Supabase sets `sub` = user id; a `organization_id` claim or a
  `SECURITY DEFINER` lookup function `current_org_id()` resolves the caller's org from
  `users`). Super Admin cross-tenant access is a separate policy branch gated on
  `is_super_admin()` (checks `users.role = 'super_admin'` for the caller), not a service-role
  bypass used by default application code.
- **Rationale**: Directly implements constitution Principle IV; fail-closed by default (a
  table with no policy denies all access under RLS, which is the desired safe default).
- **Alternatives considered**: Service-role key used by the backend for all queries (rejected —
  this bypasses RLS entirely and pushes the tenant boundary into hand-written WHERE clauses,
  exactly what Principle IV prohibits as the *sole* boundary).

## 5. Migration management

- **Decision**: Plain, timestamped `.sql` files under `api/supabase/migrations/`, applied via
  the Supabase CLI (`supabase db push` / `supabase migration up`).
- **Rationale**: No ORM is introduced (Principle VI); Supabase CLI is the native tool for this
  and keeps schema-as-code reviewable in git, satisfying the Development Workflow requirement
  to reconcile schema changes against `docs/DB-SCHEMA.md` in the same change.
- **Alternatives considered**: Prisma/Drizzle migrations (rejected — extra dependency/ORM
  layer not required to satisfy this module's scope; can be revisited later without
  constitution conflict if a future module needs richer query building).

## 6. Environment/secret management

- **Decision**: Root-level `.env` (already present, gitignored) holding `SUPABASE_URL`,
  `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `SUPABASE_JWKS_URL`; `api/` reads all four
  (secret key server-side only), `web/` reads only `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY`
  via Vite's `import.meta.env` (prefixed `VITE_`) from its own `web/.env` (not committed).
  Each project ships a committed `.env.example` with empty placeholders.
- **Rationale**: Satisfies FR-009 (credentials outside source control) without introducing a
  secrets-manager dependency, appropriate for solo/small-team MVP scope.
- **Alternatives considered**: Cloud secrets manager (AWS/GCP Secrets Manager) — rejected as
  infrastructure beyond constitution Principle VI's stated stack for a pre-revenue MVP.

## 7. Lint/type-check tooling

- **Decision**: ESLint + `@typescript-eslint` + `tsc --noEmit` in both `api/` and `web/`, each
  runnable via `npm run lint` / `npm run typecheck`.
- **Rationale**: Satisfies FR-011 (baseline tooling that reports violations, not silent pass);
  no CI platform is mandated by the spec's Assumptions, so wiring an actual CI provider is left
  for a later, explicit decision.
