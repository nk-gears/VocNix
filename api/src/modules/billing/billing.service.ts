import { randomBytes } from 'node:crypto';
import { limitsForPlan, type Plan } from '../../lib/planLimits.js';
import { createRequestClient } from '../../lib/supabase/requestClient.js';
import { organizationQuery } from '../../lib/supabase/resolveOrganization.js';
import { HttpError } from '../../middleware/errorHandler.js';

// Short, uppercase, human-typeable — distinct from the 32-char link tokens
// used elsewhere, since a voucher code is meant to be typed in by hand
// (research.md #4).
function generateVoucherCode(): string {
  return randomBytes(6).toString('base64url').toUpperCase().replace(/[^A-Z0-9]/g, 'X');
}

export async function getMe(accessToken: string, organizationId?: string | null) {
  const db = createRequestClient(accessToken);

  const { data: org, error } = await organizationQuery(
    db,
    'id, plan, status, cancel_at_period_end',
    organizationId,
  ).single();
  if (error || !org) throw new HttpError(404, 'NOT_FOUND', 'Organization not found.');

  const { data: subscription } = await db
    .from('subscriptions')
    .select('current_period_end')
    .eq('organization_id', org.id)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data: invoices } = await db
    .from('invoices')
    .select('id, amount, status, issued_at, subscription_id')
    .eq('organization_id', org.id)
    .order('issued_at', { ascending: false });

  const { data: subscriptionPlans } = await db
    .from('subscriptions')
    .select('id, plan')
    .eq('organization_id', org.id);
  const planBySubscriptionId = new Map((subscriptionPlans ?? []).map((s) => [s.id, s.plan]));

  return {
    organization: {
      plan: org.plan,
      status: org.status,
      cancelAtPeriodEnd: org.cancel_at_period_end,
      renewsAt: subscription?.current_period_end ?? null,
    },
    invoices: (invoices ?? []).map((inv) => ({
      id: inv.id,
      amount: inv.amount,
      status: inv.status,
      issuedAt: inv.issued_at,
      plan: planBySubscriptionId.get(inv.subscription_id) ?? null,
    })),
  };
}

export async function redeem(accessToken: string, code: string, organizationId?: string | null) {
  if (!code?.trim()) throw new HttpError(422, 'VALIDATION_ERROR', '"code" is required.');

  const db = createRequestClient(accessToken);
  const normalizedCode = code.trim().toUpperCase();

  const { data: org, error: orgError } = await organizationQuery(db, 'id, status', organizationId).single();
  if (orgError || !org) throw new HttpError(404, 'NOT_FOUND', 'Organization not found.');
  if (org.status === 'suspended') {
    throw new HttpError(403, 'ORG_SUSPENDED', 'Your organization is suspended. Contact support to restore access.');
  }

  // Atomic conditional claim (research.md #1) — the WHERE status='unused'
  // clause is what makes this safe under concurrent redemption attempts.
  const { data: claimed, error: claimError } = await db
    .from('redeem_codes')
    .update({ status: 'redeemed', redeemed_by_organization_id: org.id, redeemed_at: new Date().toISOString() })
    .eq('code', normalizedCode)
    .eq('status', 'unused')
    .select('id, plan, duration_days, amount')
    .maybeSingle();
  if (claimError) throw new HttpError(500, 'INTERNAL_ERROR', claimError.message);

  if (!claimed) {
    const { data: existing } = await db.from('redeem_codes').select('status').eq('code', normalizedCode).maybeSingle();
    if (existing) {
      throw new HttpError(409, 'ALREADY_REDEEMED', 'This code has already been redeemed.');
    }
    throw new HttpError(404, 'INVALID_CODE', 'This code is not valid.');
  }

  const plan = claimed.plan as Plan;
  const limits = limitsForPlan(plan);
  const now = new Date();
  const periodEnd = new Date(now.getTime() + claimed.duration_days * 24 * 60 * 60 * 1000);

  const { data: subscription, error: subError } = await db
    .from('subscriptions')
    .insert({
      organization_id: org.id,
      plan,
      status: 'active',
      minutes_limit: limits.minutesLimit ?? -1,
      event_limit: limits.eventLimit ?? -1,
      language_limit: limits.languageLimit ?? -1,
      current_period_start: now.toISOString(),
      current_period_end: periodEnd.toISOString(),
      change_source: 'voucher_redemption',
    })
    .select('id')
    .single();
  if (subError || !subscription) throw new HttpError(500, 'INTERNAL_ERROR', subError?.message ?? 'Failed to create subscription.');

  const { data: invoice, error: invoiceError } = await db
    .from('invoices')
    .insert({
      organization_id: org.id,
      subscription_id: subscription.id,
      amount: claimed.amount,
      status: 'paid',
      issued_at: now.toISOString(),
    })
    .select('id, amount, issued_at')
    .single();
  if (invoiceError || !invoice) throw new HttpError(500, 'INTERNAL_ERROR', invoiceError?.message ?? 'Failed to create invoice.');

  const newStatus = org.status === 'trial' || org.status === 'read_only' || org.status === 'cancelled' ? 'active' : org.status;
  const { error: updateError } = await db
    .from('organizations')
    .update({ plan, status: newStatus, cancel_at_period_end: false })
    .eq('id', org.id);
  if (updateError) throw new HttpError(500, 'INTERNAL_ERROR', updateError.message);

  return {
    organization: { plan, status: newStatus, renewsAt: periodEnd.toISOString() },
    invoice: { id: invoice.id, amount: invoice.amount, issuedAt: invoice.issued_at },
  };
}

export async function setCancelAtPeriodEnd(accessToken: string, cancel: boolean, organizationId?: string | null) {
  const db = createRequestClient(accessToken);

  const { data: org, error } = await organizationQuery(db, 'id', organizationId).single();
  if (error || !org) throw new HttpError(404, 'NOT_FOUND', 'Organization not found.');

  const { error: updateError } = await db.from('organizations').update({ cancel_at_period_end: cancel }).eq('id', org.id);
  if (updateError) throw new HttpError(500, 'INTERNAL_ERROR', updateError.message);

  return { organization: { cancelAtPeriodEnd: cancel } };
}

export interface GenerateCodeInput {
  plan: Plan;
  durationDays: number;
  amount: number;
}

export async function generateCode(accessToken: string, userId: string, input: GenerateCodeInput) {
  if (!['basic', 'pro', 'enterprise'].includes(input.plan)) {
    throw new HttpError(422, 'VALIDATION_ERROR', '"plan" must be basic, pro, or enterprise.');
  }
  if (!Number.isInteger(input.durationDays) || input.durationDays <= 0) {
    throw new HttpError(422, 'VALIDATION_ERROR', '"durationDays" must be a positive integer.');
  }
  if (typeof input.amount !== 'number' || input.amount < 0) {
    throw new HttpError(422, 'VALIDATION_ERROR', '"amount" must be a non-negative number.');
  }

  const db = createRequestClient(accessToken);

  // Regenerate on the rare chance of a collision (unique constraint).
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateVoucherCode();
    const { data, error } = await db
      .from('redeem_codes')
      .insert({
        code,
        plan: input.plan,
        duration_days: input.durationDays,
        amount: input.amount,
        created_by: userId,
      })
      .select('code, plan, duration_days, amount, status')
      .single();

    if (!error && data) {
      return {
        code: { code: data.code, plan: data.plan, durationDays: data.duration_days, amount: data.amount, status: data.status },
      };
    }
    if (error && !error.message.includes('duplicate')) {
      throw new HttpError(500, 'INTERNAL_ERROR', error.message);
    }
  }
  throw new HttpError(500, 'INTERNAL_ERROR', 'Failed to generate a unique code after multiple attempts.');
}

export async function getRevenueSummary(accessToken: string) {
  const db = createRequestClient(accessToken);

  const { data: codes, error } = await db.from('redeem_codes').select('plan, amount').eq('status', 'redeemed');
  if (error) throw new HttpError(500, 'INTERNAL_ERROR', error.message);

  const byPlanMap = new Map<string, { revenue: number; redemptionCount: number }>();
  let totalRevenue = 0;
  for (const row of codes ?? []) {
    const amount = Number(row.amount);
    totalRevenue += amount;
    const entry = byPlanMap.get(row.plan) ?? { revenue: 0, redemptionCount: 0 };
    entry.revenue += amount;
    entry.redemptionCount += 1;
    byPlanMap.set(row.plan, entry);
  }

  return {
    totalRevenue,
    byPlan: Array.from(byPlanMap.entries()).map(([plan, v]) => ({ plan, ...v })),
  };
}
