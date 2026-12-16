-- SEC-06 regression & exploit proof (safe: always rolls back)
begin;

do $$
declare
  v_victim_biz text;
  v_victim_item text;
  v_attacker_prov text;
  v_customer text;
  v_stock_before integer;
  v_stock_after integer;
begin
  select ci.id, ci.business_id, coalesce(ci.quantity, 5)
    into v_victim_item, v_victim_biz, v_stock_before
    from public.catalog_items ci
    join public.businesses b on b.id = ci.business_id
   where ci.business_id is not null and b.status = 'ACTIVE'
   limit 1;

  select p.id into v_attacker_prov
    from public.providers p
   where p.status = 'ACTIVE' and coalesce(p.owner_enabled, true) and p.deleted_at is null
   limit 1;

  select id into v_customer from public.users limit 1;

  if v_victim_item is null or v_attacker_prov is null or v_customer is null then
    raise notice 'SEC-06 skipped: missing fixture catalog item, provider, or user';
    return;
  end if;

  set local session_replication_role = replica; -- fixture only: the reset guard is not under test
  update public.businesses set features_configured = false where id = v_victim_biz;
  set local session_replication_role = origin;
  set local session_replication_role = replica; -- fixture only: the reset guard is not under test
  update public.providers set features_configured = false where id = v_attacker_prov;
  set local session_replication_role = origin;
  delete from stryt_plans.members where id in (v_victim_biz, v_attacker_prov);
  update public.catalog_items set inventory_type = 'FINITE', quantity = 10, stock_status = 'IN_STOCK' where id = v_victim_item;
  v_stock_before := 10;

  perform set_config('request.jwt.claims', json_build_object('sub', v_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- Booking a provider while supplying another business's catalog item must fail
  begin
    perform public.appointment_create(
      'PROVIDER',
      v_attacker_prov,
      now() + interval '2 days',
      'Tomorrow',
      '10:00 AM',
      null,
      null,
      null,
      null,
      null,
      jsonb_build_array(jsonb_build_object('catalog_item_id', v_victim_item, 'quantity', 10))
    );
    raise exception 'SEC-06 FAIL: provider booking drained another business stock';
  exception when others then
    if sqlerrm not like '%ITEM_NOT_FOUND%' then
      raise exception 'SEC-06 unexpected error (provider p_items): %', sqlerrm;
    end if;
  end;

  -- Booking a provider while passing another business's item via p_package_id must fail
  begin
    perform public.appointment_create(
      'PROVIDER',
      v_attacker_prov,
      now() + interval '2 days',
      'Tomorrow',
      '11:00 AM',
      null,
      null,
      v_victim_item,
      'Injected',
      1,
      null,
      'IN_STORE',
      null,
      null,
      null,
      null,
      10
    );
    raise exception 'SEC-06 FAIL: p_package_id bypassed item ownership check';
  exception when others then
    if sqlerrm not like '%ITEM_NOT_FOUND%' then
      raise exception 'SEC-06 unexpected error (p_package_id): %', sqlerrm;
    end if;
  end;

  reset role;
  select quantity into v_stock_after from public.catalog_items where id = v_victim_item;
  if v_stock_after <> v_stock_before then
    raise exception 'SEC-06 FAIL: victim stock changed from % to %', v_stock_before, v_stock_after;
  end if;

  raise notice 'SEC-06 PASS';
end $$;

rollback;
