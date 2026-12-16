-- Rolled-back verification for SEC-21:
-- Proves anon/authenticated cannot invoke resolve_admin_email or internal rate-limit helpers,
-- while service_role retains access and IP rate limit locks after 15 failures.
begin;
do $$
declare
  v_err text;
  v_locked boolean;
begin
  set local role anon;
  begin
    perform public.resolve_admin_email('admin');
    raise exception 'SEC-21 FAIL: anon was able to execute resolve_admin_email';
  exception when insufficient_privilege then
    null;
  end;

  reset role;
  set local role authenticated;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000021","role":"authenticated"}', true);
  begin
    perform public.resolve_admin_email('admin');
    raise exception 'SEC-21 FAIL: authenticated was able to execute resolve_admin_email';
  exception when insufficient_privilege then
    null;
  end;

  begin
    perform public.record_admin_login_failure('admin', 'test_ip_hash');
    raise exception 'SEC-21 FAIL: authenticated called record_admin_login_failure';
  exception when insufficient_privilege then
    null;
  end;

  reset role;
  set local role service_role;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  for i in 1..15 loop
    perform public.record_admin_login_failure('sec21_probe_id', 'sec21_ip_hash');
  end loop;
  select public.check_admin_ip_locked('sec21_ip_hash') into v_locked;
  if v_locked is distinct from true then
    raise exception 'SEC-21 FAIL: IP was not locked after 15 failures';
  end if;
  perform public.clear_admin_login_failures('sec21_probe_id', 'sec21_ip_hash');
  select public.check_admin_ip_locked('sec21_ip_hash') into v_locked;
  if v_locked is distinct from false then
    raise exception 'SEC-21 FAIL: clear_admin_login_failures did not reset IP lock';
  end if;
end $$;
rollback;
