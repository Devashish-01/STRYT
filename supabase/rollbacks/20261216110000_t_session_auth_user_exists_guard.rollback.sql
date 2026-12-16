-- Rollback T-SESSION: restore original ins_users check and drop helper

drop policy if exists ins_users on public.users;
create policy ins_users on public.users
  for insert
  to authenticated
  with check (id = ((select auth.uid())::text));

drop function if exists public.auth_account_exists();
