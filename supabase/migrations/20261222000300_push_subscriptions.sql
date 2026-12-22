-- Web Push subscriptions: one row per browser/device that asked to be told
-- about new messages. Server-only: the app reads and writes them with the
-- service role after verifying the session, so clients get no privileges and
-- RLS has no policies (deny all).

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- The push service URL. Unique per browser install, so re-subscribing the
  -- same browser (even as another account) replaces the row instead of duplicating.
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_success_at timestamptz,

  constraint push_subscriptions_endpoint_https check (endpoint like 'https://%'),
  constraint push_subscriptions_endpoint_length check (char_length(endpoint) <= 1024),
  constraint push_subscriptions_keys_length check (char_length(p256dh) <= 256 and char_length(auth) <= 64)
);

create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

revoke all on public.push_subscriptions from anon, authenticated;
alter table public.push_subscriptions enable row level security;
