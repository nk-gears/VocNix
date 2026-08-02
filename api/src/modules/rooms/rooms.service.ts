import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { env } from '../../config/env.js';
import { createRequestClient } from '../../lib/supabase/requestClient.js';
import { HttpError } from '../../middleware/errorHandler.js';

// Same generation approach 004-event-management uses for initial room creation
// (research.md #2/#3) — extracted here for reuse on regenerate/reset.
export function generateAudienceLinkToken(): string {
  return randomBytes(24).toString('base64url');
}

export function generateTranslatorPassword(): string {
  return randomBytes(9).toString('base64url');
}

function translatorLinkUrl(token: string): string {
  return `${env.webOrigin}/t/${token}`;
}

function audienceLinkUrl(token: string, languageCode: string): string {
  return `${env.webOrigin}/l/${token}?lang=${languageCode}`;
}

async function resolveRoom(db: ReturnType<typeof createRequestClient>, roomId: string) {
  const { data: room, error } = await db
    .from('event_languages')
    .select('id, event_id, language_code, translator_link_token, audience_link_token, status')
    .eq('id', roomId)
    .single();
  if (error || !room) throw new HttpError(404, 'NOT_FOUND', 'Room not found.');
  return room;
}

export async function list(accessToken: string, eventId: string) {
  const db = createRequestClient(accessToken);

  const { data: event, error: eventError } = await db.from('events').select('id').eq('id', eventId).single();
  if (eventError || !event) throw new HttpError(404, 'NOT_FOUND', 'Event not found.');

  const { data: rooms, error } = await db
    .from('event_languages')
    .select('id, language_code, translator_link_token, audience_link_token, status')
    .eq('event_id', eventId);
  if (error) throw new HttpError(500, 'INTERNAL_ERROR', error.message);

  const roomIds = (rooms ?? []).map((r) => r.id);
  const translatorsByRoom = new Map<string, { name: string; email: string }>();
  if (roomIds.length > 0) {
    const { data: assignments } = await db
      .from('translator_assignments')
      .select('event_language_id, translators (name, email)')
      .in('event_language_id', roomIds);
    for (const row of assignments ?? []) {
      const translator = row.translators as unknown as { name: string; email: string } | null;
      if (translator) translatorsByRoom.set(row.event_language_id, translator);
    }
  }

  return {
    rooms: (rooms ?? []).map((r) => ({
      id: r.id,
      languageCode: r.language_code,
      status: r.status,
      translatorLink: translatorLinkUrl(r.translator_link_token),
      audienceLink: audienceLinkUrl(r.audience_link_token, r.language_code),
      translator: translatorsByRoom.get(r.id) ?? null,
    })),
  };
}

export async function regenerateAudienceLink(accessToken: string, roomId: string) {
  const db = createRequestClient(accessToken);
  const room = await resolveRoom(db, roomId);

  const newToken = generateAudienceLinkToken();
  const { error } = await db.from('event_languages').update({ audience_link_token: newToken }).eq('id', room.id);
  if (error) throw new HttpError(500, 'INTERNAL_ERROR', error.message);

  return { room: { id: room.id, audienceLink: audienceLinkUrl(newToken, room.language_code) } };
}

export async function resetTranslatorPassword(accessToken: string, roomId: string) {
  const db = createRequestClient(accessToken);
  const room = await resolveRoom(db, roomId);

  const newPassword = generateTranslatorPassword();
  const passwordHash = await bcrypt.hash(newPassword, 10);

  const { error } = await db.from('event_languages').update({ translator_password_hash: passwordHash }).eq('id', room.id);
  if (error) throw new HttpError(500, 'INTERNAL_ERROR', error.message);

  return {
    room: { id: room.id, translatorLink: translatorLinkUrl(room.translator_link_token) },
    translatorPassword: newPassword,
  };
}

export interface AssignTranslatorInput {
  name: string;
  email: string;
}

export async function assignTranslator(accessToken: string, roomId: string, input: AssignTranslatorInput) {
  if (!input.name?.trim()) throw new HttpError(422, 'VALIDATION_ERROR', '"name" is required.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email ?? '')) {
    throw new HttpError(422, 'VALIDATION_ERROR', '"email" must be a valid email address.');
  }

  const db = createRequestClient(accessToken);
  const room = await resolveRoom(db, roomId);

  const { data: event, error: eventError } = await db.from('events').select('organization_id').eq('id', room.event_id).single();
  if (eventError || !event) throw new HttpError(404, 'NOT_FOUND', 'Event not found.');

  const { data: existingTranslator } = await db
    .from('translators')
    .select('id, name, email')
    .eq('organization_id', event.organization_id)
    .eq('email', input.email)
    .maybeSingle();

  let translator = existingTranslator;
  if (!translator) {
    const { data: created, error: createError } = await db
      .from('translators')
      .insert({ organization_id: event.organization_id, name: input.name, email: input.email })
      .select('id, name, email')
      .single();
    if (createError || !created) throw new HttpError(500, 'INTERNAL_ERROR', createError?.message ?? 'Failed to create translator.');
    translator = created;
  }

  const { data: priorAssignment } = await db
    .from('translator_assignments')
    .select('id')
    .eq('event_language_id', room.id)
    .maybeSingle();

  await db.from('translator_assignments').delete().eq('event_language_id', room.id);
  const { error: assignError } = await db
    .from('translator_assignments')
    .insert({ event_language_id: room.id, translator_id: translator.id });
  if (assignError) throw new HttpError(500, 'INTERNAL_ERROR', assignError.message);

  // Only reveal a fresh password if THIS ROOM has never had an assignment before (i.e. its
  // password has never been surfaced via this flow) — 004 never reveals the initial password
  // (research.md #4), so a room's first assignment is exactly the first legitimate reveal. A
  // room being re-assigned keeps its existing password rather than silently rotating one
  // already shared with the previous translator; use "Reset password" for that explicitly.
  let translatorPassword: string | undefined;
  if (!priorAssignment) {
    const newPassword = generateTranslatorPassword();
    const passwordHash = await bcrypt.hash(newPassword, 10);
    await db.from('event_languages').update({ translator_password_hash: passwordHash }).eq('id', room.id);
    translatorPassword = newPassword;
  }

  return {
    room: { id: room.id },
    translator: { name: translator.name, email: translator.email },
    invite: {
      translatorLink: translatorLinkUrl(room.translator_link_token),
      ...(translatorPassword ? { translatorPassword } : {}),
    },
  };
}
