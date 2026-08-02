-- 004-event-management: atomic event + rooms creation (data-model.md).
-- Rooms are passed in pre-generated (tokens/password hash computed in
-- application code, see research.md #1) so this function is a pure,
-- transactional insert, not a security boundary of its own.
create or replace function create_event_with_rooms(
  p_organization_id uuid,
  p_created_by uuid,
  p_title text,
  p_starts_at timestamptz,
  p_location text,
  p_default_speaker_language text,
  p_only_assigned_translator_can_broadcast boolean,
  p_rooms jsonb -- [{ "languageCode": "ta", "translatorLinkToken": "...", "translatorPasswordHash": "...", "audienceLinkToken": "..." }, ...]
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_event events;
  v_room jsonb;
  v_language_count int := 0;
begin
  insert into events (
    organization_id, created_by, title, starts_at, location,
    default_speaker_language, only_assigned_translator_can_broadcast, status
  )
  values (
    p_organization_id, p_created_by, p_title, p_starts_at, p_location,
    p_default_speaker_language, p_only_assigned_translator_can_broadcast, 'upcoming'
  )
  returning * into v_event;

  for v_room in select * from jsonb_array_elements(p_rooms)
  loop
    insert into event_languages (
      event_id, language_code, translator_link_token, translator_password_hash, audience_link_token, status
    )
    values (
      v_event.id,
      v_room->>'languageCode',
      v_room->>'translatorLinkToken',
      v_room->>'translatorPasswordHash',
      v_room->>'audienceLinkToken',
      'inactive'
    );
    v_language_count := v_language_count + 1;
  end loop;

  return jsonb_build_object(
    'id', v_event.id,
    'title', v_event.title,
    'status', v_event.status,
    'languageCount', v_language_count
  );
end;
$$;
