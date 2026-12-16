-- SEC-31: Prevent any signed-in caller from calling claim_first_admin in a fresh or empty-admin DB.
-- Admin bootstrap is strictly service_role only.

revoke all on function public.claim_first_admin(text) from public, anon, authenticated;
grant execute on function public.claim_first_admin(text) to service_role;
