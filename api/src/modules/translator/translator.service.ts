import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { AccessToken, RoomServiceClient } from 'livekit-server-sdk';
import { env } from '../../config/env.js';
import { currentBillingPeriod } from '../../lib/billingPeriod.js';
import { resolveLiveKitConfig } from '../../lib/livekit/resolveConfig.js';
import { limitsForPlan } from '../../lib/planLimits.js';
import { supabaseAdmin } from '../../lib/supabase/adminClient.js';
import { HttpError } from '../../middleware/errorHandler.js';

const SESSION_TOKEN_TTL = '12h';
const HEARTBEAT_INTERVAL_SECONDS = 20;

// db is the service-role admin client throughout this module — translators have
// no Supabase session for RLS to key off of (plan.md's documented exception).
const db = supabaseAdmin;

interface Room {
  id: string;
  event_id: string;
  language_code: string;
  translator_link_token: string;
  translator_password_hash: string;
  status: string;
}

interface EventRow {
  id: string;
  title: string;
  status: string;
  organization_id: string;
  only_assigned_translator_can_broadcast: boolean;
  admin_paused: boolean;
}

const EVENT_SELECT = 'id, title, status, organization_id, only_assigned_translator_can_broadcast, admin_paused';

// 010-admin-event-moderation: distinct from this file's own translator Pause
// (mute-without-disconnect, constitution Principle V) — this is a Super
// Admin hard stop, checked wherever a translator would enter or resume a room.
function assertNotAdminPaused(event: EventRow) {
  if (event.admin_paused) {
    throw new HttpError(403, 'SUBSCRIPTION_PAUSED', 'The subscription has paused. Please check with your administrator.');
  }
}

async function resolveRoomByToken(translatorLinkToken: string): Promise<{ room: Room; event: EventRow }> {
  const { data: room, error } = await db
    .from('event_languages')
    .select('id, event_id, language_code, translator_link_token, translator_password_hash, status')
    .eq('translator_link_token', translatorLinkToken)
    .single();
  if (error || !room) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid translator link.');

  const { data: event, error: eventError } = await db.from('events').select(EVENT_SELECT).eq('id', room.event_id).single();
  if (eventError || !event) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Invalid translator link.');

  return { room, event };
}

async function resolveRoomFromToken(roomId: string): Promise<{ room: Room; event: EventRow }> {
  const { data: room, error } = await db
    .from('event_languages')
    .select('id, event_id, language_code, translator_link_token, translator_password_hash, status')
    .eq('id', roomId)
    .single();
  if (error || !room) throw new HttpError(404, 'NOT_FOUND', 'Room not found.');

  const { data: event, error: eventError } = await db.from('events').select(EVENT_SELECT).eq('id', room.event_id).single();
  if (eventError || !event) throw new HttpError(404, 'NOT_FOUND', 'Event not found.');

  return { room, event };
}

async function assertOrgUsable(organizationId: string) {
  const { data: org, error } = await db.from('organizations').select('status, plan').eq('id', organizationId).single();
  if (error || !org) throw new HttpError(404, 'NOT_FOUND', 'Organization not found.');
  if (org.status === 'suspended') {
    throw new HttpError(403, 'ORG_SUSPENDED', 'This organization is suspended.');
  }
  if (org.status === 'read_only') {
    throw new HttpError(403, 'ORG_READ_ONLY', 'This organization is on a lapsed trial.');
  }
  return org;
}

export interface LoginInput {
  translatorLinkToken: string;
  password: string;
  email?: string;
}

export async function login(input: LoginInput) {
  const { room, event } = await resolveRoomByToken(input.translatorLinkToken);

  if (event.status === 'ended') {
    throw new HttpError(403, 'EVENT_ENDED', 'This event has ended.');
  }
  assertNotAdminPaused(event);
  await assertOrgUsable(event.organization_id);

  const passwordOk = await bcrypt.compare(input.password, room.translator_password_hash);
  if (!passwordOk) {
    throw new HttpError(401, 'INVALID_CREDENTIALS', 'Incorrect password.');
  }

  if (event.only_assigned_translator_can_broadcast) {
    const { data: assignment } = await db
      .from('translator_assignments')
      .select('translators (email)')
      .eq('event_language_id', room.id)
      .maybeSingle();
    const assignedEmail = (assignment?.translators as unknown as { email: string } | null)?.email;
    if (!assignedEmail || !input.email || assignedEmail.toLowerCase() !== input.email.toLowerCase()) {
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'This room requires the assigned translator\'s email.');
    }
  }

  const sessionToken = jwt.sign({ roomId: room.id }, env.translatorSessionSecret, { expiresIn: SESSION_TOKEN_TTL });

  return {
    sessionToken,
    room: { eventTitle: event.title, languageCode: room.language_code },
  };
}

export async function getSession(roomId: string) {
  const { room, event } = await resolveRoomFromToken(roomId);

  const { data: activeSession } = await db
    .from('broadcast_sessions')
    .select('started_at, paused_at')
    .eq('event_language_id', roomId)
    .is('ended_at', null)
    .maybeSingle();

  return {
    room: { eventTitle: event.title, languageCode: room.language_code, status: room.status },
    activeSession: activeSession ? { startedAt: activeSession.started_at, pausedAt: activeSession.paused_at } : null,
  };
}

// Identity is event+language, not the opaque room UUID, so it reads clearly
// in the LiveKit dashboard/logs and stays stable for a given event/language pair.
export function translatorIdentity(eventId: string, languageCode: string): string {
  return `translator-${eventId}-${languageCode}`;
}

function mintLiveKitToken(roomId: string, identity: string, apiKey: string, apiSecret: string) {
  const at = new AccessToken(apiKey, apiSecret, {
    identity,
    ttl: '6h',
  });
  at.addGrant({ roomJoin: true, room: roomId, canPublish: true, canSubscribe: false });
  return at;
}

export async function livekitToken(roomId: string) {
  const { room, event } = await resolveRoomFromToken(roomId);
  const config = await resolveLiveKitConfig(event.id);
  const identity = translatorIdentity(event.id, room.language_code);
  const token = await mintLiveKitToken(roomId, identity, config.apiKey, config.apiSecret).toJwt();
  return { token, url: config.url, roomName: roomId };
}

async function currentUsageMinutes(organizationId: string): Promise<number> {
  const { data: usage } = await db
    .from('usage_ledger')
    .select('minutes')
    .eq('organization_id', organizationId)
    .eq('billing_period', currentBillingPeriod());
  return (usage ?? []).reduce((sum, row) => sum + Number(row.minutes), 0);
}

export async function start(roomId: string) {
  const { event } = await resolveRoomFromToken(roomId);
  assertNotAdminPaused(event);
  const org = await assertOrgUsable(event.organization_id);

  const { data: existing } = await db
    .from('broadcast_sessions')
    .select('id')
    .eq('event_language_id', roomId)
    .is('ended_at', null)
    .maybeSingle();
  if (existing) throw new HttpError(409, 'ALREADY_BROADCASTING', 'This room already has an active broadcast.');

  const limits = limitsForPlan(org.plan);
  if (limits.minutesLimit !== null) {
    const usedMinutes = await currentUsageMinutes(event.organization_id);
    if (usedMinutes >= limits.minutesLimit) {
      throw new HttpError(403, 'PLAN_LIMIT_REACHED', 'This organization has reached its monthly minute limit.');
    }
  }

  const startedAt = new Date().toISOString();
  const { error } = await db
    .from('broadcast_sessions')
    .insert({ event_language_id: roomId, started_at: startedAt, paused_seconds: 0 });
  if (error) throw new HttpError(500, 'INTERNAL_ERROR', error.message);

  await db.from('event_languages').update({ status: 'live' }).eq('id', roomId);

  const livekit = await livekitToken(roomId);
  return { session: { startedAt }, livekit };
}

async function getOpenSession(roomId: string) {
  const { data: session, error } = await db
    .from('broadcast_sessions')
    .select('id, started_at, paused_at, paused_seconds')
    .eq('event_language_id', roomId)
    .is('ended_at', null)
    .maybeSingle();
  if (error || !session) throw new HttpError(409, 'NO_ACTIVE_SESSION', 'No active broadcast session for this room.');
  return session;
}

export async function pause(roomId: string) {
  const session = await getOpenSession(roomId);
  if (session.paused_at) throw new HttpError(409, 'ALREADY_PAUSED', 'Broadcast is already paused.');

  const pausedAt = new Date().toISOString();
  const { error } = await db.from('broadcast_sessions').update({ paused_at: pausedAt }).eq('id', session.id);
  if (error) throw new HttpError(500, 'INTERNAL_ERROR', error.message);

  await db.from('event_languages').update({ status: 'paused' }).eq('id', roomId);
  return { session: { pausedAt } };
}

export async function resume(roomId: string) {
  const session = await getOpenSession(roomId);
  if (!session.paused_at) throw new HttpError(409, 'NOT_PAUSED', 'Broadcast is not currently paused.');

  const pausedSeconds = session.paused_seconds + Math.floor((Date.now() - new Date(session.paused_at).getTime()) / 1000);
  const { error } = await db
    .from('broadcast_sessions')
    .update({ paused_at: null, paused_seconds: pausedSeconds })
    .eq('id', session.id);
  if (error) throw new HttpError(500, 'INTERNAL_ERROR', error.message);

  await db.from('event_languages').update({ status: 'live' }).eq('id', roomId);
  return { session: { pausedSeconds } };
}

export async function finalizeSession(roomId: string, organizationId: string, eventId: string) {
  const session = await getOpenSession(roomId);

  let pausedSeconds = session.paused_seconds;
  if (session.paused_at) {
    pausedSeconds += Math.floor((Date.now() - new Date(session.paused_at).getTime()) / 1000);
  }

  const endedAt = new Date();
  const activeSeconds = Math.max(0, (endedAt.getTime() - new Date(session.started_at).getTime()) / 1000 - pausedSeconds);
  const minutesTranslated = Math.round((activeSeconds / 60) * 100) / 100;

  const { error } = await db
    .from('broadcast_sessions')
    .update({ ended_at: endedAt.toISOString(), paused_at: null, paused_seconds: pausedSeconds, minutes_translated: minutesTranslated })
    .eq('id', session.id);
  if (error) throw new HttpError(500, 'INTERNAL_ERROR', error.message);

  await db.from('event_languages').update({ status: 'inactive' }).eq('id', roomId);

  if (minutesTranslated > 0) {
    await db.from('usage_ledger').insert({
      organization_id: organizationId,
      event_id: eventId,
      event_language_id: roomId,
      minutes: minutesTranslated,
      billing_period: currentBillingPeriod(),
      recorded_at: endedAt.toISOString(),
    });
  }

  return minutesTranslated;
}

// 010-admin-event-moderation: called from the Super Admin pause action for
// every room under a paused event. Silently no-ops if there's no active
// session (Edge Cases — pausing an event with nothing running is harmless).
export async function forceEndBroadcastIfActive(
  roomId: string,
  organizationId: string,
  eventId: string,
  languageCode: string,
) {
  const { data: session } = await db
    .from('broadcast_sessions')
    .select('id')
    .eq('event_language_id', roomId)
    .is('ended_at', null)
    .maybeSingle();
  if (!session) return;

  await finalizeSession(roomId, organizationId, eventId);
  try {
    const config = await resolveLiveKitConfig(eventId);
    const roomService = new RoomServiceClient(config.httpUrl, config.apiKey, config.apiSecret);
    await roomService.removeParticipant(roomId, translatorIdentity(eventId, languageCode));
  } catch {
    // best-effort disconnect — the session is already finalized server-side regardless
  }
}

export async function end(roomId: string) {
  const { event } = await resolveRoomFromToken(roomId);
  const minutesTranslated = await finalizeSession(roomId, event.organization_id, event.id);
  return { session: { minutesTranslated } };
}

export async function heartbeat(roomId: string) {
  const { room, event } = await resolveRoomFromToken(roomId);
  const session = await getOpenSession(roomId);
  const config = await resolveLiveKitConfig(event.id);
  const roomService = new RoomServiceClient(config.httpUrl, config.apiKey, config.apiSecret);

  let listenerCount = 0;
  try {
    const participants = await roomService.listParticipants(roomId);
    listenerCount = participants.filter((p) => p.identity.startsWith('audience-')).length;
  } catch {
    listenerCount = 0;
  }

  // Piggyback listener-count sampling onto this already-running heartbeat
  // (007-audience-listening research.md #5) instead of a second polling loop.
  await db.from('listener_snapshots').insert({
    event_language_id: roomId,
    listener_count: listenerCount,
    captured_at: new Date().toISOString(),
  });

  const pausedSeconds = session.paused_at
    ? session.paused_seconds + Math.floor((Date.now() - new Date(session.paused_at).getTime()) / 1000)
    : session.paused_seconds;
  const elapsedActiveSeconds = Math.max(
    0,
    Math.floor((Date.now() - new Date(session.started_at).getTime()) / 1000) - pausedSeconds,
  );

  const org = await db.from('organizations').select('plan').eq('id', event.organization_id).single();
  const limits = limitsForPlan(org.data?.plan ?? 'basic');

  if (limits.minutesLimit !== null) {
    const usedMinutesExcludingThisSession = await currentUsageMinutes(event.organization_id);
    const projectedTotal = usedMinutesExcludingThisSession + elapsedActiveSeconds / 60;
    if (projectedTotal >= limits.minutesLimit) {
      const minutesTranslated = await finalizeSession(roomId, event.organization_id, event.id);
      try {
        await roomService.removeParticipant(roomId, translatorIdentity(event.id, room.language_code));
      } catch {
        // best-effort disconnect — the session is already finalized server-side regardless
      }
      return { autoStopped: true, reason: 'PLAN_LIMIT_REACHED', session: { minutesTranslated } };
    }
  }

  return { listenerCount, elapsedActiveSeconds, autoStopped: false };
}

export const heartbeatIntervalSeconds = HEARTBEAT_INTERVAL_SECONDS;
