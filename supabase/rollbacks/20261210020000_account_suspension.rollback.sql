-- Rollback for 20261210020000_account_suspension.sql.
-- Lifts every suspension first (clears the auth sign-in block), then removes the functions and the table.
-- Sessions that suspension ended are not restored: those people simply sign in again.
update auth.users u set banned_until = null
  from public.account_suspensions s
 where u.id::text = s.user_id;

drop function if exists public.admin_suspend_user(text, text);
drop function if exists public.admin_unsuspend_user(text);
drop table if exists public.account_suspensions;

notify pgrst, 'reload schema';
