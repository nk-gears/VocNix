# VocNix Integration Tests

All automated integration tests live under `tests/` and target **`http://localhost:3000`** (start the dev or prod server first with `npm run dev` or `npm run start`).

## Test Suites

| Script | Coverage |
| :--- | :--- |
| `node tests/test_always_free_plan.mjs` | Always Free unrestricted plan creation, assignment, usage bypass, and event creation |
| `node tests/test_announcements.mjs` | Translator → Audience persistent announcements API & validation |
| `node tests/test_auth_system.mjs` | Signup, login, logout, and RBAC flows |
| `node tests/test_e2e_platform.mjs` | End-to-end platform acceptance checks |
| `node tests/test_livekit_connection.mjs` | LiveKit connectivity & token check |
| `node tests/test_mono_stereo_audio.mjs` | Default Mono mode & per-event Stereo toggle |
| `node tests/test_multilingual_audience_links.mjs` | Direct language links & audience room isolation |
| `node tests/test_supabase_listener_sync.mjs` | Listener count synchronization |
| `node tests/test_super_admin.mjs` | Super Admin governance APIs |
| `node tests/test_translator_password.mjs` | Event-specific default translator password & anonymous gate |

## Legacy

- `tests/legacy/test_supabase_live.mjs` — Contains legacy hardcoded Supabase test config. Inspect before running so you don't hit an unintended database.
