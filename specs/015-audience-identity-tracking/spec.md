# Feature Specification: Audience Unique Identity, Device Tracking & Battery Efficiency (015)

**Status:** Implementing  
**Created:** 2026-12-31  
**Constitution Alignment:** Audio-only human translation, read-only audience grants, lightweight mobile performance, backward-compatible Supabase schema fallback.

## 1. Problem Statement
1. Audience `session_key` was stored in `sessionStorage` (per-tab), so closing/reopening the link or clicking the WhatsApp link again created a new listener identity.
2. On Supabase, `recalculateRoomListenerCount()` did not evict stale sessions with `left_at IS NULL`, allowing crashed mobile sessions to remain counted.
3. Organizers need visibility into listener IP, edge-derived location, browser, OS, and mobile phone model/type without adding external API latency or battery drain.
4. Continuous CSS blur/pulse/bounce animations and background polling unnecessarily drain battery on small/older mobile devices.

## 2. Requirements
1. **Persistent Unique Listener Identity (`1 user` across reconnects & reopens):**
   - Persist `sessionKey` per event in **`localStorage` + first-party cookie (`vocnix_aud_uid_<token>`, 30-day TTL, `SameSite=Lax`)** and honor an `HttpOnly` server cookie `vocnix_aud_id` fallback.
   - Deduplicate strictly by `session_key` in both `registerAudienceJoin()` and `recalculateRoomListenerCount()`.
   - Update `last_heartbeat_at` on every heartbeat and evict stale Supabase sessions older than **75 seconds** (`left_at = now`).
2. **Zero-Latency Server-Side Metadata Capture:**
   - Capture on join (and backfill if missing on heartbeat):
     - `ip_address` (first IP from `x-forwarded-for` / `x-real-ip`)
     - `location` (Vercel Edge Geo headers: `x-vercel-ip-city`, `x-vercel-ip-country-region`, `x-vercel-ip-country`)
     - `user_agent` (raw UA string)
     - `device_type` (`mobile` | `tablet` | `desktop` | `unknown`)
     - `device_model` (e.g., `iPhone`, `iPad`, `SM-S918B`, `Pixel 8`, `Android Device`, `Mac`, `Windows PC`)
     - `browser_name` (e.g., `WhatsApp In-App`, `Chrome`, `Safari`, `Edge`, `Firefox`, `Samsung Internet`)
     - `os_name` (e.g., `iOS 18.2`, `Android 14`, `macOS`, `Windows`)
   - Migration `supabase/migrations/013_audience_device_tracking.sql` adds these nullable columns safely, with graceful negative schema cache fallback so the app keeps working before migration `013` is applied.
3. **Battery-Friendly Audience Page (`AudienceListenClient.tsx`):**
   - Remove GPU-heavy `backdrop-blur`, `blur-3xl`, `animate-bounce`, `animate-spin` (on notification bell), and multi-bar continuous `animate-pulse` animations.
   - Skip announcement fallback polling while `document.visibilityState !== 'visible'` (sync immediately on return).
   - Provide a clickable **Screen Awake** toggle (defaults **On** per Spec `005`) so listeners on low battery can turn off Wake Lock while keeping background audio playing.

## 3. Acceptance Criteria
- Closing and reopening the same audience link in a new tab on the same device reuses the same `session_key` and counts as **1 user**.
- Stale Supabase sessions with no heartbeat for ≥ 75s are marked left and excluded from live listener counts.
- `audience_sessions` records IP, edge location, browser, OS, device type, and model without any external GeoIP network calls.
- Audience page runs smoothly with minimal GPU/battery usage on mobile devices.
- `npx tsc --noEmit` and `npm run build` pass with zero errors.
