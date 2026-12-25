# Feature Specification: Audience Polling Optimization (011)

**Status:** Implementing  
**Created:** 2026-12-25  
**Constitution Alignment:** Low-cost scaling on Supabase Free & Vercel, preserves real-time audio and WebRTC DataChannel announcements, accurate unique listener counts.

## 1. Problem Statement
Each connected listener currently sends ~34 HTTP requests/min (`/api/rooms/[roomId]/stats` every 2.5s, `/api/audience/heartbeat` every 10s, `/api/rooms/[roomId]/announcements` every 15s), creating ~17,000 req/min at 500 concurrent listeners and risking slowdowns/throttling on Supabase Free and Vercel Hobby.

## 2. Changes
1. **Remove redundant `/stats` polling while connected** (`AudienceListenClient.tsx`): `/api/audience/heartbeat` already returns the latest `listeners` count. Keep initial stats fetch on join and immediate refresh on `visibilitychange`.
2. **Jittered 30s audience heartbeat** (`AudienceListenClient.tsx`): increase interval from `10s` to `30s` (±3s random jitter to avoid thundering herds).
3. **Extended stale listener eviction window** (`lib/db/repository.ts`): increase `staleThresholdMs` from `35s` to `75s` to safely cover the 30s heartbeat interval; clean tab closes still leave immediately via `sendBeacon`.
4. **Skip unchanged room listener DB writes** (`lib/db/repository.ts`): use `.neq('active_listener_count', count)` and do not bump `translation_rooms.updated_at` on listener count sync (so audience reads never mask an idle translator session before migration `012`).
5. **Relaxed announcement fallback poll** (`AudienceListenClient.tsx`): `15s → 45s` while LiveKit DataChannel is connected (instant delivery over WebRTC remains unchanged), `5s → 15s` when disconnected, plus immediate sync on `visibilitychange`.
6. **Short edge cache on `/api/rooms/[roomId]/stats`**: `Cache-Control: public, s-maxage=5, stale-while-revalidate=10` so concurrent bursts hit Supabase at most once per 5 seconds per edge region.

## 3. Target Impact
- Per listener: `~34 req/min → ~3.3 req/min` (~10× reduction).
- 500 concurrent listeners: `~17,000 req/min → ~1,650 req/min`.
