-- Rolled-back verification for SEC-36:
-- Proves third-party host spoofing /uploads/<uid>/delivery-proof/ is rejected while STRYT storage host succeeds.
begin;
do $$
declare
  v_owner text := '00000000-0000-0000-0000-000000003601';
  v_cust  text := '00000000-0000-0000-0000-000000003602';
  v_rider text := '00000000-0000-0000-0000-000000003603';
  v_biz text := 'b_sec36_probe';
  v_apt text := 'apt_sec36_probe';
  v_dlv text := 'dlv_sec36_probe';
  v_ok boolean;
begin
  insert into public.users (id, name, phone) values
    (v_owner, 'O36', '+919900003601'),
    (v_cust,  'C36', '+919900003602'),
    (v_rider, 'R36', '+919900003603')
  on conflict (id) do nothing;
  insert into public.businesses (id, owner_user_id, name, phone, status, delivery_enabled, delivery_proof_allowed)
  values (v_biz, v_owner, 'Biz36', '+919900003601', 'ACTIVE', true, true);
  update public.businesses set features_configured = false where id = v_biz;
  delete from stryt_plans.members where id = v_biz;
  insert into public.appointments (
    id, target_type, target_id, target_owner_user_id, target_name, customer_user_id, customer_name,
    scheduled_for, date_label, time_label, status, payment_status, package_price, delivery_fee, fulfillment_type
  ) values (
    v_apt, 'BUSINESS', v_biz, v_owner, 'Biz36', v_cust, 'C36',
    now() + interval '1 hour', 'Today', 'ASAP', 'ACCEPTED', 'PAID', 0, 0, 'DELIVERY'
  );
  insert into public.appointment_deliveries (id, appointment_id, business_id, agent_user_id, status, arrived_at, handoff_verified)
  values (v_dlv, v_apt, v_biz, v_rider, 'ARRIVED', now() - interval '6 minutes', false);

  reset role;
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_rider, 'role', 'authenticated')::text, true);

  begin
    perform public.delivery_record_proof(v_dlv, 'https://evil.example/uploads/' || v_rider || '/delivery-proof/x.jpg', 'drop');
    raise exception 'SEC-36 FAIL: accepted non-STRYT proof photo host';
  exception when others then
    if sqlerrm not like '%INVALID_PROOF_PHOTO%' then raise; end if;
  end;

  select public.delivery_record_proof(
    v_dlv,
    'https://laswruzdyqehziyupmdm.supabase.co/storage/v1/object/public/uploads/' || v_rider || '/delivery-proof/ok1.jpg',
    'at door'
  ) into v_ok;
  if v_ok is distinct from true then
    raise exception 'SEC-36 FAIL: valid STRYT storage proof URL rejected';
  end if;
end $$;
rollback;
