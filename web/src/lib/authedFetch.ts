import { API_BASE } from './apiBase';
import { useAuthStore } from '../stores/auth';
import { useOrganizationsStore } from '../stores/organizations';

// Shared by every tenant-scoped store (events/tenant/rooms/billing/
// organizations) so the X-Impersonate-Org-Id header — set when a Super Admin
// is impersonating a Tenant Admin — is attached consistently everywhere,
// not just from the store that originates the impersonation.
export async function authedFetch(path: string, options: RequestInit = {}) {
  const auth = useAuthStore();
  const orgs = useOrganizationsStore();

  const headers: Record<string, string> = {
    // Omitted for FormData bodies (e.g. logo upload) — fetch() sets its own
    // multipart Content-Type with the correct boundary only when this header
    // isn't set at all.
    ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    Authorization: `Bearer ${auth.session?.accessToken}`,
    ...(options.headers as Record<string, string> | undefined),
  };
  if (orgs.impersonatingOrganizationId) {
    headers['X-Impersonate-Org-Id'] = orgs.impersonatingOrganizationId;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error?.message ?? 'Request failed.');
  return body;
}
