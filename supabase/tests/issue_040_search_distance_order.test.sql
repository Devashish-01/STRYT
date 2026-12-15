-- Behaviour test for 20261215110000_search_radius_distance_order.sql (rolled back on purpose).
-- Verifies ISSUE-040:
--   1. Exact 499 m and 500 m qualify within 0.5 km before any >500 m matches; 501 m stays in farther bucket.
--   2. Distance sorts STRICTLY ahead of name prefix relevance ("Pool Zeta" at 0.7 km beats "Pool" exact at 1.3 km).
--   3. Missing-coordinate active listing sorts LAST (after farther matches) for signed-in users and never for guests.

do $$
declare
  v_owner text := gen_random_uuid()::text;
  v_owner2 text := gen_random_uuid()::text;
  v_cust  text := gen_random_uuid()::text;
  v_lat constant double precision := 18.5204;
  v_lng constant double precision := 73.8567;
  -- 1 degree latitude on spherical earth (R = 6370986 m) ~= 111194.68 m
  v_d499 double precision := 499.0 / 111194.68;
  v_d500 double precision := 500.0 / 111194.68;
  v_d501 double precision := 501.0 / 111194.68;
  v_d700 double precision := 700.0 / 111194.68;
  v_d1300 double precision := 1300.0 / 111194.68;
  v_names text;
begin
  insert into public.users (id, name, phone, roles) values
    (v_owner,  'Owner 040',   '+919800040001', array['customer']),
    (v_owner2, 'Owner 040 B', '+919800040003', array['customer']),
    (v_cust,   'Cust 040',    '+919800040002', array['customer']);

  insert into public.businesses (id, owner_user_id, name, category_name, city, address_line1, phone, broadcast_radius, lat, lng, location_public, status, owner_enabled) values
    ('b_040_1300', v_owner,  'Z040Pool Exact',   'Other', 'Pune', 'A', '+919800040011', 5, v_lat + v_d1300, v_lng, true, 'ACTIVE', true),
    ('b_040_700',  v_owner,  'A Z040Pool Farther','Other', 'Pune', 'B', '+919800040012', 5, v_lat + v_d700,  v_lng, true, 'ACTIVE', true),
    ('b_040_501',  v_owner,  'B Z040Pool 501m',  'Other', 'Pune', 'C', '+919800040013', 5, v_lat + v_d501,  v_lng, true, 'ACTIVE', true),
    ('b_040_500',  v_owner,  'C Z040Pool 500m',  'Other', 'Pune', 'D', '+919800040014', 5, v_lat + v_d500,  v_lng, true, 'ACTIVE', true),
    ('b_040_499',  v_owner,  'D Z040Pool 499m',  'Other', 'Pune', 'E', '+919800040015', 5, v_lat + v_d499,  v_lng, true, 'ACTIVE', true),
    ('b_040_null', v_owner2, 'Z040Pool Missing', 'Other', 'Pune', 'F', '+919800040016', 5, null, null, true, 'ACTIVE', true);

  perform set_config('request.jwt.claims', json_build_object('sub', v_cust, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select string_agg(id, ',') into v_names
    from public.search_businesses_nearby('Z040Pool', v_lng, v_lat, 0.5, 20, 0);

  if v_names is distinct from 'b_040_499,b_040_500,b_040_501,b_040_700,b_040_1300,b_040_null' then
    raise exception 'TEST_FAILED: unexpected order at 500m: %', v_names;
  end if;

  reset role;
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  set local role anon;

  select string_agg(id, ',') into v_names
    from public.search_businesses_nearby('Z040Pool', v_lng, v_lat, 0.5, 20, 0);

  if v_names is distinct from 'b_040_499,b_040_500' then
    raise exception 'TEST_FAILED: guest search leaked >500m or missing-coord rows: %', v_names;
  end if;

  raise exception 'ALL_ISSUE_040_CHECKS_PASSED';
end $$;
