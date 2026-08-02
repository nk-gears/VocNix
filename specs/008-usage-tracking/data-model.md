# Phase 1 Data Model: Usage Tracking & Plan Enforcement

No schema changes. This document records which existing entities this audit feature concerns
itself with, for traceability — see `research.md` for the actual findings.

## Entities audited (no changes)

- **`usage_ledger`**: confirmed single-writer (`translator.service.ts`'s `finalizeSession()`).
- **`subscriptions`** (via `api/src/lib/planLimits.ts`'s static table, not the `subscriptions`
  table directly — see `001-org-management/research.md` for why the plan-limits lookup is a
  static table rather than a `subscriptions` query): confirmed single shared source across all
  four consumers.
- **`organizations.plan`**: read by all four consumers to resolve which plan-limits row applies;
  confirmed consistent (same column, same lookup function).

## State transitions owned by this feature

None. This feature performs no writes.
