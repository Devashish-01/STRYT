-- Rolled-back verification for SEC-32:
-- Proves spreading 10 bad password attempts across distinct attacker accounts locks the login_id globally.
begin;
do $$
declare
  v_sess uuid;
  v_uid text;
  v_res record;
begin
  for i in 1..4 loop
    v_uid := '00000000-0000-0000-0000-0000000032' || lpad(i::text, 2, '0');
    v_sess := ('00000000-0000-0000-0001-0000000032' || lpad(i::text, 2, '0'))::uuid;
    insert into auth.users (id, email) values (v_uid::uuid, 'sec32_' || i || '@example.invalid') on conflict (id) do nothing;
    insert into public.users (id, name, phone) values (v_uid, 'Attacker' || i, '+9199000032' || lpad(i::text, 2, '0')) on conflict (id) do nothing;
    insert into auth.sessions (id, user_id) values (v_sess, v_uid::uuid) on conflict (id) do nothing;
  end loop;

  reset role;
  set local role authenticated;
  -- 3 accounts x 3 failures + 4th account 1 failure = 10 global failures on one login_id
  for a in 1..3 loop
    v_uid := '00000000-0000-0000-0000-00000000320' || a::text;
    v_sess := ('00000000-0000-0000-0001-00000000320' || a::text)::uuid;
    perform set_config('request.jwt.claims', json_build_object('sub', v_uid, 'session_id', v_sess::text, 'role', 'authenticated')::text, true);
    for g in 1..3 loop
      perform * from public.business_login_attempt('sec32_target_login', 'wrong_pw');
    end loop;
  end loop;

  v_uid := '00000000-0000-0000-0000-000000003204';
  v_sess := '00000000-0000-0000-0001-000000003204'::uuid;
  perform set_config('request.jwt.claims', json_build_object('sub', v_uid, 'session_id', v_sess::text, 'role', 'authenticated')::text, true);
  select * into v_res from public.business_login_attempt('sec32_target_login', 'wrong_pw') limit 1;
  if v_res.status is distinct from 'LOCKED' then
    raise exception 'SEC-32 FAIL: 10th global failure across accounts returned % instead of LOCKED', v_res.status;
  end if;

  select * into v_res from public.business_login_attempt('sec32_target_login', 'wrong_pw') limit 1;
  if v_res.status is distinct from 'LOCKED' then
    raise exception 'SEC-32 FAIL: subsequent attempt was not LOCKED';
  end if;
end $$;
rollback;
