-- SEC-20 regression & exploit proof (safe: always rolls back)
begin;

do $$
declare
  v_prov text;
  v_owner text;
  v_biz text;
  v_cat text;
  v_locked boolean := false;
  v_free text := '00000000-0000-0000-0000-000000002001';
  v_status text;
begin
  select id, user_id into v_prov, v_owner from public.providers limit 1;
  select id into v_cat from public.categories limit 1;
  if v_prov is null or v_cat is null then
    raise notice 'SEC-20 skipped: need provider + category';
    return;
  end if;

  update public.providers set status = 'SUSPENDED' where id = v_prov;

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- Suspended provider cannot delete their profile
  begin
    delete from public.providers where id = v_prov;
    if found then
      raise exception 'SEC-20 FAIL: suspended provider deleted own profile';
    end if;
  exception when sqlstate '42501' then
    null;
  end;

  -- Suspended owner cannot spin up a fresh listing either
  begin
    insert into public.businesses (id, owner_user_id, name, category_id, category_name, phone, status)
    values ('b_sec20_evade', v_owner, 'Fresh Listing', v_cat, 'Cat', '+919800000001', 'PENDING');
    raise exception 'SEC-20 FAIL: suspended owner created fresh business listing';
  exception when sqlstate '42501' then
    null;
  end;

  -- A suspended listing cannot change its own status
  reset role;
  set local role authenticated;
  begin
    update public.providers set status = 'ACTIVE' where id = v_prov;
  exception when sqlstate '42501' then
    v_locked := true;
  end;
  reset role;
  select status::text into v_status from public.providers where id = v_prov;
  if v_status is distinct from 'SUSPENDED' then
    raise exception 'SEC-20 FAIL: suspended provider changed its own status to %', v_status;
  end if;

  -- An owner in good standing can still delete their business through delete_business()
  insert into auth.users (id, email) values (v_free::uuid, 'sec20@example.invalid') on conflict (id) do nothing;
  insert into public.users (id, name, phone) values (v_free, 'Free20', '+919900002001') on conflict (id) do nothing;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  insert into public.businesses (id, owner_user_id, name, category_id, category_name, phone, status)
  values ('b_sec20_ok', v_free, 'Good Listing', v_cat, 'Cat', '+919900002001', 'ACTIVE');
  delete from stryt_plans.members where id = 'b_sec20_ok';
  perform set_config('request.jwt.claims', json_build_object('sub', v_free, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.delete_business('b_sec20_ok');
  reset role;
  select status::text into v_status from public.businesses where id = 'b_sec20_ok';
  if v_status is distinct from 'DELETED' then
    raise exception 'SEC-20 FAIL: owner could not delete a business in good standing (status=%)', v_status;
  end if;

  -- ...but not a suspended one
  update public.businesses set status = 'SUSPENDED', deleted_at = null where id = 'b_sec20_ok';
  set local role authenticated;
  v_locked := false;
  begin
    perform public.delete_business('b_sec20_ok');
  exception when sqlstate '42501' then
    v_locked := true;
  end;
  if not v_locked then
    raise exception 'SEC-20 FAIL: owner cleared a suspension with delete_business()';
  end if;

  raise notice 'SEC-20 PASS';
end $$;

rollback;
