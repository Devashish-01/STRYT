-- Behaviour test for 20261214110000_discovery_reach_and_radius.sql. Run AFTER the migration.
-- Runs entirely inside one transaction that ends in an error, so nothing is saved.
-- Passing looks like:  ERROR: ALL_DISCOVERY_REACH_CHECKS_PASSED
create or replace function pg_temp.as_user(p_uid text) returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_uid, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
end $f$;

create or replace function pg_temp.as_guest() returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', 'anon', true);
end $f$;

create or replace function pg_temp.chk(p_ok boolean, p_msg text) returns void language plpgsql as $f$
begin
  if p_ok is not true then raise exception 'CHECK FAILED: %', p_msg; end if;
end $f$;

-- Names (of this test's fixtures only) that a search from a point returns.
create or replace function pg_temp.found(p_q text, p_lat double precision, p_lng double precision, p_km double precision)
returns text language sql as $f$
  select coalesce(string_agg(name, ', ' order by name), '')
    from public.search_businesses_nearby(p_q, p_lng, p_lat, p_km, 50, 0)
   where name like 'Zqreach %'
$f$;

do $test$
declare
  v_owner text := gen_random_uuid()::text;
  v_viewer text := gen_random_uuid()::text;
  v_suffix text := replace(gen_random_uuid()::text, '-', '');
  pune_lat constant double precision := 18.6298;  pune_lng constant double precision := 73.7997;
  blr_lat constant double precision := 12.9716;   blr_lng constant double precision := 77.5946;
  v_count int;
  v_radius numeric;
begin
  insert into public.users (id, name, phone, customer_enabled)
  values (v_owner, 'Reach fixture owner', null, true), (v_viewer, 'Reach fixture viewer', null, true);
  insert into public.businesses (id, name, owner_user_id, status, phone, lat, lng, broadcast_radius)
  values ('b_w' || v_suffix, 'Zqreach World Classes', v_owner, 'ACTIVE', '+917700000001', pune_lat, pune_lng, 20000),
         ('b_s' || v_suffix, 'Zqreach Small Shop', v_owner, 'ACTIVE', '+917700000001', pune_lat, pune_lng, 3),
         ('b_h' || v_suffix, 'Zqreach Half Km Stall', v_owner, 'ACTIVE', '+917700000001', pune_lat, pune_lng, 0.5);
  insert into public.providers (id, display_name, user_id, status, phone, lat, lng, service_radius_km)
  values ('p_w' || v_suffix, 'Zqreach Online Tutor', v_owner, 'ACTIVE', '+917700000001', pune_lat, pune_lng, 20000);

  select broadcast_radius into v_radius from public.businesses where id = 'b_h' || v_suffix;
  perform pg_temp.chk(v_radius = 0.5, 'a 500 m reach is stored (got ' || v_radius || ')');
  update public.users set notification_radius_km = 0.5 where id = v_viewer;
  select notification_radius_km into v_radius from public.users where id = v_viewer;
  perform pg_temp.chk(v_radius = 0.5, 'a 500 m viewer radius is stored');

  execute 'set local role authenticated';
  perform pg_temp.as_user(v_viewer);

  perform pg_temp.chk(pg_temp.found('zqreach', blr_lat, blr_lng, 5) = 'Zqreach World Classes',
    'a search finds only the listing that serves that far: ' || pg_temp.found('zqreach', blr_lat, blr_lng, 5));
  perform pg_temp.chk(pg_temp.found('z', blr_lat, blr_lng, 5) = '', 'a one-letter search does not use reach');
  select count(*) into v_count from public.search_providers_nearby('zqreach', blr_lng, blr_lat, 5, 50, 0) where display_name like 'Zqreach %';
  perform pg_temp.chk(v_count = 1, 'a search finds a provider who serves that far (got ' || v_count || ')');
  select count(*) into v_count from public.search_businesses_nearby(null, blr_lng, blr_lat, 5, 100, 0) where name like 'Zqreach %';
  perform pg_temp.chk(v_count = 0, 'browsing without a search term ignores reach');
  select count(*) into v_count from public.businesses_nearby(blr_lng, blr_lat, 5, null, 100, 0, null) where name like 'Zqreach %';
  perform pg_temp.chk(v_count = 0, 'the nearby feed stays nearby');
  select count(*) into v_count from public.businesses_nearby(blr_lng, blr_lat, 20000, null, 100, 0, null) where name like 'Zqreach %';
  perform pg_temp.chk(v_count = 3, 'World browsing reaches beyond 50 km (got ' || v_count || ')');
  perform pg_temp.chk(pg_temp.found('zqreach', blr_lat, blr_lng, 20000) = 'Zqreach Half Km Stall, Zqreach Small Shop, Zqreach World Classes',
    'World search finds every match');
  perform pg_temp.chk(pg_temp.found('zqreach', pune_lat, pune_lng, 0.5) like '%Zqreach Small Shop%', 'nearby search still works at 500 m');
  execute 'reset role';

  execute 'set local role anon';
  perform pg_temp.as_guest();
  perform pg_temp.chk(pg_temp.found('zqreach', blr_lat, blr_lng, 20000) = '', 'a guest does not see past 1 km, even by reach');
  select count(*) into v_count from public.businesses_nearby(blr_lng, blr_lat, 20000, null, 100, 0, null) where name like 'Zqreach %';
  perform pg_temp.chk(v_count = 0, 'the guest nearby feed stays at 1 km');
  execute 'reset role';

  raise exception 'ALL_DISCOVERY_REACH_CHECKS_PASSED';
end $test$;
