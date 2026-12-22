-- Answers are no longer listed on public profiles. A visitor who opens someone's
-- link to send a message must not see what other people asked them.
--
-- 1. Nobody outside the database can list a user's answers any more. The
--    function stays (nothing calls it) but only the owner role can execute it.
-- 2. New replies are private unless the owner allows a shareable link. A shared
--    answer still opens through get_public_answer(username, reply_id), which
--    needs the reply's unguessable id.

revoke execute on function public.get_public_answers(text, integer) from public, anon, authenticated;

alter table public.replies alter column is_public set default false;
