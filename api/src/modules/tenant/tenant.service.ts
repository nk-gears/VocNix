import { randomUUID } from 'node:crypto';
import { supabaseAdmin } from '../../lib/supabase/adminClient.js';
import { createRequestClient } from '../../lib/supabase/requestClient.js';
import { organizationQuery } from '../../lib/supabase/resolveOrganization.js';
import { HttpError } from '../../middleware/errorHandler.js';
import { limitsForPlan } from '../../lib/planLimits.js';
import { currentBillingPeriod } from '../../lib/billingPeriod.js';

const LOGO_ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/svg+xml']);
const LOGO_MAX_BYTES = 5 * 1024 * 1024;

/**
 * Lazily persists two lapse transitions the first time they're touched, so
 * `organizations.status` stays the single source of truth other features
 * already read directly:
 *  - trial -> read_only, once trial_ends_at has passed (003's original check)
 *  - active (won't-renew) -> cancelled, once the latest subscription's
 *    current_period_end has passed with cancel_at_period_end set
 *    (009-billing-subscription's research.md #3)
 * Any future module gating an action on organization status MUST call this
 * same helper rather than re-deriving either lapse condition.
 */
export async function ensureReadOnlyIfLapsed(
  db: ReturnType<typeof createRequestClient>,
  org: { id: string; status: string; trial_ends_at: string | null },
): Promise<string> {
  const trialLapsed = org.status === 'trial' && org.trial_ends_at !== null && new Date(org.trial_ends_at) < new Date();
  if (trialLapsed) {
    const { error } = await db.from('organizations').update({ status: 'read_only' }).eq('id', org.id);
    if (error) throw new HttpError(500, 'INTERNAL_ERROR', error.message);
    return 'read_only';
  }

  if (org.status === 'active') {
    const { data: full } = await db
      .from('organizations')
      .select('cancel_at_period_end')
      .eq('id', org.id)
      .single();

    if (full?.cancel_at_period_end) {
      const { data: subscription } = await db
        .from('subscriptions')
        .select('current_period_end')
        .eq('organization_id', org.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      const periodLapsed = subscription?.current_period_end && new Date(subscription.current_period_end) < new Date();
      if (periodLapsed) {
        const { error } = await db.from('organizations').update({ status: 'cancelled' }).eq('id', org.id);
        if (error) throw new HttpError(500, 'INTERNAL_ERROR', error.message);
        return 'cancelled';
      }
    }
  }

  return org.status;
}

export async function getDashboard(accessToken: string, organizationId?: string | null) {
  const db = createRequestClient(accessToken);

  const { data: org, error } = await organizationQuery(db, 'id, name, plan, status, trial_ends_at', organizationId).single();
  if (error || !org) throw new HttpError(404, 'NOT_FOUND', 'Organization not found.');

  const status = await ensureReadOnlyIfLapsed(db, org);

  const billingPeriod = currentBillingPeriod();
  const [{ data: usage }, { count: activeEvents }, { data: events }, { data: allUsage }] = await Promise.all([
    db.from('usage_ledger').select('minutes').eq('organization_id', org.id).eq('billing_period', billingPeriod),
    db.from('events').select('id', { count: 'exact', head: true }).eq('organization_id', org.id).in('status', ['live', 'upcoming']),
    db.from('events').select('id, title, starts_at, status').eq('organization_id', org.id).order('starts_at', { ascending: false }),
    db.from('usage_ledger').select('event_id, minutes').eq('organization_id', org.id),
  ]);

  const minutesUsed = (usage ?? []).reduce((sum, row) => sum + Number(row.minutes), 0);
  const limits = limitsForPlan(org.plan);

  const minutesByEvent = new Map<string, number>();
  for (const row of allUsage ?? []) {
    if (!row.event_id) continue;
    minutesByEvent.set(row.event_id, (minutesByEvent.get(row.event_id) ?? 0) + Number(row.minutes));
  }

  const warningAt90Percent = limits.minutesLimit !== null && minutesUsed / limits.minutesLimit >= 0.9;

  return {
    organization: { id: org.id, name: org.name, plan: org.plan, status },
    usage: {
      minutesUsed,
      minutesLimit: limits.minutesLimit,
      warningAt90Percent,
      activeEvents: activeEvents ?? 0,
      eventLimit: limits.eventLimit,
    },
    events: (events ?? []).map((e) => ({
      id: e.id,
      title: e.title,
      startsAt: e.starts_at,
      status: e.status,
      minutesConsumed: minutesByEvent.get(e.id) ?? 0,
    })),
    readOnly: {
      isReadOnly: status === 'read_only' || status === 'suspended' || status === 'cancelled',
      reason:
        status === 'suspended'
          ? 'suspended'
          : status === 'read_only'
            ? 'trial_ended'
            : status === 'cancelled'
              ? 'subscription_ended'
              : null,
    },
  };
}

export async function getSettings(accessToken: string, organizationId?: string | null) {
  const db = createRequestClient(accessToken);
  const { data: org, error } = await organizationQuery(
    db,
    'id, name, contact_email, contact_phone, logo_url, plan',
    organizationId,
  ).single();
  if (error || !org) throw new HttpError(404, 'NOT_FOUND', 'Organization not found.');

  return {
    organization: {
      id: org.id,
      name: org.name,
      contactEmail: org.contact_email,
      contactPhone: org.contact_phone,
      logoUrl: org.logo_url,
      plan: org.plan,
    },
  };
}

export interface UpdateSettingsInput {
  name?: string;
  contactEmail?: string;
  contactPhone?: string;
}

export async function updateSettings(accessToken: string, input: UpdateSettingsInput, organizationId?: string | null) {
  const db = createRequestClient(accessToken);
  const update: Record<string, string> = {};
  if (input.name !== undefined) update.name = input.name;
  if (input.contactEmail !== undefined) update.contact_email = input.contactEmail;
  if (input.contactPhone !== undefined) update.contact_phone = input.contactPhone;

  const { data: current, error: currentError } = await organizationQuery(db, 'id', organizationId).single();
  if (currentError || !current) throw new HttpError(404, 'NOT_FOUND', 'Organization not found.');

  // PostgREST requires an explicit filter on UPDATE regardless of RLS.
  const { data: org, error } = await db
    .from('organizations')
    .update(update)
    .eq('id', current.id)
    .select('id, name, contact_email, contact_phone')
    .single();
  if (error || !org) throw new HttpError(500, 'INTERNAL_ERROR', error?.message ?? 'Update failed.');

  return {
    organization: {
      id: org.id,
      name: org.name,
      contactEmail: org.contact_email,
      contactPhone: org.contact_phone,
    },
  };
}

export async function uploadLogo(
  accessToken: string,
  file: { mimetype: string; size: number; buffer: Buffer },
  organizationId?: string | null,
) {
  const db = createRequestClient(accessToken);
  const { data: org, error } = await organizationQuery(db, 'id, plan', organizationId).single();
  if (error || !org) throw new HttpError(404, 'NOT_FOUND', 'Organization not found.');

  if (org.plan !== 'pro' && org.plan !== 'enterprise') {
    throw new HttpError(403, 'PLAN_UPGRADE_REQUIRED', 'Custom logo requires the Pro or Enterprise plan.');
  }

  if (!LOGO_ALLOWED_TYPES.has(file.mimetype)) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Logo must be a PNG, JPEG, or SVG image.');
  }
  if (file.size > LOGO_MAX_BYTES) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'Logo file exceeds the 5MB size limit.');
  }

  const extension = file.mimetype === 'image/svg+xml' ? 'svg' : file.mimetype === 'image/png' ? 'png' : 'jpg';
  const path = `${org.id}/${randomUUID()}.${extension}`;

  const { error: uploadError } = await supabaseAdmin.storage
    .from('organization-logos')
    .upload(path, file.buffer, { contentType: file.mimetype, upsert: true });
  if (uploadError) throw new HttpError(500, 'INTERNAL_ERROR', uploadError.message);

  const { data: publicUrlData } = supabaseAdmin.storage.from('organization-logos').getPublicUrl(path);

  const { error: updateError } = await db
    .from('organizations')
    .update({ logo_url: publicUrlData.publicUrl })
    .eq('id', org.id);
  if (updateError) throw new HttpError(500, 'INTERNAL_ERROR', updateError.message);

  return { organization: { id: org.id, logoUrl: publicUrlData.publicUrl } };
}
