-- SEC-18 regression & exploit proof (safe: always rolls back)
begin;

do $$
declare
  v_biz text;
  v_owner text;
  v_customer text;
  v_stranger text;
  v_apt_id text := 'apt_sec18_' || extract(epoch from clock_timestamp())::bigint::text;
  v_pub_upi text;
  v_has_upi boolean;
  v_got text;
begin
  select b.id, b.owner_user_id into v_biz, v_owner from public.businesses b where b.status = 'ACTIVE' limit 1;
  select id into v_customer from public.users where id <> v_owner order by created_at asc limit 1;
  select id into v_stranger from public.users where id not in (v_owner, v_customer) order by created_at asc limit 1;
  if v_biz is null or v_customer is null or v_stranger is null then
    raise notice 'SEC-18 skipped: need active business + 2 users';
    return;
  end if;

  -- The fixture shop must take bookings (rolled back with the test), or the appointment insert is refused.
  -- Only the owner may change a listing's features, so the fixture acts as the owner for that update.
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  update public.businesses
     set features_configured = true,
         enabled_features = array(select distinct unnest(coalesce(enabled_features, '{}'::text[]) || array['bookings']))
   where id = v_biz;
  perform set_config('request.jwt.claims', '', true);
  update public.businesses set upi_id = 'secretshop@okicici', payment_timing = 'AT_APPOINTMENT' where id = v_biz;
  select upi_id, has_upi into v_pub_upi, v_has_upi from public.businesses where id = v_biz;
  if v_pub_upi is not null or v_has_upi is distinct from true then
    raise exception 'SEC-18 FAIL: upi_id leaked on businesses (%) or has_upi=%', v_pub_upi, v_has_upi;
  end if;

  -- Create unpaid appointment for customer
  insert into public.appointments (
    id, target_type, target_id, target_owner_user_id, target_name, customer_user_id, customer_name,
    scheduled_for, date_label, time_label, status, payment_status
  ) values (
    v_apt_id, 'BUSINESS', v_biz, v_owner, 'Shop', v_customer, 'Customer',
    now() + interval '1 day', 'Tomorrow', '10:00 AM', 'PENDING', 'UNPAID'
  );

  -- Stranger requesting appointment UPI must be rejected
  perform set_config('request.jwt.claims', json_build_object('sub', v_stranger, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    perform public.get_payment_upi_destination('BUSINESS', v_biz, 'APPOINTMENT', v_apt_id);
    raise exception 'SEC-18 FAIL: stranger retrieved UPI ID via another user appointment';
  exception when sqlstate '42501' then
    null;
  end;

  -- Customer with unpaid appointment receives UPI destination
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select public.get_payment_upi_destination('BUSINESS', v_biz, 'APPOINTMENT', v_apt_id) into v_got;
  if v_got is distinct from 'secretshop@okicici' then
    raise exception 'SEC-18 FAIL: customer got % instead of secretshop@okicici', v_got;
  end if;

  raise notice 'SEC-18 PASS';
end $$;

rollback;
