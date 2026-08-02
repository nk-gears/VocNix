// Extracted from 001-org-management/003-tenant-onboarding's duplicated copies once
// 006-translator-broadcast became the third consumer (rule of three).
export function currentBillingPeriod(): string {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}
