-- Questions a user pins to their main link. Visitors pick one to answer (or
-- write their own message). Ids refer to the prompt catalogue in the app
-- (src/lib/prompts.ts); the app validates them, the database bounds them.

alter table public.profiles
  add column featured_prompts text[] not null default '{}';

alter table public.profiles
  add constraint profiles_featured_prompts_max check (cardinality(featured_prompts) <= 6),
  add constraint profiles_featured_prompts_format check (
    array_to_string(featured_prompts, ',') ~ '^([a-z0-9-]{1,64}(,[a-z0-9-]{1,64})*)?$'
  );

-- Profiles are already publicly readable; owners may now set this column too.
grant update (featured_prompts) on public.profiles to authenticated;
