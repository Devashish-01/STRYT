-- Rolled-back verification for SEC-31
begin;
do $$
begin
  set local role authenticated;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000003101","role":"authenticated"}', true);
  begin
    perform public.claim_first_admin('rogue');
    raise exception 'SEC-31 FAIL: authenticated user executed claim_first_admin';
  exception when insufficient_privilege then
    null;
  end;
end $$;
rollback;
