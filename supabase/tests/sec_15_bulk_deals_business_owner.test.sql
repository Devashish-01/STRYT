-- SEC-15 regression & exploit proof (safe: always rolls back)
begin;

do $$
declare
  v_victim_biz text;
  v_victim_owner text;
  v_attacker text;
begin
  select id, owner_user_id into v_victim_biz, v_victim_owner from public.businesses limit 1;
  select id into v_attacker from public.users where id <> v_victim_owner limit 1;
  if v_victim_biz is null or v_attacker is null then
    raise notice 'SEC-15 skipped: need business + distinct attacker user';
    return;
  end if;

  set local session_replication_role = replica; -- fixture only: the feature gate would answer before the policy under test
  update public.businesses set features_configured = false where id = v_victim_biz;
  delete from stryt_plans.members where id = v_victim_biz;
  set local session_replication_role = origin;

  perform set_config('request.jwt.claims', json_build_object('sub', v_attacker, 'role', 'authenticated')::text, true);
  set local role authenticated;

  begin
    insert into public.bulk_deals (id, owner_user_id, business_id, title, regular_price, deposit_amount, moq, status)
    values ('bd_sec15', v_attacker, v_victim_biz, 'Hijacked Deal', 50, 10, 5, 'ACTIVE');
    raise exception 'SEC-15 FAIL: non-owner attached bulk deal to victim shop';
  exception when sqlstate '42501' then
    null;
  end;

  raise notice 'SEC-15 PASS';
end $$;

rollback;
