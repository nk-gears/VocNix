import type { createRequestClient } from './requestClient.js';

// A plain tenant admin's own organization is scoped by RLS alone
// (current_org_id()), so a bare `.select(...).single()` with no filter has
// always been correct for them. A Super Admin's is_super_admin() RLS bypass
// makes every organization visible, so `.single()` on an unfiltered query
// errors (multiple rows) instead of narrowing to one. Passing the
// impersonated organizationId here restores that narrowing explicitly.
export function organizationQuery<Columns extends string>(
  db: ReturnType<typeof createRequestClient>,
  columns: Columns,
  organizationId?: string | null,
) {
  const query = db.from('organizations').select(columns);
  return organizationId ? query.eq('id', organizationId) : query;
}
