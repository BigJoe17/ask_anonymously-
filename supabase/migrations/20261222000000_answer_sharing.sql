-- =============================================================================
-- Answer sharing: one public answer by id, for permalinks and link previews.
-- Same rules as get_public_answers: the reply must be public and the profile
-- must show answers. Sender identity is never returned.
-- =============================================================================

create or replace function public.get_public_answer(p_username text, p_reply_id uuid)
returns table (
  reply_id uuid,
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
  select r.id, m.content, r.content, r.created_at, p.username,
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
