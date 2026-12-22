-- =============================================================================
-- Backfill profiles for auth users created before the profile trigger existed
-- (for example, accounts that signed up before the migrations were applied).
-- Uses the same rules as handle_new_user(): the requested username if valid and
-- free, otherwise a generated fallback the user can change in Settings.
-- Safe to re-run: users who already have a profile are skipped.
-- =============================================================================

do $$
declare
  u record;
  v_requested text;
  v_display text;
  v_fallback text;
  v_username text;
begin
  for u in
    select au.id, au.raw_user_meta_data
      from auth.users au
     where not exists (select 1 from public.profiles p where p.id = au.id)
  loop
    v_requested := lower(btrim(coalesce(u.raw_user_meta_data ->> 'username', '')));
    v_display := left(btrim(coalesce(u.raw_user_meta_data ->> 'display_name', '')), 50);
    v_fallback := 'user_' || substr(replace(u.id::text, '-', ''), 1, 12);
    v_username := v_fallback;

    if v_requested ~ '^[a-z0-9_]{3,20}$'
       and not public.is_reserved_username(v_requested)
       and not exists (select 1 from public.profiles where username = v_requested) then
      v_username := v_requested;
    end if;

    insert into public.profiles (id, username, display_name)
    values (u.id, v_username, coalesce(nullif(v_display, ''), v_username));
  end loop;
end;
$$;
