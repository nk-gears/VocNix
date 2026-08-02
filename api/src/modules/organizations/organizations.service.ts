import { supabaseAdmin } from '../../lib/supabase/adminClient.js';
import { createRequestClient } from '../../lib/supabase/requestClient.js';
import { HttpError } from '../../middleware/errorHandler.js';
import { limitsForPlan, type Plan } from '../../lib/planLimits.js';
import { currentBillingPeriod } from '../../lib/billingPeriod.js';
import { forceEndBroadcastIfActive } from '../translator/translator.service.js';

async function logAdminAction(actorUserId: string, organizationId: string | null, action: string) {
  const { error } = await supabaseAdmin
    .from('admin_action_log')
    .insert({ actor_user_id: actorUserId, organization_id: organizationId, action });
  // FR-007/FR-011 require every mutating action to be attributable — a
  // failed audit write is treated as a hard failure, not a best-effort log.
  if (error) throw new HttpError(500, 'INTERNAL_ERROR', `Failed to record admin action: ${error.message}`);
}

export interface ListParams {
  search?: string;
  status?: string;
  plan?: string;
  limit?: number;
  offset?: number;
}

export async function list(accessToken: string, params: ListParams) {
  const db = createRequestClient(accessToken);
  const limit = params.limit ?? 50;
  const offset = params.offset ?? 0;

  let query = db
    .from('organizations')
    .select('id, name, plan, status, trial_ends_at', { count: 'exact' })
    .range(offset, offset + limit - 1);

  if (params.search) query = query.ilike('name', `%${params.search}%`);
  if (params.status) query = query.eq('status', params.status);
  if (params.plan) query = query.eq('plan', params.plan);

  const { data: orgs, error, count } = await query;
  if (error) throw new HttpError(500, 'INTERNAL_ERROR', error.message);

  const billingPeriod = currentBillingPeriod();
  const organizations = await Promise.all(
    (orgs ?? []).map(async (org) => {
      const [{ data: usage }, { count: activeEvents }] = await Promise.all([
        db.from('usage_ledger').select('minutes').eq('organization_id', org.id).eq('billing_period', billingPeriod),
        db
          .from('events')
          .select('id', { count: 'exact', head: true })
          .eq('organization_id', org.id)
          .in('status', ['live', 'upcoming']),
      ]);
      const minutesUsed = (usage ?? []).reduce((sum, row) => sum + Number(row.minutes), 0);
      const limits = limitsForPlan(org.plan);

      return {
        id: org.id,
        name: org.name,
        plan: org.plan,
        status: org.status,
        trialEndsAt: org.trial_ends_at,
        minutesUsed,
        minutesLimit: limits.minutesLimit,
        activeEvents: activeEvents ?? 0,
        eventLimit: limits.eventLimit,
      };
    }),
  );

  return { organizations, total: count ?? organizations.length };
}

export async function getById(accessToken: string, id: string) {
  const db = createRequestClient(accessToken);

  const { data: org, error } = await db.from('organizations').select('*').eq('id', id).single();
  if (error || !org) throw new HttpError(404, 'NOT_FOUND', 'Organization not found.');

  const [{ data: subscription }, { data: events }, { data: usage }] = await Promise.all([
    db
      .from('subscriptions')
      .select('*')
      .eq('organization_id', id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from('events')
      .select('id, title, starts_at, status, admin_paused, livekit_config_id')
      .eq('organization_id', id)
      .order('starts_at', { ascending: false }),
    db.from('usage_ledger').select('event_id, minutes').eq('organization_id', id),
  ]);

  const minutesByEvent = new Map<string, number>();
  for (const row of usage ?? []) {
    if (!row.event_id) continue;
    minutesByEvent.set(row.event_id, (minutesByEvent.get(row.event_id) ?? 0) + Number(row.minutes));
  }

  // Lifetime total for the detail view; the list endpoint shows the current
  // billing-period figure instead (see list()'s use of currentBillingPeriod()).
  const minutesUsed = (usage ?? []).reduce((sum, row) => sum + Number(row.minutes), 0);

  const limits = limitsForPlan(org.plan);

  return {
    organization: {
      id: org.id,
      name: org.name,
      plan: org.plan,
      status: org.status,
      trialEndsAt: org.trial_ends_at,
      livekitConfigId: org.livekit_config_id,
      subscription: subscription
        ? {
            renewsAt: subscription.current_period_end,
            minutesLimit: limits.minutesLimit,
            eventLimit: limits.eventLimit,
            languageLimit: limits.languageLimit,
          }
        : null,
      usage: {
        minutesUsed,
        activeEvents: (events ?? []).filter((e) => e.status === 'live' || e.status === 'upcoming').length,
      },
      events: (events ?? []).map((e) => ({
        id: e.id,
        title: e.title,
        startsAt: e.starts_at,
        status: e.status,
        adminPaused: e.admin_paused,
        livekitConfigId: e.livekit_config_id,
        minutesConsumed: minutesByEvent.get(e.id) ?? 0,
      })),
      info: {
        adminContactEmail: null,
        signupDate: org.created_at,
        segment: org.segment,
        billingStatus: org.status === 'suspended' ? 'suspended' : 'current',
        // Support ticket count is sourced from an external helpdesk system not
        // built by this module (spec.md Assumptions) — hardcoded until that
        // integration exists.
        supportTicketCount: 0,
      },
    },
  };
}

export async function suspend(accessToken: string, actorUserId: string, id: string) {
  const db = createRequestClient(accessToken);
  const { data: org, error } = await db.from('organizations').select('status').eq('id', id).single();
  if (error || !org) throw new HttpError(404, 'NOT_FOUND', 'Organization not found.');
  if (org.status === 'suspended') {
    throw new HttpError(409, 'ALREADY_SUSPENDED', 'Organization is already suspended.');
  }

  const { error: updateError } = await db
    .from('organizations')
    .update({ status: 'suspended', suspended_prior_status: org.status })
    .eq('id', id);
  if (updateError) throw new HttpError(500, 'INTERNAL_ERROR', updateError.message);

  // End any currently-open broadcast sessions for this org (FR-004). Full
  // LiveKit/WebRTC teardown is out of scope until M6 exists — see plan.md.
  const { data: eventIds } = await db.from('events').select('id').eq('organization_id', id);
  const ids = (eventIds ?? []).map((e) => e.id);
  if (ids.length > 0) {
    const { data: languageIds } = await db.from('event_languages').select('id').in('event_id', ids);
    const languageIdList = (languageIds ?? []).map((l) => l.id);
    if (languageIdList.length > 0) {
      await db
        .from('broadcast_sessions')
        .update({ ended_at: new Date().toISOString() })
        .in('event_language_id', languageIdList)
        .is('ended_at', null);
    }
  }

  await logAdminAction(actorUserId, id, 'suspend');
  return { organization: { id, status: 'suspended' } };
}

export async function reactivate(accessToken: string, actorUserId: string, id: string) {
  const db = createRequestClient(accessToken);
  const { data: org, error } = await db
    .from('organizations')
    .select('status, suspended_prior_status')
    .eq('id', id)
    .single();
  if (error || !org) throw new HttpError(404, 'NOT_FOUND', 'Organization not found.');
  if (org.status !== 'suspended') {
    throw new HttpError(409, 'NOT_SUSPENDED', 'Organization is not suspended.');
  }

  const restoredStatus = org.suspended_prior_status ?? 'active';
  const { error: updateError } = await db
    .from('organizations')
    .update({ status: restoredStatus, suspended_prior_status: null })
    .eq('id', id);
  if (updateError) throw new HttpError(500, 'INTERNAL_ERROR', updateError.message);

  await logAdminAction(actorUserId, id, 'reactivate');
  return { organization: { id, status: restoredStatus } };
}

export async function changePlan(accessToken: string, actorUserId: string, id: string, plan: Plan) {
  const db = createRequestClient(accessToken);
  const { data: org, error } = await db.from('organizations').select('plan').eq('id', id).single();
  if (error || !org) throw new HttpError(404, 'NOT_FOUND', 'Organization not found.');

  const limits = limitsForPlan(plan);
  const now = new Date();
  const periodEnd = new Date(now);
  periodEnd.setUTCMonth(periodEnd.getUTCMonth() + 1);

  const { error: subError } = await db.from('subscriptions').insert({
    organization_id: id,
    plan,
    status: 'active',
    minutes_limit: limits.minutesLimit ?? -1,
    event_limit: limits.eventLimit ?? -1,
    language_limit: limits.languageLimit ?? -1,
    current_period_start: now.toISOString(),
    current_period_end: periodEnd.toISOString(),
    change_source: 'super_admin_manual',
  });
  if (subError) throw new HttpError(500, 'INTERNAL_ERROR', subError.message);

  const { error: updateError } = await db.from('organizations').update({ plan }).eq('id', id);
  if (updateError) throw new HttpError(500, 'INTERNAL_ERROR', updateError.message);

  await logAdminAction(actorUserId, id, `plan_change:${org.plan}->${plan}`);
  return { organization: { id, plan }, subscription: limits };
}

export async function extendTrial(accessToken: string, actorUserId: string, id: string, trialEndsAt: string) {
  const db = createRequestClient(accessToken);
  const { data: org, error } = await db.from('organizations').select('status').eq('id', id).single();
  if (error || !org) throw new HttpError(404, 'NOT_FOUND', 'Organization not found.');

  if (org.status !== 'trial' && org.status !== 'read_only') {
    throw new HttpError(409, 'NOT_TRIAL_ELIGIBLE', 'Organization is not eligible for trial extension.');
  }

  const { error: updateError } = await db
    .from('organizations')
    .update({ trial_ends_at: trialEndsAt, status: 'trial' })
    .eq('id', id);
  if (updateError) throw new HttpError(500, 'INTERNAL_ERROR', updateError.message);

  await logAdminAction(actorUserId, id, `trial_extend:${trialEndsAt}`);
  return { organization: { id, status: 'trial', trialEndsAt } };
}

export async function impersonate(actorUserId: string, id: string) {
  const startedAt = new Date().toISOString();
  await logAdminAction(actorUserId, id, 'impersonate_start');
  return { organizationId: id, startedAt };
}

export async function endImpersonation(actorUserId: string, organizationId: string | null) {
  await logAdminAction(actorUserId, organizationId, 'impersonate_end');
  return { ended: true };
}

// 010-admin-event-moderation: a narrower, per-event moderation lever than
// suspend() — stops one event's translation/listening without touching the
// organization's account status.
export async function pauseEvent(accessToken: string, actorUserId: string, eventId: string) {
  const db = createRequestClient(accessToken);
  const { data: event, error } = await db.from('events').select('id, organization_id').eq('id', eventId).single();
  if (error || !event) throw new HttpError(404, 'NOT_FOUND', 'Event not found.');

  const { error: updateError } = await db.from('events').update({ admin_paused: true }).eq('id', eventId);
  if (updateError) throw new HttpError(500, 'INTERNAL_ERROR', updateError.message);

  const { data: rooms } = await db.from('event_languages').select('id, language_code').eq('event_id', eventId);
  for (const room of rooms ?? []) {
    await forceEndBroadcastIfActive(room.id, event.organization_id, eventId, room.language_code);
  }

  await logAdminAction(actorUserId, event.organization_id, 'event_pause');
  return { event: { id: eventId, adminPaused: true } };
}

export async function unpauseEvent(accessToken: string, actorUserId: string, eventId: string) {
  const db = createRequestClient(accessToken);
  const { data: event, error } = await db.from('events').select('id, organization_id').eq('id', eventId).single();
  if (error || !event) throw new HttpError(404, 'NOT_FOUND', 'Event not found.');

  const { error: updateError } = await db.from('events').update({ admin_paused: false }).eq('id', eventId);
  if (updateError) throw new HttpError(500, 'INTERNAL_ERROR', updateError.message);

  await logAdminAction(actorUserId, event.organization_id, 'event_unpause');
  return { event: { id: eventId, adminPaused: false } };
}

// 011-livekit-config-management: nullable mapping — passing null clears it,
// falling back to the platform default (or the org's own mapping, for events).
export async function setOrganizationLiveKitConfig(
  accessToken: string,
  actorUserId: string,
  id: string,
  livekitConfigId: string | null,
) {
  const db = createRequestClient(accessToken);
  const { error } = await db.from('organizations').update({ livekit_config_id: livekitConfigId }).eq('id', id);
  if (error) throw new HttpError(500, 'INTERNAL_ERROR', error.message);

  await logAdminAction(actorUserId, id, `livekit_config_set:${livekitConfigId ?? 'default'}`);
  return { organization: { id, livekitConfigId } };
}

export async function setEventLiveKitConfig(
  accessToken: string,
  actorUserId: string,
  eventId: string,
  livekitConfigId: string | null,
) {
  const db = createRequestClient(accessToken);
  const { data: event, error } = await db.from('events').select('id, organization_id').eq('id', eventId).single();
  if (error || !event) throw new HttpError(404, 'NOT_FOUND', 'Event not found.');

  const { error: updateError } = await db
    .from('events')
    .update({ livekit_config_id: livekitConfigId })
    .eq('id', eventId);
  if (updateError) throw new HttpError(500, 'INTERNAL_ERROR', updateError.message);

  await logAdminAction(actorUserId, event.organization_id, `event_livekit_config_set:${livekitConfigId ?? 'default'}`);
  return { event: { id: eventId, livekitConfigId } };
}
