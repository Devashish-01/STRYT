-- Rolled-back verification for SEC-22:
-- Proves unitemized provider booking ignores client-supplied p_package_price (stores NULL)
-- and catalog-priced provider booking overrides or rejects mismatched client prices.
begin;
do $$
declare
  v_owner text := '00000000-0000-0000-0000-000000002201';
  v_cust text := '00000000-0000-0000-0000-000000002202';
  v_prov_id text := 'p_sec22_probe';
  v_cat_id text := 'ci_sec22_probe';
  v_cat text;
  v_cat_name text;
  v_apt public.appointments;
begin
  set local role service_role;
  select id, name into v_cat, v_cat_name from public.categories limit 1;
  insert into public.users (id, name, phone) values (v_owner, 'Sec22 Owner', '+919900002201') on conflict (id) do nothing;
  insert into public.users (id, name, phone) values (v_cust, 'Sec22 Cust', '+919900002202') on conflict (id) do nothing;
  insert into public.providers (id, user_id, display_name, category_id, category_name, phone, status, owner_enabled, is_open_now)
  values (v_prov_id, v_owner, 'Sec22 Plumber', v_cat, coalesce(v_cat_name, 'Category'), '+919900002201', 'ACTIVE', true, true);
  insert into public.catalog_items (id, provider_id, name, price, stock_status)
  values (v_cat_id, v_prov_id, 'Pipe Fix', 450, 'IN_STOCK');

  reset role;
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_cust, 'role', 'authenticated')::text, true);

  -- 1. Unitemized provider booking trying to forge p_package_price = 1 must store NULL price.
  select * into v_apt from public.appointment_create(
    'PROVIDER', v_prov_id, now() + interval '2 hours', 'Today', '4:00 PM',
    'Inspect leak', null, 'walkin_service', 'Inspect', 1, null
  );
  if v_apt.package_price is not null then
    raise exception 'SEC-22 FAIL: client forged unitemized provider booking price (%)', v_apt.package_price;
  end if;

  -- 2. Catalog-item provider booking with forged p_package_price = 1 must fail with PRICE_CHANGED.
  begin
    perform public.appointment_create(
      'PROVIDER', v_prov_id, now() + interval '3 hours', 'Today', '5:00 PM',
      null, null, v_cat_id, 'Pipe Fix', 1, null
    );
    raise exception 'SEC-22 FAIL: catalog provider booking accepted wrong client price';
  exception when others then
    if sqlerrm not like '%PRICE_CHANGED%' then raise; end if;
  end;

  -- 3. Catalog-item provider booking with server price succeeds with package_price = 450.
  select * into v_apt from public.appointment_create(
    'PROVIDER', v_prov_id, now() + interval '4 hours', 'Today', '6:00 PM',
    null, null, v_cat_id, 'Pipe Fix', 450, null
  );
  if v_apt.package_price is distinct from 450 then
    raise exception 'SEC-22 FAIL: valid catalog provider booking got price % instead of 450', v_apt.package_price;
  end if;
end $$;
rollback;
