import { createRequestClient } from '../../lib/supabase/requestClient.js';
import { HttpError } from '../../middleware/errorHandler.js';

export interface LiveKitConfigInput {
  name: string;
  url: string;
  apiKey: string;
  apiSecret: string;
}

function assertValidInput(input: Partial<LiveKitConfigInput>) {
  if (input.name !== undefined && !input.name.trim()) {
    throw new HttpError(422, 'VALIDATION_ERROR', '"name" is required.');
  }
  if (input.url !== undefined && !/^wss?:\/\//.test(input.url)) {
    throw new HttpError(422, 'VALIDATION_ERROR', '"url" must be a ws:// or wss:// LiveKit server URL.');
  }
  if (input.apiKey !== undefined && !input.apiKey.trim()) {
    throw new HttpError(422, 'VALIDATION_ERROR', '"apiKey" is required.');
  }
  if (input.apiSecret !== undefined && !input.apiSecret.trim()) {
    throw new HttpError(422, 'VALIDATION_ERROR', '"apiSecret" is required.');
  }
}

function toDto(row: { id: string; name: string; url: string; api_key: string; is_default: boolean }) {
  // API secret is intentionally never returned once stored — write-only from the client's
  // perspective, same posture as the translator password flow elsewhere in this project.
  return { id: row.id, name: row.name, url: row.url, apiKey: row.api_key, isDefault: row.is_default };
}

export async function list(accessToken: string) {
  const db = createRequestClient(accessToken);
  const { data, error } = await db
    .from('livekit_configs')
    .select('id, name, url, api_key, is_default')
    .order('created_at', { ascending: true });
  if (error) throw new HttpError(500, 'INTERNAL_ERROR', error.message);
  return { configs: (data ?? []).map(toDto) };
}

export async function create(accessToken: string, input: LiveKitConfigInput) {
  assertValidInput(input);
  const db = createRequestClient(accessToken);

  const { count } = await db.from('livekit_configs').select('id', { count: 'exact', head: true });
  const isFirst = (count ?? 0) === 0;

  const { data, error } = await db
    .from('livekit_configs')
    .insert({ name: input.name, url: input.url, api_key: input.apiKey, api_secret: input.apiSecret, is_default: isFirst })
    .select('id, name, url, api_key, is_default')
    .single();
  if (error || !data) throw new HttpError(500, 'INTERNAL_ERROR', error?.message ?? 'Failed to create config.');
  return { config: toDto(data) };
}

export async function update(accessToken: string, id: string, input: Partial<LiveKitConfigInput>) {
  assertValidInput(input);
  const db = createRequestClient(accessToken);

  const patch: Record<string, string> = {};
  if (input.name !== undefined) patch.name = input.name;
  if (input.url !== undefined) patch.url = input.url;
  if (input.apiKey !== undefined) patch.api_key = input.apiKey;
  if (input.apiSecret !== undefined) patch.api_secret = input.apiSecret;

  const { data, error } = await db
    .from('livekit_configs')
    .update(patch)
    .eq('id', id)
    .select('id, name, url, api_key, is_default')
    .single();
  if (error || !data) throw new HttpError(404, 'NOT_FOUND', 'LiveKit configuration not found.');
  return { config: toDto(data) };
}

export async function setDefault(accessToken: string, id: string) {
  const db = createRequestClient(accessToken);
  const { data: target, error } = await db.from('livekit_configs').select('id').eq('id', id).single();
  if (error || !target) throw new HttpError(404, 'NOT_FOUND', 'LiveKit configuration not found.');

  // Unset the current default first — the partial unique index on is_default
  // only allows one true row at a time, so these must happen in sequence.
  await db.from('livekit_configs').update({ is_default: false }).eq('is_default', true);
  const { data, error: setError } = await db
    .from('livekit_configs')
    .update({ is_default: true })
    .eq('id', id)
    .select('id, name, url, api_key, is_default')
    .single();
  if (setError || !data) throw new HttpError(500, 'INTERNAL_ERROR', setError?.message ?? 'Failed to set default.');
  return { config: toDto(data) };
}

export async function remove(accessToken: string, id: string) {
  const db = createRequestClient(accessToken);
  const { data: target, error } = await db.from('livekit_configs').select('is_default').eq('id', id).single();
  if (error || !target) throw new HttpError(404, 'NOT_FOUND', 'LiveKit configuration not found.');
  if (target.is_default) {
    throw new HttpError(409, 'IS_DEFAULT', 'Set another configuration as default before deleting this one.');
  }

  const { error: deleteError } = await db.from('livekit_configs').delete().eq('id', id);
  if (deleteError) throw new HttpError(500, 'INTERNAL_ERROR', deleteError.message);
  return { deleted: true };
}
