// SPECIFICATION.md §6 — plan limits. `null` means unlimited.
// Extracted from 001-org-management/004-event-management's duplicated copies once this
// (006-translator-broadcast) became the third consumer (rule of three).
export type Plan = 'basic' | 'pro' | 'enterprise';

export interface PlanLimits {
  minutesLimit: number | null;
  eventLimit: number | null;
  languageLimit: number | null;
}

export const PLAN_LIMITS: Record<Plan, PlanLimits> = {
  basic: { minutesLimit: 120, eventLimit: 1, languageLimit: 1 },
  pro: { minutesLimit: 600, eventLimit: 5, languageLimit: 5 },
  enterprise: { minutesLimit: null, eventLimit: null, languageLimit: null },
};

export function limitsForPlan(plan: string): PlanLimits {
  return PLAN_LIMITS[plan as Plan] ?? PLAN_LIMITS.basic;
}
