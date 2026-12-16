-- Rollback SEC-33
drop function if exists public.admin_recent_users();
create function public.admin_recent_users()
returns setof users
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
begin
  if not exists (select 1 from public.users where id = auth.uid()::text and 'admin' = any(roles)) then
    raise exception 'NOT_ADMIN';
  end if;
  return query select * from public.users order by created_at desc limit 30;
end $function$;
revoke all on function public.admin_recent_users() from public, anon;
grant execute on function public.admin_recent_users() to authenticated, service_role;

drop function if exists public.admin_search_users(text);
create function public.admin_search_users(term text)
returns setof users
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
begin
  if not exists (select 1 from public.users where id = auth.uid()::text and 'admin' = any(roles)) then
    raise exception 'NOT_ADMIN';
  end if;
  return query
    select * from public.users
    where name ilike '%' || term || '%'
       or phone ilike '%' || term || '%'
       or email ilike '%' || term || '%'
    limit 20;
end $function$;
revoke all on function public.admin_search_users(text) from public, anon;
grant execute on function public.admin_search_users(text) to authenticated, service_role;
