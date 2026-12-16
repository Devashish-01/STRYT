-- SEC-19 regression & exploit proof (safe: always rolls back)
begin;

do $$
declare
  v_biz text;
  v_owner text;
  v_verified boolean;
  v_vstatus text;
begin
  select id, owner_user_id into v_biz, v_owner from public.businesses limit 1;
  if v_biz is null then
    raise notice 'SEC-19 skipped: no business row';
    return;
  end if;

  set local session_replication_role = replica; -- fixture only: the reset guard is not under test
  update public.businesses set features_configured = false where id = v_biz;
  set local session_replication_role = origin;
  delete from stryt_plans.members where id = v_biz;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  update public.businesses set verification_status = 'APPROVED', is_verified = true where id = v_biz;

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- Renaming a verified business must strip is_verified and reset verification_status
  update public.businesses set name = 'Completely Different Clinic' where id = v_biz
   returning is_verified, verification_status into v_verified, v_vstatus;

  if v_verified is distinct from false or v_vstatus is distinct from 'NONE' then
    raise exception 'SEC-19 FAIL: verified badge survived full rename (is_verified=%, status=%)', v_verified, v_vstatus;
  end if;

  raise notice 'SEC-19 PASS';
end $$;

rollback;
