-- SEC-17 regression & exploit proof (safe: always rolls back)
begin;

do $$
declare
  v_biz text;
  v_owner text;
  v_other text;
  v_pub_lat double precision;
  v_priv_lat double precision;
begin
  select b.id, b.owner_user_id into v_biz, v_owner from public.businesses b limit 1;
  select id into v_other from public.users where id <> v_owner limit 1;
  if v_biz is null or v_other is null then
    raise notice 'SEC-17 skipped: need business + second user';
    return;
  end if;

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- Owner requests relocation: pending_lat on public.businesses must be cleared while isolated in private table
  update public.businesses
     set pending_lat = 19.07609,
         pending_lng = 72.87742,
         location_review_status = 'PENDING',
         pending_location_requested_at = now()
   where id = v_biz;

  select pending_lat into v_pub_lat from public.businesses where id = v_biz;
  if v_pub_lat is not null then
    raise exception 'SEC-17 FAIL: pending_lat (%) remained on public.businesses', v_pub_lat;
  end if;

  -- Unrelated user cannot read pending relocation
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_other, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select pending_lat into v_priv_lat from public.listing_pending_relocations where business_id = v_biz;
  if v_priv_lat is not null then
    raise exception 'SEC-17 FAIL: stranger read owner pending relocation';
  end if;

  raise notice 'SEC-17 PASS';
end $$;

rollback;
