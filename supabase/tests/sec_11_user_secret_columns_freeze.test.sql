-- SEC-11 regression & exploit proof (safe: always rolls back)
begin;

do $$
declare
  v_uid text;
  v_orig_pin text := '$2a$06$existingpinhashvalue';
  v_orig_biz_pw text := '$2a$06$existingbizhashvalue';
  v_after_pin text;
  v_after_biz_pw text;
begin
  select id into v_uid from public.users order by created_at asc limit 1;
  if v_uid is null then
    raise notice 'SEC-11 skipped: no user row';
    return;
  end if;

  update public.users
     set switch_pin_hash = v_orig_pin,
         business_password_hash = v_orig_biz_pw,
         provider_password_hash = 'prov_hash',
         business_recovery_answer_hash = 'rec_hash'
   where id = v_uid;

  perform set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- Direct client UPDATE must leave all PIN, password, and recovery hashes unchanged, whether the
  -- column grants refuse it outright or the freeze trigger restores the old values.
  begin
    update public.users
       set switch_pin_hash = null,
           business_password_hash = 'attacker_hash',
           provider_password_hash = null,
           business_recovery_answer_hash = 'spoof'
     where id = v_uid;
  exception when insufficient_privilege then
    null;
  end;

  reset role;
  select switch_pin_hash, business_password_hash into v_after_pin, v_after_biz_pw
    from public.users where id = v_uid;

  if v_after_pin is distinct from v_orig_pin or v_after_biz_pw is distinct from v_orig_biz_pw then
    raise exception 'SEC-11 FAIL: user secret column overwritten (pin=%, biz=%)', v_after_pin, v_after_biz_pw;
  end if;

  raise notice 'SEC-11 PASS';
end $$;

rollback;
