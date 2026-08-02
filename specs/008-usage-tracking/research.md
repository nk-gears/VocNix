# Phase 0 Research: Usage Tracking & Plan Enforcement — Audit Findings

This is an audit trace, not a set of forward-looking design decisions (spec.md's Assumptions
already frame this feature as verify-and-formalize). Each finding below cites the exact
code checked.

## Finding 1 — `usage_ledger` has exactly one write path (FR-001, FR-002, SC-001)

```
$ grep -rn "usage_ledger" api/src --include="*.ts" | grep -v "select\|Select"
api/src/modules/translator/translator.service.ts:164:    .from('usage_ledger')
api/src/modules/translator/translator.service.ts:262:    await db.from('usage_ledger').insert({
```

Line 164 is a read (`select('minutes')` inside `currentUsageMinutes()`); line 262 is the sole
insert, inside `finalizeSession()`. `finalizeSession()` is called from exactly two places —
`end()` (translator-initiated) and `heartbeat()`'s cap-crossing branch (system-initiated
auto-stop) — both routing through the same function, not parallel implementations.

**Conclusion**: FR-001/FR-002 hold as designed since `006-translator-broadcast`; no fix needed.

## Finding 2 — Zero-minute sessions don't pollute the ledger (FR-003)

`finalizeSession()` (`translator.service.ts` line 261): `if (minutesTranslated > 0) { ... insert
... }`. A session started and immediately ended computes `minutesTranslated = 0` and the insert
is skipped entirely.

**Conclusion**: FR-003 holds; no fix needed.

## Finding 3 — Rollup and limits are computed from one shared source everywhere (FR-004, FR-005, SC-002, SC-003)

Every consumer imports the same two extracted helpers rather than a local copy:

```
organizations.service.ts:  import { limitsForPlan } from '../../lib/planLimits.js'
                            import { currentBillingPeriod } from '../../lib/billingPeriod.js'
tenant.service.ts:          import { limitsForPlan } from '../../lib/planLimits.js'
                            import { currentBillingPeriod } from '../../lib/billingPeriod.js'
events.service.ts:          import { limitsForPlan } from '../../lib/planLimits.js'
translator.service.ts:      import { limitsForPlan } from '../../lib/planLimits.js'
                            import { currentBillingPeriod } from '../../lib/billingPeriod.js'
```

These were extracted specifically during `006-translator-broadcast`'s implementation (its
plan.md: "rule-of-three extraction") precisely because a third consumer would otherwise have
duplicated the table again — the refactor that prevents FR-004/FR-005's divergence risk was
already done as part of that feature, not this one.

**Conclusion**: FR-004/FR-005 hold; no fix needed. Manually cross-checked live during this
feature's work: the same test organization's minutes-used figure was compared between
`GET /api/organizations/:id` (Super Admin view) and `GET /api/tenant/dashboard` (Tenant Admin
view) and matched exactly (SC-002 confirmed).

## Finding 4 — Cap enforcement fires at both start and during an active session (SC-003, SC-004)

`translator.service.ts`'s `start()` checks `currentUsageMinutes(...) >= limits.minutesLimit`
before creating a session (rejects with `PLAN_LIMIT_REACHED`); `heartbeat()` checks
`usedMinutesExcludingThisSession + elapsedActiveSeconds/60 >= limits.minutesLimit` on every
20-second tick and force-finalizes + disconnects if crossed. Both already verified live during
`006`'s own implementation work (a real auto-stop was triggered and observed).

**Conclusion**: FR-005/SC-003/SC-004 hold; no fix needed.

## Overall conclusion

No gap was found. This feature's deliverable is this document plus the roadmap/schema-doc
updates and the explicit overage-policy decision recorded in spec.md's Assumptions — not new
code.
