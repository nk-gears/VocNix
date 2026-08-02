# Quickstart: Usage Tracking & Plan Enforcement (Audit)

This feature has no setup steps of its own — it verifies behavior already shipped in `002`,
`004`, and `006`. To re-run the verification:

## Verification steps

1. **Single write path (User Story 1)**
   ```bash
   grep -rn "usage_ledger" api/src --include="*.ts" | grep -v "select\|Select"
   ```
   Expect exactly one `.insert(` call, inside `translator.service.ts`'s `finalizeSession()`.

2. **Consistent rollup (User Story 2)**
   - Run a broadcast session to accrue some minutes for a test organization (`006`'s
     quickstart).
   - Compare `GET /api/organizations/:id`'s `usage.minutesUsed` (Super Admin) against
     `GET /api/tenant/dashboard`'s `usage.minutesUsed` (Tenant Admin) for the same org.
     Confirm they match exactly.

3. **Consistent cap enforcement (User Story 3)**
   - On a test organization near its plan's minute limit, attempt `POST /api/translator/start`;
     confirm `403 PLAN_LIMIT_REACHED` if already at cap.
   - Broadcast until a heartbeat crosses the cap; confirm the session auto-stops
     (`006`'s quickstart scenario 4 covers this in detail).

No new migrations, dependencies, or servers to start beyond what `002`-`007` already require.
