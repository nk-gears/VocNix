# Implementation Plan: Usage Tracking & Plan Enforcement

**Branch**: `008-usage-tracking` | **Date**: 2026-08-01 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/008-usage-tracking/spec.md`

## Summary

Verify and formally document that `002`/`004`/`006`'s design already satisfies M8's stated
requirements (single `usage_ledger` write path, consistent monthly rollup, consistent cap
enforcement), resolve the overage-policy open question as an explicit hard-stop-only decision
for V1, and update project documentation accordingly. No new code is expected; this plan's
"implementation" is a verification pass with fixes only if a gap is actually found.

## Technical Context

**Language/Version**: N/A — no new code anticipated (verification pass over existing
TypeScript/Node.js/Vue codebase).

**Primary Dependencies**: None new.

**Storage**: No schema changes.

**Testing**: Static code trace (grep/read) across `api/src` for every `usage_ledger` write site,
plus manual verification against the real Supabase project comparing `001`'s and `003`'s
displayed usage figures for the same organization.

**Target Platform**: N/A

**Project Type**: N/A — audit/documentation feature

**Performance Goals**: N/A

**Constraints**: If the audit finds a genuine gap (a second write path, a divergent rollup
formula, or an enforcement point using different limits), this plan's scope expands to fix that
specific gap using the already-established patterns (`limitsForPlan()`, `currentBillingPeriod()`
from `api/src/lib/`) — not a new implementation approach.

**Scale/Scope**: Whole-codebase trace of `usage_ledger` reads/writes and plan-limit checks.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|---|---|---|
| I. Human-Interpreted Audio Only | Not touched. | N/A |
| II. Link-Based Identity for Translators & Audience | Not touched. | N/A |
| III. Server-Enforced Plan Limits | This feature's entire purpose is verifying this principle holds consistently across `001`/`003`/`006` — directly on-topic. | PASS |
| IV. Multi-Tenant Isolation via Supabase RLS | Not touched — no new queries introduced. | N/A |
| V. Uninterrupted Pause/Resume | Not touched. | N/A |
| VI. Lean, Supabase-Native Stack | This feature adds nothing — its finding is that no new infrastructure was needed, which is itself consistent with Principle VI. | PASS |

No violations requiring Complexity Tracking justification.

## Project Structure

### Documentation (this feature)

```text
specs/008-usage-tracking/
├── plan.md
├── research.md          # the audit trace itself
├── data-model.md
├── quickstart.md
└── tasks.md
```
No `contracts/` — this feature introduces no new API surface.

### Source Code (repository root)

No new files anticipated. If the audit (research.md) finds a gap, the fix lands in whichever
existing file owns that responsibility (e.g. `translator.service.ts` for the write path,
`organizations.service.ts`/`tenant.service.ts` for rollup display) — not a new module.

**Structure Decision**: No new module. This is the first feature in the project whose output is
primarily documentation (`research.md`'s audit trace) plus roadmap/schema-doc updates, per
spec.md's framing as an audit-and-formalize feature rather than new construction.

## Complexity Tracking

*No constitution violations — table intentionally omitted.*
