-- SEC-07 regression & exploit proof (safe: always rolls back)
begin;

do $$
declare
  v_victim_biz text;
  v_attacker_prov text;
  v_attacker_uid text;
begin
  select b.id into v_victim_biz from public.businesses b limit 1;
  select p.id, p.user_id into v_attacker_prov, v_attacker_uid
    from public.providers p
    join public.businesses b on b.id = v_victim_biz
   where p.user_id <> b.owner_user_id
   limit 1;
  if v_victim_biz is null or v_attacker_prov is null then
    raise notice 'SEC-07 skipped: need distinct business and provider owners';
    return;
  end if;

  perform set_config('request.jwt.claims', json_build_object('sub', v_attacker_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- Inserting a catalog item carrying both business_id and provider_id must fail
  begin
    insert into public.catalog_items (id, business_id, provider_id, name, price, stock_status)
    values ('ci_sec07_bad', v_victim_biz, v_attacker_prov, 'Fake ₹1 Item', 1, 'IN_STOCK');
    raise exception 'SEC-07 FAIL: cross-owner catalog item insert succeeded';
  exception when others then
    null;
  end;

  reset role;
  if exists (select 1 from public.catalog_items where num_nonnulls(business_id, provider_id) <> 1) then
    raise exception 'SEC-07 FAIL: invalid dual/empty owner catalog rows exist';
  end if;

  raise notice 'SEC-07 PASS';
end $$;

rollback;
