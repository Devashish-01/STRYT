-- SEC-05 regression & exploit proof (safe: always rolls back)
begin;

do $$
declare
  v_u1 text;
  v_u2 text;
  v_u3 text;
  v_conv_id text := 'cv_sec05_' || extract(epoch from clock_timestamp())::bigint::text;
  v_pa text;
  v_pb text;
begin
  select id into v_u1 from public.users order by created_at asc limit 1;
  select id into v_u2 from public.users where id <> v_u1 order by created_at asc limit 1;
  select id into v_u3 from public.users where id not in (v_u1, v_u2) order by created_at asc limit 1;
  if v_u1 is null or v_u2 is null or v_u3 is null then
    raise notice 'SEC-05 skipped: need 3 users';
    return;
  end if;

  v_pa := least(v_u1, v_u2);
  v_pb := greatest(v_u1, v_u2);
  insert into public.conversations (id, participant_a, participant_b)
  values (v_conv_id, v_pa, v_pb);

  perform set_config('request.jwt.claims', json_build_object('sub', v_pa, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- Swapping participant_b to a third user must fail
  begin
    update public.conversations set participant_b = v_u3 where id = v_conv_id;
    raise exception 'SEC-05 FAIL: participant_b swap succeeded';
  exception when sqlstate '42501' then
    null;
  end;

  -- Normal read receipt / preview update must continue working
  update public.conversations set has_unread_a = false, last_read_at_a = now() where id = v_conv_id;
  if not found then
    raise exception 'SEC-05 FAIL: legitimate read receipt update blocked';
  end if;

  raise notice 'SEC-05 PASS';
end $$;

rollback;
