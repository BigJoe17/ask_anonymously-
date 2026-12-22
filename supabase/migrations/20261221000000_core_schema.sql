-- =============================================================================
-- ASKLY core schema
--
-- Security model (summary):
--   * Every table has RLS enabled. Supabase grants broad default privileges to
--     the `anon` and `authenticated` roles, so each table first revokes them and
--     then grants back only what the policies are written for.
--   * Messages are never inserted directly by clients. The Next.js server
--     validates the request (Zod, rate limits, CAPTCHA, spam checks) and calls
--     `submit_message`, which is executable by `service_role` only.
--   * Abuse-prevention metadata (salted IP hashes) lives in
--     `message_sender_meta`, which no client role can read, and is purged after
--     30 days.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------

create or replace function public.is_reserved_username(p_username text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select lower(p_username) = any (array[
    'admin', 'administrator', 'api', 'app', 'askly', 'auth', 'dashboard',
    'help', 'inbox', 'login', 'logout', 'me', 'moderation', 'moderator',
    'null', 'privacy', 'root', 'settings', 'signup', 'support', 'system',
    'terms', 'u', 'undefined', 'user', 'www'
  ]);
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- profiles
-- -----------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  display_name text not null default '',
  bio text not null default '',
  avatar_url text,
  -- Privacy preferences
  accepting_messages boolean not null default true,
  allow_anonymous boolean not null default true,
  allow_identified boolean not null default true,
  show_answers boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint profiles_username_format check (username ~ '^[a-z0-9_]{3,20}$'),
  constraint profiles_username_not_reserved check (not public.is_reserved_username(username)),
  constraint profiles_display_name_length check (char_length(display_name) <= 50),
  constraint profiles_bio_length check (char_length(bio) <= 160),
  -- Avatars may only point into the owner's own folder of the `avatars` bucket.
  constraint profiles_avatar_url_owned check (
    avatar_url is null
    or (
      char_length(avatar_url) <= 500
      and avatar_url like 'http%'
      and strpos(avatar_url, '/storage/v1/object/public/avatars/' || id::text || '/') > 0
    )
  )
);

create unique index profiles_username_key on public.profiles (username);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

comment on table public.profiles is
  'Public profile data only. Never store email addresses or other private account data here: every column is readable by anyone.';

-- Create a profile whenever a new auth user signs up. The requested username
-- comes from sign-up metadata; if it is invalid or taken, a safe fallback is
-- generated that the user can change later in Settings.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_requested text := lower(btrim(coalesce(new.raw_user_meta_data ->> 'username', '')));
  v_display text := left(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 50);
  v_fallback text := 'user_' || substr(replace(new.id::text, '-', ''), 1, 12);
  v_username text := v_fallback;
begin
  if v_requested ~ '^[a-z0-9_]{3,20}$'
     and not public.is_reserved_username(v_requested)
     and not exists (select 1 from public.profiles where username = v_requested) then
    v_username := v_requested;
  end if;

  begin
    insert into public.profiles (id, username, display_name)
    values (new.id, v_username, coalesce(nullif(v_display, ''), v_username));
  exception when unique_violation then
    -- Lost a race for the requested username: fall back instead of failing sign-up.
    insert into public.profiles (id, username, display_name)
    values (new.id, v_fallback, coalesce(nullif(v_display, ''), v_fallback));
  end;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- moderators
-- -----------------------------------------------------------------------------

create table public.moderators (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

comment on table public.moderators is
  'Users allowed to review reports. Managed manually with SQL by the project owner.';

create or replace function public.is_moderator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.moderators where user_id = (select auth.uid())
  );
$$;

-- -----------------------------------------------------------------------------
-- messages
-- -----------------------------------------------------------------------------

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  -- Null for anonymous messages. Also set to null if an identified sender
  -- deletes their account.
  sender_id uuid references public.profiles (id) on delete set null,
  content text not null,
  sender_mode text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now(),

  constraint messages_content_length check (char_length(btrim(content)) between 1 and 500),
  constraint messages_sender_mode check (sender_mode in ('anonymous', 'identified')),
  constraint messages_anonymous_has_no_sender check (sender_mode = 'identified' or sender_id is null),
  constraint messages_not_to_self check (sender_id is null or sender_id <> recipient_id)
);

create index messages_recipient_created_idx on public.messages (recipient_id, created_at desc);
create index messages_recipient_unread_idx on public.messages (recipient_id) where not is_read;
create index messages_sender_idx on public.messages (sender_id) where sender_id is not null;

-- -----------------------------------------------------------------------------
-- message_sender_meta (restricted abuse-prevention metadata)
-- -----------------------------------------------------------------------------

create table public.message_sender_meta (
  id uuid primary key default gen_random_uuid(),
  message_id uuid unique references public.messages (id) on delete set null,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  -- HMAC of the sender's IP address with a server-side secret. Raw IPs are never stored.
  ip_hash text,
  -- Hash of normalised message content, for duplicate detection.
  content_hash text not null,
  created_at timestamptz not null default now()
);

create index message_sender_meta_dupe_idx
  on public.message_sender_meta (recipient_id, ip_hash, content_hash, created_at desc);
create index message_sender_meta_created_idx on public.message_sender_meta (created_at);

comment on table public.message_sender_meta is
  'Server-only abuse-prevention data. Not readable by any client role. Purged after 30 days by purge_expired_abuse_metadata().';

-- -----------------------------------------------------------------------------
-- replies
-- -----------------------------------------------------------------------------

create table public.replies (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null unique references public.messages (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  content text not null,
  -- When true (and the profile has show_answers on), the question and answer
  -- appear on the recipient's public profile. Sender identity is never shown.
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint replies_content_length check (char_length(btrim(content)) between 1 and 500)
);

create index replies_user_idx on public.replies (user_id, created_at desc);

create trigger replies_set_updated_at
  before update on public.replies
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- reports
-- -----------------------------------------------------------------------------

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  message_id uuid references public.messages (id) on delete set null,
  reporter_id uuid references public.profiles (id) on delete set null,
  reason text not null,
  details text not null default '',
  -- Snapshot so moderators can still review after the recipient deletes the message.
  -- Filled in by a trigger; clients cannot supply it.
  message_content text not null default '',
  message_sender_mode text,
  message_sender_id uuid references public.profiles (id) on delete set null,
  status text not null default 'pending',
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),

  constraint reports_reason check (reason in ('spam', 'harassment', 'hate', 'threat', 'self_harm', 'sexual', 'other')),
  constraint reports_details_length check (char_length(details) <= 500),
  constraint reports_status check (status in ('pending', 'reviewing', 'actioned', 'dismissed')),
  constraint reports_unique_per_reporter unique (message_id, reporter_id)
);

create index reports_status_created_idx on public.reports (status, created_at desc);
create index reports_reporter_idx on public.reports (reporter_id);

create or replace function public.reports_fill_snapshot()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_message public.messages;
begin
  select * into v_message from public.messages where id = new.message_id;
  if not found then
    raise exception 'message_not_found' using errcode = 'P0002';
  end if;

  new.message_content := v_message.content;
  new.message_sender_mode := v_message.sender_mode;
  new.message_sender_id := v_message.sender_id;
  new.status := 'pending';
  new.reviewed_by := null;
  new.reviewed_at := null;
  return new;
end;
$$;

create trigger reports_fill_snapshot
  before insert on public.reports
  for each row execute function public.reports_fill_snapshot();

-- -----------------------------------------------------------------------------
-- blocks
-- -----------------------------------------------------------------------------

create table public.blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  -- 'user:<uuid>' for identified senders, or 'anon:<hash>' derived from the
  -- sender's salted IP hash and the blocker's id. Not readable by clients.
  blocked_identifier text not null,
  blocked_user_id uuid references public.profiles (id) on delete cascade,
  -- Short, human-readable reminder shown in Settings (e.g. a message excerpt).
  label text not null default '',
  created_at timestamptz not null default now(),

  constraint blocks_identifier_format check (blocked_identifier ~ '^(user|anon):[A-Za-z0-9_-]{1,128}$'),
  constraint blocks_label_length check (char_length(label) <= 120),
  constraint blocks_not_self check (blocked_user_id is null or blocked_user_id <> blocker_id),
  constraint blocks_unique unique (blocker_id, blocked_identifier)
);

-- -----------------------------------------------------------------------------
-- notifications
-- -----------------------------------------------------------------------------

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  message_id uuid references public.messages (id) on delete cascade,
  type text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now(),

  constraint notifications_type check (type in ('new_message', 'report_reviewed'))
);

create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index notifications_user_unread_idx on public.notifications (user_id) where not is_read;

-- Reading a message also clears its notification.
create or replace function public.sync_notification_read()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_read and not old.is_read then
    update public.notifications
       set is_read = true
     where message_id = new.id and user_id = new.recipient_id and not is_read;
  end if;
  return new;
end;
$$;

create trigger messages_sync_notification_read
  after update of is_read on public.messages
  for each row execute function public.sync_notification_read();

-- -----------------------------------------------------------------------------
-- rate_limits (fixed-window counters, server-only)
-- -----------------------------------------------------------------------------

create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (key, window_start)
);

create index rate_limits_window_idx on public.rate_limits (window_start);

-- Records one hit and returns true while the caller is within its limit.
-- Keys are hashed by the application before they reach the database.
create or replace function public.rate_limit_hit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window timestamptz;
  v_hits integer;
begin
  if p_limit < 1 or p_window_seconds < 1 then
    raise exception 'invalid rate limit parameters';
  end if;

  v_window := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);

  insert into public.rate_limits as r (key, window_start, hits)
  values (p_key, v_window, 1)
  on conflict (key, window_start) do update set hits = r.hits + 1
  returning r.hits into v_hits;

  return v_hits <= p_limit;
end;
$$;

-- -----------------------------------------------------------------------------
-- submit_message: the only path by which messages are created
-- -----------------------------------------------------------------------------

-- Returns the new message id, or null when the message was silently dropped
-- because the recipient has blocked the sender (so senders cannot detect a block).
create or replace function public.submit_message(
  p_recipient_id uuid,
  p_content text,
  p_sender_mode text,
  p_sender_id uuid,
  p_ip_hash text,
  p_content_hash text,
  p_block_identifiers text[]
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

  insert into public.messages (recipient_id, sender_id, content, sender_mode)
  values (p_recipient_id, p_sender_id, btrim(p_content), p_sender_mode)
  returning id into v_message_id;

  insert into public.message_sender_meta (message_id, recipient_id, ip_hash, content_hash)
  values (v_message_id, p_recipient_id, p_ip_hash, p_content_hash);

  insert into public.notifications (user_id, message_id, type)
  values (p_recipient_id, v_message_id, 'new_message');

  return v_message_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Public answers (question + answer only; never sender identity)
-- -----------------------------------------------------------------------------

create or replace function public.get_public_answers(p_username text, p_limit integer default 20)
returns table (reply_id uuid, question text, answer text, answered_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, m.content, r.content, r.created_at
    from public.profiles p
    join public.messages m on m.recipient_id = p.id
    join public.replies r on r.message_id = m.id
   where p.username = lower(p_username)
     and p.show_answers
     and r.is_public
   order by r.created_at desc
   limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

-- -----------------------------------------------------------------------------
-- Retention
-- -----------------------------------------------------------------------------

create or replace function public.purge_expired_abuse_metadata()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.message_sender_meta where created_at < now() - interval '30 days';
  delete from public.rate_limits where window_start < now() - interval '2 days';
end;
$$;

-- Schedule daily purging when pg_cron is enabled (Dashboard → Database → Extensions).
-- The app also purges opportunistically, so retention holds even without pg_cron.
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('askly-purge-abuse-metadata', '17 3 * * *', 'select public.purge_expired_abuse_metadata()');
  end if;
end;
$$;

-- =============================================================================
-- Privileges
-- =============================================================================

revoke all on public.profiles, public.moderators, public.messages, public.message_sender_meta,
  public.replies, public.reports, public.blocks, public.notifications, public.rate_limits
  from anon, authenticated;

-- profiles: public read; owners may update their editable columns.
grant select on public.profiles to anon, authenticated;
grant update (username, display_name, bio, avatar_url, accepting_messages, allow_anonymous,
  allow_identified, show_answers) on public.profiles to authenticated;

-- moderators: a user can see whether they are a moderator.
grant select on public.moderators to authenticated;

-- messages: recipients read, mark read and delete. No client inserts.
grant select, delete on public.messages to authenticated;
grant update (is_read) on public.messages to authenticated;

-- replies
grant select, insert, delete on public.replies to authenticated;
grant update (content, is_public) on public.replies to authenticated;

-- reports
grant select on public.reports to authenticated;
grant insert (message_id, reporter_id, reason, details) on public.reports to authenticated;
grant update (status, reviewed_by, reviewed_at) on public.reports to authenticated;

-- blocks: owners list and remove; the identifier column stays hidden.
-- Blocks are created by the server, which derives the identifier.
grant select (id, blocker_id, blocked_user_id, label, created_at) on public.blocks to authenticated;
grant delete on public.blocks to authenticated;

-- notifications
grant select, delete on public.notifications to authenticated;
grant update (is_read) on public.notifications to authenticated;

-- message_sender_meta, rate_limits: no client access at all.

-- Functions: lock down, then open only what clients need.
revoke execute on function public.submit_message(uuid, text, text, uuid, text, text, text[]) from public, anon, authenticated;
revoke execute on function public.rate_limit_hit(text, integer, integer) from public, anon, authenticated;
revoke execute on function public.purge_expired_abuse_metadata() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.reports_fill_snapshot() from public, anon, authenticated;
revoke execute on function public.sync_notification_read() from public, anon, authenticated;

grant execute on function public.submit_message(uuid, text, text, uuid, text, text, text[]) to service_role;
grant execute on function public.rate_limit_hit(text, integer, integer) to service_role;
grant execute on function public.purge_expired_abuse_metadata() to service_role;
grant execute on function public.get_public_answers(text, integer) to anon, authenticated;
grant execute on function public.is_moderator() to authenticated;

-- =============================================================================
-- Row Level Security
-- =============================================================================

alter table public.profiles enable row level security;
alter table public.moderators enable row level security;
alter table public.messages enable row level security;
alter table public.message_sender_meta enable row level security;
alter table public.replies enable row level security;
alter table public.reports enable row level security;
alter table public.blocks enable row level security;
alter table public.notifications enable row level security;
alter table public.rate_limits enable row level security;

-- profiles ---------------------------------------------------------------------
create policy "Profiles are publicly readable"
  on public.profiles for select
  to anon, authenticated
  using (true);

create policy "Users update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- moderators -------------------------------------------------------------------
create policy "Users can see their own moderator status"
  on public.moderators for select
  to authenticated
  using (user_id = (select auth.uid()));

-- messages ---------------------------------------------------------------------
create policy "Recipients read their messages"
  on public.messages for select
  to authenticated
  using (recipient_id = (select auth.uid()));

create policy "Recipients update their messages"
  on public.messages for update
  to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));

create policy "Recipients delete their messages"
  on public.messages for delete
  to authenticated
  using (recipient_id = (select auth.uid()));

-- message_sender_meta: RLS on with no policies = no client access.
-- rate_limits:        RLS on with no policies = no client access.

-- replies ----------------------------------------------------------------------
create policy "Recipients read replies to their messages"
  on public.replies for select
  to authenticated
  using (
    exists (
      select 1 from public.messages m
       where m.id = message_id and m.recipient_id = (select auth.uid())
    )
  );

create policy "Recipients reply to their own messages"
  on public.replies for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.messages m
       where m.id = message_id and m.recipient_id = (select auth.uid())
    )
  );

create policy "Recipients edit their replies"
  on public.replies for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Recipients delete their replies"
  on public.replies for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- reports ----------------------------------------------------------------------
create policy "Recipients report messages they received"
  on public.reports for insert
  to authenticated
  with check (
    reporter_id = (select auth.uid())
    and exists (
      select 1 from public.messages m
       where m.id = message_id and m.recipient_id = (select auth.uid())
    )
  );

create policy "Reporters see their reports; moderators see all"
  on public.reports for select
  to authenticated
  using (reporter_id = (select auth.uid()) or (select public.is_moderator()));

create policy "Moderators review reports"
  on public.reports for update
  to authenticated
  using ((select public.is_moderator()))
  with check ((select public.is_moderator()));

-- blocks -----------------------------------------------------------------------
create policy "Users see their blocks"
  on public.blocks for select
  to authenticated
  using (blocker_id = (select auth.uid()));

create policy "Users remove their blocks"
  on public.blocks for delete
  to authenticated
  using (blocker_id = (select auth.uid()));

-- notifications ----------------------------------------------------------------
create policy "Users read their notifications"
  on public.notifications for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "Users update their notifications"
  on public.notifications for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users delete their notifications"
  on public.notifications for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- =============================================================================
-- Realtime: postgres_changes respects the SELECT policies above, so a client
-- only receives events for rows it could read anyway.
-- =============================================================================

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages, public.notifications;
  end if;
end;
$$;
