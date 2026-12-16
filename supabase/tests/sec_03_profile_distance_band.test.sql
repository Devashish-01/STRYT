-- SEC-03 regression & exploit proof (safe: always rolls back)
begin;

do $$
declare
  v_viewer text;
  v_target text;
  v_dist_km numeric;
  v_band text;
begin
  select id into v_viewer from public.users order by created_at asc limit 1;
  select id into v_target from public.users where id <> v_viewer order by created_at asc limit 1;
  if v_viewer is null or v_target is null then
    raise notice 'SEC-03 skipped: need 2 users';
    return;
  end if;

  update public.users set lat = 12.9716, lng = 77.5946 where id = v_viewer;
  update public.users set lat = 12.9780, lng = 77.5980, location_public = false, customer_enabled = true, customer_deleted_at = null where id = v_target;

  perform set_config('request.jwt.claims', json_build_object('sub', v_viewer, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- When location_public = false, both distance_km and distance_band must be NULL
  select distance_km, distance_band into v_dist_km, v_band
    from public.get_public_profile(v_target);
  if v_dist_km is not null or v_band is not null then
    raise exception 'SEC-03 FAIL: private location leaked (km=%, band=%)', v_dist_km, v_band;
  end if;

  reset role;
  update public.users set location_public = true where id = v_target;

  perform set_config('request.jwt.claims', json_build_object('sub', v_viewer, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- When location_public = true, distance_km stays NULL and distance_band is a coarse bucket
  select distance_km, distance_band into v_dist_km, v_band
    from public.get_public_profile(v_target);
  if v_dist_km is not null then
    raise exception 'SEC-03 FAIL: continuous distance_km returned (%)', v_dist_km;
  end if;
  if v_band not in ('under 1 km', '1 to 3 km', '3 to 5 km', '5 to 10 km', '10+ km') then
    raise exception 'SEC-03 FAIL: expected coarse band, got %', v_band;
  end if;

  raise notice 'SEC-03 PASS (band=%)', v_band;
end $$;

rollback;
