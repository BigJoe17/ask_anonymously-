-- Inbox engagement: archive, reactions, prompts and safety flags.
-- Everything extends the existing messages table; campaign and prompt replies
-- are ordinary messages, so there is still exactly one messaging system.

alter table public.messages
  -- Set when the recipient archives the message; null means it's in the inbox.
  add column archived_at timestamptz,
  -- The recipient's own reaction. Only the recipient can see or set it.
  add column reaction text,
  -- The prompt the sender was answering, copied from the server-side catalogue
  -- (never sent by clients as free text).
  add column prompt_id text,
  add column prompt text,
  -- Set by the server when automatic checks think the text may be abusive.
  -- The recipient sees it hidden behind a warning; nothing is deleted.
  add column is_flagged boolean not null default false;

alter table public.messages
  add constraint messages_reaction check (reaction is null or reaction in ('love', 'laugh', 'wow', 'sad', 'fire', 'eyes')),
  add constraint messages_prompt_id_format check (prompt_id is null or prompt_id ~ '^[a-z0-9-]{1,64}$'),
  add constraint messages_prompt_length check (prompt is null or char_length(prompt) <= 200),
  add constraint messages_prompt_pair check ((prompt_id is null) = (prompt is null));

create index messages_recipient_archived_idx on public.messages (recipient_id, created_at desc) where archived_at is null;

-- Recipients may archive and react to their own messages (the existing
-- "Recipients update their messages" policy limits rows to their inbox).
-- Prompt and flag columns stay server-only.
grant update (archived_at, reaction) on public.messages to authenticated;

-- submit_message gains the prompt and the server's abuse flag. The old
-- signature is dropped so there is only one way to create a message.
drop function public.submit_message(uuid, text, text, uuid, text, text, text[]);

create function public.submit_message(
  p_recipient_id uuid,
  p_content text,
  p_sender_mode text,
  p_sender_id uuid,
  p_ip_hash text,
  p_content_hash text,
  p_block_identifiers text[],
  p_prompt_id text default null,
  p_prompt text default null,
  p_flagged boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles;
  v_message_id uuid;
begin
  select * into v_profile from public.profiles where id = p_recipient_id;
  if not found then
    raise exception 'recipient_not_found' using errcode = 'P0002';
  end if;

  if p_sender_mode not in ('anonymous', 'identified') then
    raise exception 'invalid_sender_mode' using errcode = 'P0001';
  end if;
  if p_sender_mode = 'identified' and p_sender_id is null then
    raise exception 'sender_required' using errcode = 'P0001';
  end if;
  if p_sender_mode = 'anonymous' and p_sender_id is not null then
    raise exception 'anonymous_with_sender' using errcode = 'P0001';
  end if;
  if p_sender_id = p_recipient_id then
    raise exception 'self_message' using errcode = 'P0001';
  end if;

  if not v_profile.accepting_messages then
    raise exception 'recipient_paused' using errcode = 'P0001';
  end if;
  if p_sender_mode = 'anonymous' and not v_profile.allow_anonymous then
    raise exception 'anonymous_disabled' using errcode = 'P0001';
  end if;
  if p_sender_mode = 'identified' and not v_profile.allow_identified then
    raise exception 'identified_disabled' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.blocks
     where blocker_id = p_recipient_id
       and blocked_identifier = any (coalesce(p_block_identifiers, array[]::text[]))
  ) then
    return null;
  end if;

  if p_ip_hash is not null and exists (
    select 1 from public.message_sender_meta
     where recipient_id = p_recipient_id
       and ip_hash = p_ip_hash
       and content_hash = p_content_hash
       and created_at > now() - interval '10 minutes'
  ) then
    raise exception 'duplicate_message' using errcode = 'P0001';
  end if;

  insert into public.messages (recipient_id, sender_id, content, sender_mode, prompt_id, prompt, is_flagged)
  values (p_recipient_id, p_sender_id, btrim(p_content), p_sender_mode, p_prompt_id, p_prompt, coalesce(p_flagged, false))
  returning id into v_message_id;

  insert into public.message_sender_meta (message_id, recipient_id, ip_hash, content_hash)
  values (v_message_id, p_recipient_id, p_ip_hash, p_content_hash);

  insert into public.notifications (user_id, message_id, type)
  values (p_recipient_id, v_message_id, 'new_message');

  return v_message_id;
end;
$$;

revoke execute on function public.submit_message(uuid, text, text, uuid, text, text, text[], text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.submit_message(uuid, text, text, uuid, text, text, text[], text, text, boolean)
  to service_role;
