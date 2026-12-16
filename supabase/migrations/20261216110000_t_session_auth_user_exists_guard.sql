-- T-SESSION: Prevent deleted auth accounts holding an unexpired JWT from re-creating
-- a ghost public.users profile row via ins_users (public.users.id is text without
-- an auth.users FK). Only an existing auth.users account may insert its own row.

create or replace function public.auth_account_exists()
returns boolean
language sql
stable
security definer
set search_path = public
as $function$
  select exists (
    select 1
    from auth.users au
    where au.id = (select auth.uid())
  );
$function$;

revoke all on function public.auth_account_exists() from public, anon;
grant execute on function public.auth_account_exists() to authenticated;

drop policy if exists ins_users on public.users;
create policy ins_users on public.users
  for insert
  to authenticated
  with check (
    id = ((select auth.uid())::text)
    and public.auth_account_exists()
  );
