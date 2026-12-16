-- SEC-04 regression & exploit proof (safe: always rolls back)
begin;

do $$
declare
  v_owner text;
  v_prov_id text;
  v_orig_lat double precision := 12.9716;
  v_orig_lng double precision := 77.5946;
  v_after_lat double precision;
  v_after_lng double precision;
begin
  select p.id, p.user_id into v_prov_id, v_owner from public.providers p limit 1;
  if v_prov_id is null then
    raise notice 'SEC-04 skipped: no provider row';
    return;
  end if;

  update public.providers set lat = v_orig_lat, lng = v_orig_lng, location_public = true where id = v_prov_id;
  select lat, lng into v_orig_lat, v_orig_lng from public.providers where id = v_prov_id;

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- Routine client UPDATE of lat/lng must not change stored provider coordinates
  update public.providers set lat = 13.0827, lng = 80.2707 where id = v_prov_id;
  select lat, lng into v_after_lat, v_after_lng from public.providers where id = v_prov_id;
  if v_after_lat is distinct from v_orig_lat or v_after_lng is distinct from v_orig_lng then
    raise exception 'SEC-04 FAIL: direct UPDATE moved provider from (%, %) to (%, %)', v_orig_lat, v_orig_lng, v_after_lat, v_after_lng;
  end if;

  -- Explicit service-location RPC must work for owner
  perform public.provider_update_service_location(v_prov_id, 13.0827, 80.2707, 'Chennai');
  select lat, lng into v_after_lat, v_after_lng from public.providers where id = v_prov_id;
  if round(v_after_lat::numeric, 2) <> 13.08 or round(v_after_lng::numeric, 2) <> 80.27 then
    raise exception 'SEC-04 FAIL: explicit service location update failed (%, %)', v_after_lat, v_after_lng;
  end if;

  raise notice 'SEC-04 PASS';
end $$;

rollback;
