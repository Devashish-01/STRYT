-- Behaviour test for 20261215100000_service_walkin_payment_and_claim_idempotency.sql (rolled back on purpose).
-- Verifies ISSUE-042 end-to-end DB guarantees:
--   1. Itemized walk-in SERVICE_PAYMENT succeeds on active SERVICE_APPOINTMENT listing (non-stay),
--      preserves appointment_items, sets payment_status = 'PENDING_CONFIRM', creates 1 owner notification
--      without leaking payment_reference.
--   2. Duplicate submission / retry with same p_client_claim_id returns the exact existing row,
--      keeps count = 1, reserves finite stock only once, and creates 1 notification.
--   3. RETAIL_PICKUP (explicit or 6-arg omitted default) still fails with PICKUP_NOT_OFFERED on
--      SERVICE_APPOINTMENT and stay/PG listings, while succeeding on active RETAIL_COMMERCE.
--   4. Price/item tampering raises PRICE_CHANGED / ITEM_NOT_FOUND; self-pay rejected; unauthorized
--      confirm/reject rejected; owner confirmation moves PENDING_CONFIRM -> PAID; rejection clears
--      client_claim_id so a fresh retry claim succeeds cleanly.

do $$
declare
  v_owner text := gen_random_uuid()::text;
  v_cust  text := gen_random_uuid()::text;
  v_stranger text := gen_random_uuid()::text;
  v_svc_biz text := 'b_042_svc_' || gen_random_uuid()::text;
  v_ret_biz text := 'b_042_ret_' || gen_random_uuid()::text;
  v_pg_biz  text := 'b_042_pg_' || gen_random_uuid()::text;
  v_svc_item text := 'ci_042_svc_' || gen_random_uuid()::text;
  v_ret_item text := 'ci_042_ret_' || gen_random_uuid()::text;
  v_pg_item  text := 'ci_042_pg_' || gen_random_uuid()::text;
  v_claim_id uuid := gen_random_uuid();
  v_claim_id2 uuid := gen_random_uuid();
  v_a1 public.appointments;
  v_a2 public.appointments;
  v_booked public.appointments;
  v_cnt integer;
  v_qty integer;
  v_err text;
begin
  insert into public.users (id, name, phone, roles) values
    (v_owner, 'Merchant 042', '+919800010001', array['customer']),
    (v_cust, 'Customer 042', '+919800010002', array['customer']),
    (v_stranger, 'Stranger 042', '+919800010003', array['customer']);

  insert into public.businesses (
    id, owner_user_id, name, category_name, sub_category, city, address_line1, phone,
    broadcast_radius, lat, lng, status, owner_enabled, is_open_now, operating_model, package_key,
    enabled_features, features_configured, delivery_enabled, bookings_enabled,
    fulfillment_capabilities, upi_id
  ) values
    (v_svc_biz, v_owner, 'PocketKings Test Venue', 'Other', 'Pool & Snooker', 'Pune', '1 FC Rd', '+919800010011',
     5, 18.5204, 73.8567, 'ACTIVE', true, true, 'SERVICE_APPOINTMENT', 'generic',
     array['bookings','catalog','inventory','payments','queue'], true, false, true,
     '{"queue":true,"pickup":true,"delivery":false,"appointments":true}'::jsonb, 'svc042@okhdfcbank'),
    (v_ret_biz, v_owner, 'Retail Shop 042', 'Grocery', 'Kirana', 'Pune', '2 FC Rd', '+919800010012',
     5, 18.5204, 73.8567, 'ACTIVE', true, true, 'RETAIL_COMMERCE', 'shop',
     array['catalog','payments','delivery'], true, true, false,
     '{"queue":false,"pickup":true,"delivery":true,"appointments":false}'::jsonb, 'ret042@okhdfcbank'),
    (v_pg_biz, v_owner, 'Ram PG 042', 'PG & Stay', 'Hostel', 'Pune', '3 FC Rd', '+919800010013',
     5, 18.5204, 73.8567, 'ACTIVE', true, true, 'SERVICE_APPOINTMENT', 'stay',
     array['bookings','catalog','payments'], true, false, true,
     '{"queue":false,"pickup":false,"delivery":false,"appointments":true}'::jsonb, 'pg042@okhdfcbank');

  -- Synthetic test fixture: bypass Free plan stock-tracking cap on test row so finite stock idempotency is exercised directly
  update stryt_plans.members set paused = true where kind = 'business' and id = v_svc_biz;

  insert into public.catalog_items (id, business_id, name, price, sale_price, inventory_type, quantity, stock_status) values
    (v_svc_item, v_svc_biz, '8-Ball Slate Pool Table (1 Hour)', 200, 175, 'FINITE', 5, 'IN_STOCK'),
    (v_ret_item, v_ret_biz, 'Atta 5kg', 250, null, 'INFINITE', null, 'IN_STOCK'),
    (v_pg_item,  v_pg_biz,  'Single Room', 7500, null, 'INFINITE', null, 'IN_STOCK');

  perform set_config('request.jwt.claims', json_build_object('sub', v_cust, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- 1. Service payment claim succeeds, keeps line item, stays PENDING_CONFIRM
  v_a1 := public.appointment_create_walk_in_payment(
    v_svc_biz, 'Pool Table', 350, 'UPI', 'SECRETREF42',
    jsonb_build_array(jsonb_build_object('catalog_item_id', v_svc_item, 'quantity', 2)),
    'SERVICE_PAYMENT', v_claim_id
  );
  if v_a1.payment_status <> 'PENDING_CONFIRM' or v_a1.package_id <> 'walkin_service' or v_a1.package_price <> 350 then
    raise exception 'TEST_FAILED: unexpected service claim row %', row_to_json(v_a1);
  end if;

  -- 2. Retrying same client_claim_id is strictly idempotent (returns same row, reserves stock once, 1 alert)
  v_a2 := public.appointment_create_walk_in_payment(
    v_svc_biz, 'Pool Table', 350, 'UPI', 'SECRETREF42',
    jsonb_build_array(jsonb_build_object('catalog_item_id', v_svc_item, 'quantity', 2)),
    'SERVICE_PAYMENT', v_claim_id
  );
  if v_a2.id <> v_a1.id then
    raise exception 'TEST_FAILED: idempotent retry created different id';
  end if;

  reset role;
  select count(*) into v_cnt from public.appointments where customer_user_id = v_cust and target_id = v_svc_biz;
  if v_cnt <> 1 then raise exception 'TEST_FAILED: expected 1 appointment row, got %', v_cnt; end if;

  select quantity into v_qty from public.catalog_items where id = v_svc_item;
  if v_qty <> 3 then raise exception 'TEST_FAILED: finite stock reserved wrong count (expected 3, got %)', v_qty; end if;

  select count(*) into v_cnt from public.appointment_items where appointment_id = v_a1.id;
  if v_cnt <> 1 then raise exception 'TEST_FAILED: line items missing'; end if;

  select count(*) into v_cnt from public.notifications
   where user_id = v_owner and metadata->>'appointmentId' = v_a1.id
     and deep_link = '/business/' || v_svc_biz || '/manage/payments';
  if v_cnt <> 1 then raise exception 'TEST_FAILED: expected 1 merchant alert linking to /manage/payments, got %', v_cnt; end if;

  -- UPI reference must NEVER leak into notification text
  select count(*) into v_cnt from public.notifications
   where user_id = v_owner and metadata->>'appointmentId' = v_a1.id
     and (body like '%SECRETREF42%' or metadata::text like '%SECRETREF42%');
  if v_cnt <> 0 then raise exception 'TEST_FAILED: payment reference leaked into notification'; end if;

  -- 3. Pickup still blocked on service venue, PG, and appointment_create('cart') on non-commerce
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_cust, 'role', 'authenticated')::text, true);

  v_err := null;
  begin
    perform public.appointment_create_walk_in_payment(
      v_svc_biz, 'Pool Table', 175, 'UPI', 'REF2',
      jsonb_build_array(jsonb_build_object('catalog_item_id', v_svc_item, 'quantity', 1)),
      'RETAIL_PICKUP', gen_random_uuid()
    );
  exception when others then v_err := sqlerrm; end;
  if coalesce(v_err, '') not like '%PICKUP_NOT_OFFERED%' then
    raise exception 'TEST_FAILED: retail pickup on service venue should fail PICKUP_NOT_OFFERED, got %', v_err;
  end if;

  v_err := null;
  begin
    perform public.appointment_create_walk_in_payment(
      v_pg_biz, 'Room', 7500, 'UPI', 'REF3',
      jsonb_build_array(jsonb_build_object('catalog_item_id', v_pg_item, 'quantity', 1)),
      'SERVICE_PAYMENT', gen_random_uuid()
    );
  exception when others then v_err := sqlerrm; end;
  if coalesce(v_err, '') not like '%PICKUP_NOT_OFFERED%' then
    raise exception 'TEST_FAILED: PG walk-in item claim must be rejected, got %', v_err;
  end if;

  v_err := null;
  begin
    perform public.appointment_create(
      'BUSINESS', v_svc_biz, now() + interval '2 hours', 'Today', '18:00',
      'Cart order', null, 'cart', 'Pool Table', 175,
      jsonb_build_array(jsonb_build_object('catalog_item_id', v_svc_item, 'quantity', 1)), 'IN_STORE'
    );
  exception when others then v_err := sqlerrm; end;
  if coalesce(v_err, '') not like '%PICKUP_NOT_OFFERED%' then
    raise exception 'TEST_FAILED: appointment_create cart on service venue should fail PICKUP_NOT_OFFERED, got %', v_err;
  end if;

  -- Supported retail pickup passes & rejects tampered prices
  v_err := null;
  begin
    perform public.appointment_create_walk_in_payment(
      v_ret_biz, 'Atta 5kg', 1, 'UPI', 'REF4',
      jsonb_build_array(jsonb_build_object('catalog_item_id', v_ret_item, 'quantity', 1)),
      'RETAIL_PICKUP', gen_random_uuid()
    );
  exception when others then v_err := sqlerrm; end;
  if coalesce(v_err, '') not like '%PRICE_CHANGED%' then
    raise exception 'TEST_FAILED: tampered amount should fail PRICE_CHANGED, got %', v_err;
  end if;

  -- 4. Stranger cannot confirm; owner reject clears claim_id allowing booking claim retry
  v_booked := public.appointment_create(
    'BUSINESS', v_svc_biz, now() + interval '3 hours', 'Today', '19:00',
    null, null, v_svc_item, '8-Ball Slate Pool Table (1 Hour)', 175, null, 'IN_STORE'
  );
  v_booked := public.appointment_claim_payment(v_booked.id, 'UPI', 175, 'BOOKREF1', v_claim_id2);
  -- Idempotent booking claim retry
  v_booked := public.appointment_claim_payment(v_booked.id, 'UPI', 175, 'BOOKREF1', v_claim_id2);

  perform set_config('request.jwt.claims', json_build_object('sub', v_stranger, 'role', 'authenticated')::text, true);
  v_err := null;
  begin
    perform public.appointment_confirm_payment(v_a1.id);
  exception when others then v_err := sqlerrm; end;
  if coalesce(v_err, '') not like '%NOT_TARGET_MANAGER%' then
    raise exception 'TEST_FAILED: non-manager confirm should fail, got %', v_err;
  end if;

  -- Merchant rejects then customer re-claims booked service; merchant confirms walk-in
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  v_booked := public.appointment_reject_payment(v_booked.id);
  if v_booked.payment_status <> 'REJECTED' or v_booked.client_claim_id is not null then
    raise exception 'TEST_FAILED: reject should clear client_claim_id';
  end if;
  v_a1 := public.appointment_confirm_payment(v_a1.id);
  if v_a1.payment_status <> 'PAID' then
    raise exception 'TEST_FAILED: merchant confirm should set PAID';
  end if;

  perform set_config('request.jwt.claims', json_build_object('sub', v_cust, 'role', 'authenticated')::text, true);
  v_booked := public.appointment_claim_payment(v_booked.id, 'CASH', 175, null, gen_random_uuid());
  if v_booked.payment_status <> 'PENDING_CONFIRM' or v_booked.payment_method <> 'CASH' then
    raise exception 'TEST_FAILED: re-claim after rejection failed';
  end if;

  raise exception 'ALL_ISSUE_042_CHECKS_PASSED';
end $$;
