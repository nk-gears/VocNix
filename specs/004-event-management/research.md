# Phase 0 Research: Event Management

## 1. Room token/password generation at event-creation time

- **Decision**: For each selected target language, generate `translator_link_token` and
  `audience_link_token` via `crypto.randomBytes(24).toString('base64url')` (32-char, URL-safe,
  unguessable, encodes nothing about the org/event), and a random initial translator password
  (e.g. `crypto.randomBytes(9).toString('base64url')`) hashed with `bcryptjs` into
  `translator_password_hash`. Neither the plaintext password nor a "reveal" UI is exposed by
  this feature — the room exists and is schema-valid, but isn't practically usable by a
  translator until `M5`'s password-reset flow generates and reveals a usable credential.
- **Rationale**: `event_languages`'s token/hash columns are non-nullable (`docs/DB-SCHEMA.md`),
  so any row creation must populate them; generating them securely now, rather than with
  placeholder/predictable values, means `M5` never has to "fix" an insecure interim state —
  it only needs to add reveal/reset/regenerate UX on top of already-correct values. Matches
  constitution Principle II's encoding requirements from day one.
- **Alternatives considered**: Leaving `event_languages` creation entirely to `M5` (i.e. this
  feature stores selected language codes on the event without creating room rows yet) —
  rejected because the schema models a "room" as inseparable from its language
  (`event_languages` has no "not yet provisioned" state), and the roadmap's own module split
  ("M4 creates events... M5 turns an event's chosen languages into rooms") is more naturally
  read as M4 creating the room *records* while M5 builds the *management experience* around
  them, which is what spec.md's Assumptions settled on.

## 2. Plan-limit enforcement reuse

- **Decision**: Import/re-declare the same `PLAN_LIMITS` shape used in
  `001-org-management/organizations.service.ts` (`minutesLimit`/`eventLimit`/`languageLimit`
  per plan) inside `events.service.ts`, rather than querying `subscriptions` ad hoc. Given no
  shared `lib/` constants module exists yet across feature modules, this feature duplicates the
  literal table (small, static, sourced from SPECIFICATION.md §6) rather than introducing a
  cross-module import between sibling feature directories — but flags the duplication so a
  future module consolidates it into `api/src/lib/planLimits.ts` if a third consumer appears.
- **Rationale**: Avoids premature abstraction (constitution Principle VI) for a two-consumer
  duplication, while still being correct and testable.
- **Alternatives considered**: Extracting a shared `lib/planLimits.ts` right now — considered,
  but deferred until a third module needs it (rule of three), per Principle VI's anti-premature-
  abstraction stance; noted here so it isn't forgotten.

## 3. Read-only/suspended gate reuse

- **Decision**: `events.service.ts` imports and calls `ensureReadOnlyIfLapsed()` from
  `003-tenant-onboarding/tenant.service.ts` before allowing event creation or ending, exactly as
  that feature's own `data-model.md` anticipated ("Any future module (M4) that also needs this
  check MUST call the same shared helper").
- **Rationale**: Directly fulfills the cross-feature contract `003` already established;
  prevents a second, potentially-diverging definition of "read-only."
- **Alternatives considered**: Re-deriving the lapse condition inline — rejected, exactly the
  divergence `003`'s data-model.md warned against.

## 4. Supported language codes

- **Decision**: A small static allowlist of language codes (ISO 639-1, e.g. `en`, `ta`, `hi`,
  `es`, `fr`, `de`, `ja` — matching the mock's `create-event.html` language picker) lives as a
  constant in `events.service.ts`; both default speaker language and target languages are
  validated against it.
- **Rationale**: Prevents garbage/typo language codes from silently creating unusable rooms;
  the mock's own picker is a closed set, so a server-side allowlist matches the intended
  product surface without inventing new scope (e.g. free-text language names).
- **Alternatives considered**: Free-text language input — rejected, since it would let a
  Tenant Admin create rooms with inconsistent/duplicate labels for what should be the same
  language, and doesn't match the mock's closed-picker UX.
