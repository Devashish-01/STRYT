-- Rollback SEC-21
revoke all on function public.clear_admin_login_failures(text, text) from public, anon, authenticated, service_role;
drop function if exists public.clear_admin_login_failures(text, text);

revoke all on function public.record_admin_login_failure(text, text) from public, anon, authenticated, service_role;
drop function if exists public.record_admin_login_failure(text, text);

revoke all on function public.check_admin_ip_locked(text) from public, anon, authenticated, service_role;
drop function if exists public.check_admin_ip_locked(text);

drop table if exists private.admin_login_ip_attempts;

grant execute on function public.resolve_admin_email(text) to anon, authenticated, service_role;
