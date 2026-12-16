-- SEC-12 regression & exploit proof (safe: always rolls back)
begin;

do $$
declare
  v_uid text;
  v_req_id uuid := gen_random_uuid();
  v_created timestamptz;
begin
  select id into v_uid from public.users order by created_at asc limit 1;
  if v_uid is null then
    raise notice 'SEC-12 skipped: no user row';
    return;
  end if;

  perform set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- Clean any existing pending request for fixture user first under postgres? Or use fresh temp user check
  -- Actually delete/update inside rollback is safe:
  reset role;
  delete from public.profile_deletion_requests where user_id = v_uid;

  perform set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- Backdated insert (40 days ago) must be forced to now()
  insert into public.profile_deletion_requests (id, user_id, target_type, status, created_at)
  values (v_req_id, v_uid, 'CUSTOMER', 'PENDING', now() - interval '40 days')
  returning created_at into v_created;

  if v_created < now() - interval '5 minutes' then
    raise exception 'SEC-12 FAIL: backdated deletion request stored with created_at=%', v_created;
  end if;

  raise notice 'SEC-12 PASS';
end $$;

rollback;
