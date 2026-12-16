-- SEC-09 regression & exploit proof (safe: always rolls back)
begin;

do $$
declare
  v_biz_id text;
  v_owner text;
  v_customer text;
  v_conv_id text := 'cv_sec09_' || extract(epoch from clock_timestamp())::bigint::text;
  v_msg_id text := 'msg_sec09_' || extract(epoch from clock_timestamp())::bigint::text;
  v_pa text;
  v_pb text;
  v_stored_name text;
begin
  select b.id, b.owner_user_id into v_biz_id, v_owner
    from public.businesses b where b.status = 'ACTIVE' limit 1;
  select u.id into v_customer from public.users u where u.id <> v_owner limit 1;
  if v_biz_id is null or v_customer is null then
    raise notice 'SEC-09 skipped: need active business + distinct customer';
    return;
  end if;

  v_pa := least(v_owner, v_customer);
  v_pb := greatest(v_owner, v_customer);
  insert into public.conversations (id, participant_a, participant_b, subject_type, subject_id, subject_owner_id)
  values (v_conv_id, v_pa, v_pb, 'business', v_biz_id, v_owner);

  perform set_config('request.jwt.claims', json_build_object('sub', v_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- Forging STRYT Support entity_name must fail
  begin
    insert into public.messages (id, conversation_id, sender_id, body, entity_name)
    values (v_msg_id || '_1', v_conv_id, v_customer, 'Pay fee', 'STRYT Support');
    raise exception 'SEC-09 FAIL: forged entity_name succeeded';
  exception when sqlstate '42501' then
    null;
  end;

  -- Forging external image tracker URL must fail
  begin
    insert into public.messages (id, conversation_id, sender_id, body, image_url)
    values (v_msg_id || '_2', v_conv_id, v_customer, 'hi', 'https://attacker.example/pixel.png');
    raise exception 'SEC-09 FAIL: external image_url succeeded';
  exception when sqlstate '42501' then
    null;
  end;

  -- Legitimate business owner reply stamps authentic business name even if client omits/alters it
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  set local role authenticated;

  insert into public.messages (id, conversation_id, sender_id, body, sender_role, entity_id, entity_name)
  values (v_msg_id || '_3', v_conv_id, v_owner, 'Hello customer', 'business_agent', v_biz_id, 'Spoofed Name')
  returning entity_name into v_stored_name;

  if v_stored_name is null or v_stored_name = 'Spoofed Name' then
    raise exception 'SEC-09 FAIL: server did not stamp authentic business name (got %)', v_stored_name;
  end if;

  raise notice 'SEC-09 PASS';
end $$;

rollback;
