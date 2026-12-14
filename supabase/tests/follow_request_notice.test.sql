-- Behaviour test for 20261214120000_follow_request_notice_names.sql. Run AFTER the migration.
-- Runs entirely inside one transaction that ends in an error, so nothing is saved.
-- Passing looks like:  ERROR: ALL_FOLLOW_NOTICE_CHECKS_PASSED
create or replace function pg_temp.as_user(p_uid text) returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_uid, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
end $f$;

create or replace function pg_temp.chk(p_ok boolean, p_msg text) returns void language plpgsql as $f$
begin
  if p_ok is not true then raise exception 'CHECK FAILED: %', p_msg; end if;
end $f$;

do $$
declare
  s text := substr(md5(random()::text), 1, 8);
  a text; b text; c text;
begin
  a := gen_random_uuid()::text; b := gen_random_uuid()::text; c := gen_random_uuid()::text;
  insert into public.users (id, name, alias, show_name_publicly, customer_enabled) values
    (a, 'Asha Rao', 'asha_' || s, false, true),
    (b, 'Bela Shah', null, false, true),
    (c, 'New user', null, true, true);
  -- Clear the auto-generated default alias so the null-alias fallback is exercised.
  update public.users set alias = null where id in (b, c);

  perform pg_temp.chk(private.person_label(a) = 'asha_' || s, 'an alias is shown without the real name');
  perform pg_temp.chk(private.person_label(b) = 'Bela', 'without an alias the first name is shown');
  perform pg_temp.chk(private.person_label(c) = 'STRYT Neighbor', 'the sign-up placeholder is never shown');

  perform pg_temp.as_user(a);
  set local role authenticated;
  perform pg_temp.chk(public.set_personal_follow(b, true) = 'REQUESTED', 'first tap requests');
  perform pg_temp.chk(public.set_personal_follow(b, true) = 'REQUESTED', 'second tap changes nothing');
  reset role;
  perform pg_temp.as_user(c);
  set local role authenticated;
  perform public.set_personal_follow(b, true);
  reset role;

  perform pg_temp.chk((select count(*) from public.notifications where user_id = b and metadata ? 'followRequesterId') = 2,
    'one notification per requester');
  perform pg_temp.chk(exists (select 1 from public.notifications where user_id = b and metadata->>'followRequesterId' = a
    and body = 'asha_' || s || ' wants to follow you.'), 'the notification names the requester');
  perform pg_temp.chk((select count(distinct body) from public.notifications where user_id = b and metadata ? 'followRequesterId') = 2,
    'two requests do not read the same');

  perform pg_temp.as_user(b);
  set local role authenticated;
  perform public.respond_to_follow_request(a, true);
  perform public.respond_to_follow_request(a, true);
  perform public.respond_to_follow_request(c, false);
  reset role;

  perform pg_temp.chk((select count(*) from public.follows where follower_user_id = a and target_id = b) = 1, 'accepted once');
  perform pg_temp.chk(not exists (select 1 from public.follows where follower_user_id = c and target_id = b), 'declined');
  perform pg_temp.chk(not exists (select 1 from public.notifications where user_id = b and metadata ? 'followRequesterId'),
    'answered requests leave no notification');
  raise exception 'ALL_FOLLOW_NOTICE_CHECKS_PASSED';
end $$;
