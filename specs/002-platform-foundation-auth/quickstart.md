# Quickstart: Platform Foundation & Auth

## Prerequisites

- Node.js 20+, npm
- A Supabase project (free tier) — URL + publishable key + secret key + JWKS URL
- Supabase CLI (`npm i -g supabase` or `brew install supabase/tap/supabase`) for migrations

## Setup

```bash
# 1. Fill in root .env with real Supabase project credentials
#    (SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY, SUPABASE_JWKS_URL)

# 2. Apply schema + RLS migrations
cd api
cp .env.example .env   # then copy values from root .env
npm install
npx supabase link --project-ref <your-project-ref>
npx supabase db push   # applies api/supabase/migrations/*.sql

# 3. Start the backend
npm run dev             # http://localhost:3000

# 4. Start the frontend (separate terminal)
cd ../web
cp .env.example .env    # VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY
npm install
npm run dev              # http://localhost:5173
```

## Validation scenarios

1. **Signup creates org + Tenant Admin (User Story 1, SC-001)**
   - `POST http://localhost:3000/api/auth/signup` with a fresh email.
   - Expect `201` with `organization.status === "trial"`.
   - Confirm in Supabase Studio: one `organizations` row and one `users` row
     (`role = 'tenant_admin'`) linked by `organization_id`.
   - Repeat with the same email → expect `409 EMAIL_TAKEN`, no new rows created.

2. **Tenant isolation holds (User Story 2, SC-002)**
   - Sign up two organizations (A, B).
   - Log in as A's Tenant Admin, call any data-listing endpoint (once M2+/M4+ land) or, for
     this module alone, attempt a direct Supabase `select * from organizations` via the
     frontend client — expect only A's row returned, never B's.
   - Attempt to fetch B's `organizations.id` directly by UUID — expect zero rows (RLS denial
     reads as "not found," not a 403, per fail-closed default).

3. **Super Admin cross-tenant path is explicit and exclusive (User Story 3, SC-003)**
   - Log in as the out-of-band-provisioned Super Admin account.
   - Confirm `GET /api/auth/me` returns `role: "super_admin"`, `organizationId: null`.
   - Confirm a Supabase query for `organizations` returns rows from every organization.
   - Log in as a Tenant Admin and confirm the same query returns only their own organization
     — the Super Admin path is not reachable by role alone, it's enforced in the RLS policy.

4. **Fail-closed on missing policy**
   - Temporarily create a new table without an RLS policy (in a scratch/dev project only) and
     confirm all access is denied by default, not open — this proves the "deny by default"
     baseline (FR-006) rather than relying on remembering to add a policy per table.

5. **Lint/typecheck report violations (User Story 4, SC-005)**
   - `cd api && npm run lint && npm run typecheck`
   - `cd web && npm run lint && npm run typecheck`
   - Introduce a deliberate type error in a scratch file and confirm `typecheck` fails
     (proves it isn't silently passing).

See `contracts/auth-api.md` for exact request/response shapes and `data-model.md` for the
full RLS/table breakdown.
