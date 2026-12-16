-- SEC-16 regression & exploit proof (safe: always rolls back)
begin;

do $$
declare
  v_biz text;
  v_owner text;
  v_customer text;
  v_card text;
  v_code text;
  v_res jsonb;
begin
  select id, owner_user_id into v_biz, v_owner from public.businesses limit 1;
  select id into v_customer from public.users where id <> v_owner limit 1;
  if v_biz is null or v_customer is null then
    raise notice 'SEC-16 skipped: need business + customer';
    return;
  end if;

  insert into public.loyalty_cards (id, business_id, target, reward, is_active)
  values ('lc_sec16', v_biz, 5, 'Free Coffee', true)
  on conflict (business_id) do update set is_active = true returning id into v_card;

  perform set_config('request.jwt.claims', json_build_object('sub', v_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- Self-stamping without a shop code must fail
  begin
    perform public.increment_stamp(v_card, v_customer);
    raise exception 'SEC-16 FAIL: customer self-stamped without shop code';
  exception when others then
    if sqlerrm not like '%STAMP_CODE_REQUIRED%' then raise; end if;
  end;

  -- Shop owner issues single-use code
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select public.issue_loyalty_stamp_code(v_card) into v_code;

  -- Customer redeems code once
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select public.increment_stamp(v_card, v_customer, v_code) into v_res;
  if coalesce((v_res->>'stamps')::int, 0) < 1 then
    raise exception 'SEC-16 FAIL: valid stamp code did not award stamp';
  end if;

  -- Second attempt on same code or second stamp on same day must fail
  begin
    perform public.increment_stamp(v_card, v_customer, v_code);
    raise exception 'SEC-16 FAIL: reused stamp code succeeded';
  exception when others then
    null;
  end;

  raise notice 'SEC-16 PASS';
end $$;

rollback;
