import { AccessToken, RoomServiceClient } from 'livekit-server-sdk';
import { resolveLiveKitConfig } from '../../lib/livekit/resolveConfig.js';
import { supabaseAdmin } from '../../lib/supabase/adminClient.js';
import { HttpError } from '../../middleware/errorHandler.js';

// db is the service-role admin client — anonymous audience members have no
// Supabase identity for RLS to key off of (plan.md's documented exception,
// same category as 006-translator-broadcast's).
const db = supabaseAdmin;

async function resolveRoom(audienceLinkToken: string) {
  const { data: room, error } = await db
    .from('event_languages')
    .select('id, event_id, language_code, audience_link_token, status')
    .eq('audience_link_token', audienceLinkToken)
    .single();
  if (error || !room) throw new HttpError(404, 'INVALID_LINK', 'Invalid audience link.');

  const { data: event, error: eventError } = await db
    .from('events')
    .select('id, title, status, admin_paused')
    .eq('id', room.event_id)
    .single();
  if (eventError || !event) throw new HttpError(404, 'INVALID_LINK', 'Invalid audience link.');

  if (event.status === 'ended') {
    throw new HttpError(410, 'EVENT_ENDED', 'This event has ended.');
  }

  // 010-admin-event-moderation: takes precedence over the normal not-started/
  // live/paused-by-translator states shown to audience members.
  if (event.admin_paused) {
    throw new HttpError(403, 'SUBSCRIPTION_PAUSED', 'The subscription has paused. Please check with your administrator.');
  }

  return { room, event };
}

export async function getRoom(audienceLinkToken: string) {
  const { room, event } = await resolveRoom(audienceLinkToken);

  const { data: siblings } = await db
    .from('event_languages')
    .select('language_code, audience_link_token')
    .eq('event_id', room.event_id);

  return {
    event: { title: event.title, status: event.status },
    room: { languageCode: room.language_code, status: room.status },
    availableLanguages: (siblings ?? []).map((s) => ({
      languageCode: s.language_code,
      audienceLinkToken: s.audience_link_token,
    })),
  };
}

export async function mintListenerToken(audienceLinkToken: string, listenerId: string) {
  if (!listenerId?.trim()) {
    throw new HttpError(422, 'VALIDATION_ERROR', '"listenerId" is required.');
  }
  const { room } = await resolveRoom(audienceLinkToken);
  const config = await resolveLiveKitConfig(room.event_id);

  const at = new AccessToken(config.apiKey, config.apiSecret, {
    identity: `audience-${listenerId}`,
    ttl: '6h',
  });
  at.addGrant({ roomJoin: true, room: room.id, canPublish: false, canSubscribe: true });
  const token = await at.toJwt();

  return { token, url: config.url, roomName: room.id, roomStatus: room.status };
}

export async function getListenerCount(audienceLinkToken: string) {
  const { room } = await resolveRoom(audienceLinkToken);

  try {
    const config = await resolveLiveKitConfig(room.event_id);
    const roomService = new RoomServiceClient(config.httpUrl, config.apiKey, config.apiSecret);
    const participants = await roomService.listParticipants(room.id);
    const listenerCount = participants.filter((p) => p.identity.startsWith('audience-')).length;
    return { listenerCount };
  } catch {
    return { listenerCount: 0 };
  }
}
