import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { ensureReadOnlyIfLapsed } from '../tenant/tenant.service.js';
import { createRequestClient } from '../../lib/supabase/requestClient.js';
import { organizationQuery } from '../../lib/supabase/resolveOrganization.js';
import { HttpError } from '../../middleware/errorHandler.js';
import { limitsForPlan } from '../../lib/planLimits.js';

// Matches mock/tenant-admin/create-event.html's closed language picker (research.md #4).
const SUPPORTED_LANGUAGES = new Set(['en', 'ta', 'hi', 'es', 'fr', 'de', 'ja']);

export interface CreateEventInput {
  title: string;
  startsAt: string;
  location?: string;
  defaultSpeakerLanguage: string;
  targetLanguages: string[];
  onlyAssignedTranslatorCanBroadcast?: boolean;
}

function assertValidLanguages(input: CreateEventInput) {
  if (!SUPPORTED_LANGUAGES.has(input.defaultSpeakerLanguage)) {
    throw new HttpError(422, 'VALIDATION_ERROR', `Unsupported default speaker language: ${input.defaultSpeakerLanguage}`);
  }
  if (!input.targetLanguages || input.targetLanguages.length === 0) {
    throw new HttpError(422, 'VALIDATION_ERROR', 'At least one target language is required.');
  }
  for (const lang of input.targetLanguages) {
    if (!SUPPORTED_LANGUAGES.has(lang)) {
      throw new HttpError(422, 'VALIDATION_ERROR', `Unsupported target language: ${lang}`);
    }
  }
}

async function assertOrgNotGated(db: ReturnType<typeof createRequestClient>, impersonatedOrgId?: string | null) {
  const { data: org, error } = await organizationQuery(db, 'id, status, trial_ends_at', impersonatedOrgId).single();
  if (error || !org) throw new HttpError(404, 'NOT_FOUND', 'Organization not found.');

  const status = await ensureReadOnlyIfLapsed(db, org);
  if (status === 'suspended') {
    throw new HttpError(403, 'ORG_SUSPENDED', 'Your organization is suspended. Contact support to restore access.');
  }
  if (status === 'read_only') {
    throw new HttpError(403, 'ORG_READ_ONLY', 'Your trial has ended. Upgrade to a paid plan to create new events.');
  }
  return org.id as string;
}

export async function create(
  accessToken: string,
  userId: string,
  input: CreateEventInput,
  impersonatedOrgId?: string | null,
) {
  assertValidLanguages(input);
  if (!input.title?.trim()) {
    throw new HttpError(422, 'VALIDATION_ERROR', '"title" is required.');
  }
  if (!input.startsAt || Number.isNaN(Date.parse(input.startsAt))) {
    throw new HttpError(422, 'VALIDATION_ERROR', '"startsAt" must be a valid date.');
  }

  const db = createRequestClient(accessToken);
  const organizationId = await assertOrgNotGated(db, impersonatedOrgId);

  const { data: org, error: orgError } = await db.from('organizations').select('plan').eq('id', organizationId).single();
  if (orgError || !org) throw new HttpError(404, 'NOT_FOUND', 'Organization not found.');
  const limits = limitsForPlan(org.plan);

  if (limits.languageLimit !== null && input.targetLanguages.length > limits.languageLimit) {
    throw new HttpError(403, 'PLAN_LIMIT_EXCEEDED', `Your plan allows up to ${limits.languageLimit} languages per event.`);
  }

  if (limits.eventLimit !== null) {
    const { count: activeCount } = await db
      .from('events')
      .select('id', { count: 'exact', head: true })
      .in('status', ['upcoming', 'live']);
    if ((activeCount ?? 0) + 1 > limits.eventLimit) {
      throw new HttpError(403, 'PLAN_LIMIT_EXCEEDED', `Your plan allows up to ${limits.eventLimit} active events.`);
    }
  }

  const rooms = await Promise.all(
    input.targetLanguages.map(async (languageCode) => {
      const password = randomBytes(9).toString('base64url');
      return {
        languageCode,
        translatorLinkToken: randomBytes(24).toString('base64url'),
        translatorPasswordHash: await bcrypt.hash(password, 10),
        audienceLinkToken: randomBytes(24).toString('base64url'),
      };
    }),
  );

  const { data, error } = await db.rpc('create_event_with_rooms', {
    p_organization_id: organizationId,
    p_created_by: userId,
    p_title: input.title,
    p_starts_at: input.startsAt,
    p_location: input.location ?? null,
    p_default_speaker_language: input.defaultSpeakerLanguage,
    p_only_assigned_translator_can_broadcast: input.onlyAssignedTranslatorCanBroadcast ?? false,
    p_rooms: rooms,
  });
  if (error) throw new HttpError(500, 'INTERNAL_ERROR', error.message);

  return { event: data };
}

export async function list(accessToken: string, status?: string, impersonatedOrgId?: string | null) {
  const db = createRequestClient(accessToken);
  let query = db
    .from('events')
    .select('id, title, starts_at, location, status, admin_paused')
    .order('starts_at', { ascending: false });
  if (status) query = query.eq('status', status);
  // A genuine Tenant Admin is already scoped to their own org by RLS
  // (current_org_id()); a Super Admin's is_super_admin() bypass sees every
  // organization's events unless explicitly narrowed here while impersonating.
  if (impersonatedOrgId) query = query.eq('organization_id', impersonatedOrgId);

  const { data: events, error } = await query;
  if (error) throw new HttpError(500, 'INTERNAL_ERROR', error.message);

  const eventIds = (events ?? []).map((e) => e.id);
  const counts = new Map<string, number>();
  if (eventIds.length > 0) {
    const { data: languages } = await db.from('event_languages').select('event_id').in('event_id', eventIds);
    for (const row of languages ?? []) {
      counts.set(row.event_id, (counts.get(row.event_id) ?? 0) + 1);
    }
  }

  return {
    events: (events ?? []).map((e) => ({
      id: e.id,
      title: e.title,
      startsAt: e.starts_at,
      location: e.location,
      status: e.status,
      adminPaused: e.admin_paused,
      languageCount: counts.get(e.id) ?? 0,
    })),
  };
}

export async function getById(accessToken: string, id: string, impersonatedOrgId?: string | null) {
  const db = createRequestClient(accessToken);
  const { data: event, error } = await db
    .from('events')
    .select(
      'id, title, starts_at, location, status, default_speaker_language, only_assigned_translator_can_broadcast, admin_paused, organization_id',
    )
    .eq('id', id)
    .single();
  if (error || !event) throw new HttpError(404, 'NOT_FOUND', 'Event not found.');
  if (impersonatedOrgId && event.organization_id !== impersonatedOrgId) {
    throw new HttpError(404, 'NOT_FOUND', 'Event not found.');
  }

  const { data: languages } = await db.from('event_languages').select('id, language_code, status').eq('event_id', id);

  return {
    event: {
      id: event.id,
      title: event.title,
      startsAt: event.starts_at,
      location: event.location,
      status: event.status,
      defaultSpeakerLanguage: event.default_speaker_language,
      onlyAssignedTranslatorCanBroadcast: event.only_assigned_translator_can_broadcast,
      adminPaused: event.admin_paused,
      languages: (languages ?? []).map((l) => ({ id: l.id, languageCode: l.language_code, status: l.status })),
    },
  };
}

export async function endEvent(accessToken: string, id: string, impersonatedOrgId?: string | null) {
  const db = createRequestClient(accessToken);
  await assertOrgNotGated(db, impersonatedOrgId);

  const { data: event, error } = await db.from('events').select('id, status, organization_id').eq('id', id).single();
  if (error || !event) throw new HttpError(404, 'NOT_FOUND', 'Event not found.');
  if (impersonatedOrgId && event.organization_id !== impersonatedOrgId) {
    throw new HttpError(404, 'NOT_FOUND', 'Event not found.');
  }

  if (event.status === 'ended') {
    return { event: { id, status: 'ended' }, noop: true };
  }

  const { error: updateError } = await db.from('events').update({ status: 'ended' }).eq('id', id);
  if (updateError) throw new HttpError(500, 'INTERNAL_ERROR', updateError.message);

  await db.from('event_languages').update({ status: 'inactive' }).eq('event_id', id);

  return { event: { id, status: 'ended' } };
}
