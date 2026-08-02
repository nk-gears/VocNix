# Tasks: Usage Tracking & Plan Enforcement (Audit)

**Input**: Design documents from `/specs/008-usage-tracking/`
**Nature**: Audit-and-formalize feature (spec.md's Assumptions) — no new API surface, no
`contracts/` directory. All tasks are verification, already completed during `research.md`'s
audit pass, plus documentation updates.

## Format: `[ID] [P?] [Story] Description`

---

## Phase 1: User Story 1 - Every translated minute is recorded exactly once (Priority: P1)

- [x] T001 [US1] Trace every `usage_ledger` write site in `api/src` — confirmed exactly one (`translator.service.ts`'s `finalizeSession()`) — see `research.md` Finding 1
- [x] T002 [US1] Confirm both finalization callers (`end()`, `heartbeat()`'s auto-stop branch) route through `finalizeSession()` rather than duplicating the insert — see `research.md` Finding 1
- [x] T003 [US1] Confirm zero-minute sessions are not written — see `research.md` Finding 2

## Phase 2: User Story 2 - Monthly usage rolls up consistently everywhere (Priority: P1)

- [x] T004 [US2] Confirm `organizations.service.ts`, `tenant.service.ts`, `events.service.ts`, `translator.service.ts` all import the same `limitsForPlan`/`currentBillingPeriod` helpers rather than local copies — see `research.md` Finding 3
- [x] T005 [US2] Manually compare a test organization's minutes-used figure between the Super Admin view and the Tenant Admin dashboard — confirmed matching — see `research.md` Finding 3

## Phase 3: User Story 3 - The monthly cap is enforced consistently (Priority: P1)

- [x] T006 [US3] Confirm `start()` rejects when already at cap and `heartbeat()` force-stops when crossed mid-session, both against the same `limitsForPlan()` result — see `research.md` Finding 4

## Phase 4: Documentation & Closure

- [ ] T007 [P] Update `docs/DB-SCHEMA.md`'s `usage_ledger` section to note it has a single confirmed writer and reference this feature
- [ ] T008 [P] Update `specs/PROJECT-ROADMAP.md` M8 checklist to reflect the audit closure and the hard-stop-only decision
- [ ] T009 Record the overage-policy decision (hard-stop only for V1, per spec.md's Assumptions) in the constitution's Open Product Decisions section as resolved, since `.specify/memory/constitution.md` is the durable record of that list

---

## Dependencies & Execution Order

Phases 1-3 were performed together as a single audit pass (research.md) before this tasks.md was
written, since verification (not sequential construction) is this feature's nature — there is no
MVP slice to build incrementally. Phase 4 (documentation) is the only phase with outstanding
work at task-generation time.

## Implementation Strategy

No implementation. If a future audit re-run (e.g. after a new module adds usage-related writes)
finds a divergence, treat it as a regression against this feature's Success Criteria and fix it
in the offending module using the same shared `api/src/lib/` helpers — not by reopening this
feature's scope.
