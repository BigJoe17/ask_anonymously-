-- =============================================================================
-- Public answer permalinks also return the question the sender was answering
-- (messages.prompt: one of the recipient's own prompts, never sender data), so
-- the page and its link preview can show "I asked → they said → I answered".
-- The return columns change, so the function is dropped and recreated; the
-- rules are the same as before.
-- =============================================================================

drop function if exists public.get_public_answer(text, uuid);

create function public.get_public_answer(p_username text, p_reply_id uuid)
returns table (
  reply_id uuid,
  prompt text,
  question text,
  answer text,
  answered_at timestamptz,
  username text,
  display_name text,
  avatar_url text
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, m.prompt, m.content, r.content, r.created_at, p.username,
         coalesce(nullif(p.display_name, ''), p.username), p.avatar_url
    from public.profiles p
    join public.messages m on m.recipient_id = p.id
    join public.replies r on r.message_id = m.id
   where p.username = lower(p_username)
     and r.id = p_reply_id
     and p.show_answers
     and r.is_public
   limit 1;
$$;

revoke execute on function public.get_public_answer(text, uuid) from public;
grant execute on function public.get_public_answer(text, uuid) to anon, authenticated;
