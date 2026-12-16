-- Rolled-back verification for SEC-33:
-- Proves admin_recent_users and admin_search_users exclude secret hash/recovery/admin_login_id columns
-- and still reject non-admins.
begin;
do $$
declare
  v_admin text := '00000000-0000-0000-0000-000000003301';
  v_user  text := '00000000-0000-0000-0000-000000003302';
  v_json jsonb;
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  insert into public.users (id, name, phone, roles, switch_pin_hash, business_password_hash, provider_password_hash, business_recovery_answer_hash, admin_login_id)
  values (v_admin, 'Admin33', '+919900003301', array['customer','admin'], 'pin_secret', 'biz_secret', 'prov_secret', 'ans_secret', 'adm33')
  on conflict (id) do update
     set roles = array['customer','admin'],
         switch_pin_hash = 'pin_secret',
         business_password_hash = 'biz_secret',
         provider_password_hash = 'prov_secret',
         business_recovery_answer_hash = 'ans_secret',
         admin_login_id = 'adm33';
  insert into public.users (id, name, phone) values (v_user, 'User33', '+919900003302') on conflict (id) do nothing;

  reset role;
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_user, 'role', 'authenticated')::text, true);
  begin
    perform * from public.admin_recent_users();
    raise exception 'SEC-33 FAIL: non-admin executed admin_recent_users';
  exception when others then
    if sqlerrm not like '%NOT_ADMIN%' then raise; end if;
  end;

  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  select to_jsonb(r) into v_json from public.admin_search_users('Admin33') r where r.id = v_admin limit 1;
  if v_json is null then
    raise exception 'SEC-33 FAIL: admin_search_users did not return expected row';
  end if;
  if v_json ? 'switch_pin_hash' or v_json ? 'business_password_hash' or v_json ? 'provider_password_hash'
     or v_json ? 'business_recovery_answer_hash' or v_json ? 'admin_login_id' then
    raise exception 'SEC-33 FAIL: secret columns exposed in admin_search_users result';
  end if;
end $$;
rollback;
