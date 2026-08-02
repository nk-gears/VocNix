# VocNix
Voice based Streaming App, targetted for Event Organizers for Translation related challenges

## Local development

```bash
npm run install:all   # installs api/ and web/ dependencies
npm run dev           # runs both api (:3000) and web (:5173) together
```

Requires a root `.env` with `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`,
`SUPABASE_JWKS_URL` (and `SUPABASE_ACCESS_TOKEN` if pushing migrations via `npx supabase db push`
from `api/`). See `specs/002-platform-foundation-auth/quickstart.md` for full setup details.
