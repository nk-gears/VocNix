# VocNix — Technology Stack Overview

A concise reference of the frameworks, services, libraries, and tooling powering **VocNix** (multi-tenant, real-time, audio-only human translation SaaS).

---

## 1. Core Application Framework

| Layer | Technology | Version | Purpose |
| :--- | :--- | :--- | :--- |
| **Framework** | Next.js (App Router) | `^14.2.15` | SSR/dynamic routing, Edge Middleware, API route handlers |
| **UI Library** | React / React DOM | `^18.3.1` | Interactive client portals & server components |
| **Language** | TypeScript | `5.9.3` | Strict type safety (`strict: true`, `@/*` path alias) |
| **Styling** | Tailwind CSS + `clsx` + `tailwind-merge` | `^3.4.14` | Utility-first responsive UI with dark/light theme support |
| **Icons** | Lucide React | `^1.41.0` | UI iconography across dashboards and live portals |

> **Build Note:** `next.config.js` ignores TS/ESLint errors during `next build`; always run `npx tsc --noEmit` for type verification.

---

## 2. Real-Time Audio & Media

| Capability | Technology | Version | Details |
| :--- | :--- | :--- | :--- |
| **WebRTC Audio Engine** | LiveKit (`livekit-client` / `livekit-server-sdk`) | `^2.22.2` / `^2.18.0` | Self-hosted in production at `wss://lk.vocnix.site` (DigitalOcean droplet) |
| **Bandwidth Optimization** | Mono-first Opus + DTX + RED | — | Default `channelCount: 1`, `AudioPresets.speech` (~24 kbps), per-event Stereo opt-in (`AudioPresets.musicStereo`, `forceStereo: true`) |
| **USB Interface Fallback** | Web Audio API (`ChannelSplitterNode`, `GainNode`, `AnalyserNode`) | Native Browser API | Optional DSP-off Left/Right channel routing & dual RMS meters for mixers/USB interfaces |
| **Real-Time Announcements** | LiveKit DataChannel (`reliable: true`, topic: `announcement`) | — | Instant translator → audience text alerts + Web Audio chime, backed by REST persistence |
| **MP3 Recording** | `@breezystack/lamejs` | `^1.2.7` | Client-side MP3 encoding inside the translator booth |
| **Mobile Keep-Alive** | Screen Wake Lock API + Media Session API | Native Browser API | Prevents idle display timeout & helps keep background audio active on mobile (`lib/audio/useWakeLock.ts`) |
| **QR Codes** | `qrcode` | `^1.5.4` | Generates downloadable PNG QR codes for common event & per-language links |

---

## 3. Backend, Database & Persistence

| Layer | Technology | Version | Purpose |
| :--- | :--- | :--- | :--- |
| **Primary Database** | Supabase PostgreSQL | `@supabase/supabase-js` `^2.115.0` | Multi-tenant relational DB with Row Level Security (RLS) |
| **Schema Migrations** | Sequential SQL (`supabase/migrations/001`–`010`) | — | Plans, organizations, events, dynamic rooms, announcements, mono/stereo, translator password |
| **Local Offline Fallback** | In-memory `DataStore` + `data/vocnix_db.json` | Node `fs` | Seamless local dev & offline fallback inside `lib/db/repository.ts` |

---

## 4. Authentication, Security & Multi-Tenancy

| Feature | Technology | Details |
| :--- | :--- | :--- |
| **Session Cookies** | Web Crypto HMAC-SHA256 | Edge-compatible signed `vocnix_session` cookie (`lib/auth/session.ts`) |
| **Password Hashing** | `bcryptjs` | `^3.0.3` for user account passwords |
| **Identity Provider** | Supabase Auth + Google OAuth 2.0 (optional) | Role-based access (`admin` vs `super_admin`) |
| **RBAC & Impersonation** | Next.js Edge Middleware (`middleware.ts`) | Strict route/API guards + `vocnix_impersonate_org` cookie for Super Admin impersonation |
| **Room Isolation** | Server-minted LiveKit JWTs | Translators: publish + subscribe + data (`4h` TTL). Audience: read-only (`canPublish: false`, `canPublishData: false`, `6h` TTL) |
| **Booth Protection** | Event-specific `translator_password` | Auto-generated `VNX-XXXXXX` default verified with constant-time `crypto.timingSafeEqual` for anonymous translator access |

---

## 5. Email & Infrastructure

| Area | Technology | Purpose |
| :--- | :--- | :--- |
| **Transactional Email** | Resend REST API (`lib/email/resend.ts`) | Welcome emails, translator booth invites, password resets |
| **Hosting & CDN** | Vercel | Serverless Next.js hosting at `https://vocnix.site` (+ `app.vocnix.site`) |
| **Scheduled Jobs** | Vercel Cron (`vercel.json`) | Daily demo usage reset (`/api/cron/reset-demo-usage`, `0 0 * * *` UTC) |
| **Media Server Ops** | DigitalOcean Droplet + `scripts/droplet-ssh.sh` | Hosts LiveKit server (`npm run droplet` interactive CLI helper) |
| **Alt Configs** | `netlify.toml`, `render.yaml` | Secondary deployment templates present in repo |

---

## 6. Developer Workflow, Specs & Testing

| Tool | Purpose |
| :--- | :--- |
| **Spec Kit** (`.specify/`, `.agents/skills/`, `specs/`) | Spec-driven feature workflow (`constitution` → `specify` → `plan` → `tasks` → `implement`) |
| **`AGENTS.md`** | Repository context & engineering invariants for AI-assisted coding |
| **Integration Tests** (`tests/test_*.mjs`) | Node.js `assert` + `fetch` suites targeting `http://localhost:3000` (see `tests/README.md`) |
| **Linting & Type-Check** | `npm run lint` (ESLint) & `npx tsc --noEmit` (TypeScript `5.9.3`) |
| **Environment & CLI** | Node.js 18+/20+, npm, Vercel CLI, `psql` |

---

## Related Documentation

- [`README.md`](../README.md) — Platform overview & architecture diagram
- [`AGENTS.md`](../AGENTS.md) — AI coding agent context & engineering rules
- [`docs/Get-Started.md`](Get-Started.md) — Local setup & droplet CLI guide
- [`docs/DEPLOYMENT.md`](DEPLOYMENT.md) — Vercel production deployment guide
- [`docs/audio-channel.md`](audio-channel.md) — Mono vs. Stereo WebRTC bandwidth architecture
- [`tests/README.md`](../tests/README.md) — Integration test suite reference
