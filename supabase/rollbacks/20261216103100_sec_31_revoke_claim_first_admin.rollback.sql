-- Rollback SEC-31
grant execute on function public.claim_first_admin(text) to authenticated, service_role;
