-- pgTAP smoke tests against a real Supabase stack (`npm run test:db:supabase`).
-- The full RLS suite runs in-process with PGlite (tests/db); this file checks the
-- most important guarantees against genuine Supabase auth internals.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email, raw_user_meta_data, aud, role)
values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'alice@test.local', '{"username":"alice_t"}', 'authenticated', 'authenticated'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'bob@test.local', '{"username":"bob_t"}', 'authenticated', 'authenticated');

select is(
  (select username from public.profiles where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  'alice_t', 'sign-up trigger creates the profile'
);

select isnt(
  public.submit_message('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'hello alice', 'anonymous', null, 'iphash', 'h1', '{}'),
  null, 'service path inserts a message'
);

-- Anonymous visitor
set local role anon;
select throws_ok($$ select * from public.messages $$, '42501', null, 'anon cannot read any inbox');
select throws_ok(
  $$ select public.submit_message('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'x', 'anonymous', null, null, 'h', '{}') $$,
  '42501', null, 'anon cannot call submit_message directly'
);
reset role;

-- Bob (not the recipient)
set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}';
select is((select count(*)::int from public.messages), 0, 'other users see no messages');
select throws_ok($$ select * from public.message_sender_meta $$, '42501', null, 'abuse metadata is hidden');

-- Alice (the recipient)
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}';
select is((select count(*)::int from public.messages), 1, 'recipient sees her message');
reset role;

select * from finish();
rollback;
