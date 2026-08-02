import { supabaseAdmin } from '../supabase/adminClient.js';
import { HttpError } from '../../middleware/errorHandler.js';

export interface LiveKitConfig {
  url: string;
  httpUrl: string;
  apiKey: string;
  apiSecret: string;
}

function toHttpUrl(url: string): string {
  return url.replace('wss://', 'https://').replace('ws://', 'http://');
}

function toConfig(row: { url: string; api_key: string; api_secret: string }): LiveKitConfig {
  return { url: row.url, httpUrl: toHttpUrl(row.url), apiKey: row.api_key, apiSecret: row.api_secret };
}

// 011-livekit-config-management: resolves which self-hosted LiveKit server a
// given event should use, in precedence order: the event's own mapping, then
// its organization's mapping, then the platform default (exactly one config
// is always marked is_default while any config exists).
export async function resolveLiveKitConfig(eventId: string): Promise<LiveKitConfig> {
  const { data: event, error } = await supabaseAdmin
    .from('events')
    .select('livekit_config_id, organizations (livekit_config_id)')
    .eq('id', eventId)
    .single();
  if (error || !event) throw new HttpError(404, 'NOT_FOUND', 'Event not found.');

  const org = event.organizations as unknown as { livekit_config_id: string | null } | null;
  const configId = event.livekit_config_id ?? org?.livekit_config_id ?? null;

  const configsTable = supabaseAdmin.from('livekit_configs').select('url, api_key, api_secret');
  const { data: mapped } = configId ? await configsTable.eq('id', configId).maybeSingle() : { data: null };
  if (mapped) return toConfig(mapped);

  const { data: fallback } = await supabaseAdmin
    .from('livekit_configs')
    .select('url, api_key, api_secret')
    .eq('is_default', true)
    .maybeSingle();
  if (!fallback) throw new HttpError(500, 'INTERNAL_ERROR', 'No LiveKit configuration is available.');
  return toConfig(fallback);
}
