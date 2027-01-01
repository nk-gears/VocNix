# Feature Specification: Super Admin Audience Analytics & Reports (018)

**Status:** Implementing  
**Created:** 2027-01-01  
**Constitution Alignment:** Super Admin RBAC only (`/api/admin/reports`), read-only analytics over `audience_sessions` (no changes to audience token grants or tenant isolation), dual Supabase PostgreSQL + local JSON/memory fallback, graceful fallback if migration `013` columns are absent.

## 1. Goal
Give Platform Super Admins a dedicated **Analytics & Reports** module inside `/admin` to explore listener attendance by **organization**, **event**, **date range**, **location**, and **language** (plus device/browser breakdown and CSV export).

## 2. Requirements
1. **Filters:**
   - Date range (`startDate`, `endDate`, ISO `YYYY-MM-DD`, with quick presets: `Today`, `7d`, `30d`, `90d`, `All`)
   - Organization selector (`All Organizations` or specific org)
   - Event selector (dynamically filtered by selected org, or `All Events`)
2. **Summary Metrics:**
   - Unique attendees (deduplicated strictly by `session_key`)
   - Total joins/sessions
   - Active events in range
   - Top location and top language
3. **Breakdowns & Export:**
   - **By Event & Language:** Org, Event, Language name/code, Unique attendees, Total joins, Locations count.
   - **By Location:** Location label (from Vercel Edge Geo `location` or `Unknown Location`), Unique attendees, Total joins, Share %, Languages heard.
   - **By Device / Browser:** Device type & top browser/OS counts.
   - **Daily Attendance Trend:** Unique attendees per day across the selected range.
   - **Recent Sessions Log:** Latest 100 matching attendee records with **Export CSV** (safe CSV formula escaping).
4. **Security & Compatibility:**
   - Strictly enforce `session.role === 'super_admin'` inside `GET /api/admin/reports`.
   - `export const dynamic = 'force-dynamic'`, `revalidate = 0`, `Cache-Control: no-store`.
   - Dual support for Supabase PostgreSQL and local `store.audienceSessions` fallback.
   - Negative schema cache fallback if `audience_sessions` lacks migration `013` columns (`location`, `ip_address`, `device_type`, `device_model`, `browser_name`, `os_name`, `last_heartbeat_at`), surfacing a subtle `migrationRequired` flag in the response.

## 3. Acceptance Criteria
- Unauthenticated or `admin` requests to `GET /api/admin/reports` return `403`.
- Filtering by org, event, and date range accurately counts unique attendees (`session_key`), locations, and languages in both Supabase and local fallback modes.
- CSV export downloads cleanly with properly escaped fields.
- `npx tsc --noEmit` and `npm run build` pass with zero errors.
