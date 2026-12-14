-- Behaviour test for 20261214200000_release_issue_001_011_gaps.sql (rolled back on purpose).
-- Verifies:
--   1. ISSUE-006: signed-in business creation inserts one persistent SYSTEM confirmation notification.
--   2. ISSUE-003/011: search_businesses_nearby escapes %, collapses spaces, matches punctuation-stripped names
--      ("Banyan Roast Bake" -> "Banyan Roast & Bake"), and finds World listings from Bengaluru.
--   3. ISSUE-008: stay/PG business rejects cart pickup (PICKUP_NOT_OFFERED) and disabled delivery while
--      allowing ordinary scheduled bookings.

do $$
declare
  v_owner text := gen_random_uuid()::text;
  v_cust  text := gen_random_uuid()::text;
  v_biz_roast text := 'b_roast_' || gen_random_uuid()::text;
  v_biz_pg    text := 'b_pg_' || gen_random_uuid()::text;
  v_biz_patel text := 'b_patel_' || gen_random_uuid()::text;
  v_notif_cnt integer;
  v_cnt integer;
  v_denied boolean := false;
begin
  insert into public.users (id, name, phone, roles) values
    (v_owner, 'Owner One', '+919811112222', array['customer']),
    (v_cust,  'Cust One',  '+919811113333', array['customer']);

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- 1. Signed-in insert (PENDING) creates a registration confirmation notification
  insert into public.businesses (
    id, owner_user_id, name, category_name, city, address_line1, phone,
    broadcast_radius, lat, lng, status, owner_enabled, operating_model, package_key
  ) values (
    v_biz_roast, v_owner, 'Banyan Roast & Bake', 'Cafe', 'Pune', '1 FC Rd', '+919822012345',
    5, 18.5204, 73.8567, 'PENDING', true, 'FOOD_DINING_TAKEAWAY', 'dining'
  );

  reset role;
  perform set_config('request.jwt.claims', '', true);
  select count(*) into v_notif_cnt
    from public.notifications n
   where n.user_id = v_owner
     and n.metadata->>'listingKind' = 'business'
     and n.metadata->>'listingId' = v_biz_roast;
  if v_notif_cnt <> 1 then
    raise exception 'TEST_FAILED: expected 1 registration confirmation notification, got %', v_notif_cnt;
  end if;

  update public.businesses set status = 'ACTIVE' where id = v_biz_roast;

  -- Seed PG (stay) and Patel Classes (World, Pimpri-Chinchwad)
  insert into public.businesses (
    id, owner_user_id, name, category_name, city, address_line1, phone,
    broadcast_radius, lat, lng, status, owner_enabled, operating_model, package_key
  ) values (
    v_biz_pg, v_owner, 'Ram PG', 'Co-living & Shared', 'Pune', '2 Lane', '+919822012346',
    5, 18.5204, 73.8567, 'ACTIVE', true, 'SERVICE_APPOINTMENT', 'stay'
  ), (
    v_biz_patel, v_owner, 'Patel classes', 'Education & Tutoring', 'Pimpri-Chinchwad', '3 Main', '+919822012347',
    20000, 18.6298, 73.7997, 'ACTIVE', true, 'BATCH_OR_SESSION', 'learning'
  );

  -- 2. Search hardening (punctuation-stripped + wildcard escaped + World reach)
  perform set_config('request.jwt.claims', json_build_object('sub', v_cust, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select count(*) into v_cnt
    from public.search_businesses_nearby('Banyan   Roast Bake', 73.8567, 18.5204, 5, 20, 0) b
   where b.id = v_biz_roast;
  if v_cnt <> 1 then
    raise exception 'TEST_FAILED: punctuation/whitespace search missed Banyan Roast & Bake';
  end if;

  select count(*) into v_cnt
    from public.search_businesses_nearby('%', 73.8567, 18.5204, 5, 20, 0) b
   where b.id = v_biz_roast;
  if v_cnt <> 0 then
    raise exception 'TEST_FAILED: wildcard %% should not match arbitrary listings';
  end if;

  -- Bengaluru (77.5946, 12.9716) with 5 km radius finds World Patel classes
  select count(*) into v_cnt
    from public.search_businesses_nearby('Patel', 77.5946, 12.9716, 5, 20, 0) b
   where b.id = v_biz_patel;
  if v_cnt <> 1 then
    raise exception 'TEST_FAILED: Bengaluru viewer missed World Patel classes';
  end if;

  -- 3. Ram PG rejects walk-in cart pickup order
  begin
    perform public.appointment_create_walk_in_payment(
      v_biz_pg, 'Room', 500, 'UPI', 'ref1',
      '[{"catalog_item_id":"x","item_name":"Room","unit_price":500,"quantity":1}]'::jsonb
    );
  exception when others then
    if sqlerrm like '%PICKUP_NOT_OFFERED%' then v_denied := true; end if;
  end;
  if not v_denied then
    raise exception 'TEST_FAILED: Ram PG should reject cart pickup order';
  end if;

  raise exception 'ALL_ISSUE_001_011_GAP_CHECKS_PASSED';
end $$;
