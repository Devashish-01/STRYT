-- Account suspension for reported users (owner decision 2026-12-10).
--
-- Until now a report about a PERSON could only be dismissed: shops and providers could be suspended, people could not.
-- An admin can now suspend an account with a reason. Suspension:
--   * records who, why and when in public.account_suspensions (the person can read their own row, admins all rows);
--   * blocks sign-in at the auth layer (auth.users.banned_until), so Google, phone and password sign-in all refuse;
--   * ends every session the account has (auth.sessions, refresh tokens cascade), so no device can refresh;
--   * closes the open reports about that person as ACTION_TAKEN and writes the decision to admin_actions.
-- Lifting it reverses the block and the record. Nothing the person made is deleted: their content stays subject to the
-- normal per-item moderation, and their data is still covered by the retention and deletion policies.
-- Admin accounts cannot be suspended here, and nobody can suspend themself.

create table if not exists public.account_suspensions (
  user_id      text primary key references public.users(id) on delete cascade,
  reason       text not null check (char_length(btrim(reason)) between 5 and 500),
  suspended_by text not null,
  suspended_at timestamptz not null default now()
);

comment on table public.account_suspensions is
  'Accounts an admin has suspended (one row per account). Written only by admin_suspend_user / admin_unsuspend_user.';

alter table public.account_suspensions enable row level security;

drop policy if exists account_suspensions_read on public.account_suspensions;
create policy account_suspensions_read on public.account_suspensions
  for select to authenticated
  using (user_id = (select auth.uid())::text or public.is_admin());

revoke all on public.account_suspensions from public, anon, authenticated;
grant select on public.account_suspensions to authenticated;

create or replace function public.admin_suspend_user(p_user_id text, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin  text := (select auth.uid())::text;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if v_admin is null or not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_user_id is null or p_user_id = v_admin then
    raise exception 'CANNOT_SUSPEND_SELF';
  end if;
  if not exists (select 1 from public.users where id = p_user_id) then
    raise exception 'USER_NOT_FOUND';
  end if;
  if exists (select 1 from public.users where id = p_user_id and roles && array['admin', 'super_admin']::text[]) then
    raise exception 'CANNOT_SUSPEND_ADMIN';
  end if;
  if char_length(v_reason) < 5 or char_length(v_reason) > 500 then
    raise exception 'REASON_REQUIRED';
  end if;

  insert into public.account_suspensions (user_id, reason, suspended_by)
  values (p_user_id, v_reason, v_admin)
  on conflict (user_id) do update
    set reason = excluded.reason, suspended_by = excluded.suspended_by, suspended_at = now();

  -- Auth refuses every sign-in and token refresh while banned_until is in the future. A finite far-future date, not
  -- 'infinity', because the auth server reads this column into a Go time value.
  update auth.users set banned_until = now() + interval '100 years' where id::text = p_user_id;
  delete from auth.sessions where user_id::text = p_user_id;

  update public.reports set status = 'ACTION_TAKEN'
   where target_type = 'USER' and target_id = p_user_id and status in ('OPEN', 'REVIEWING');

  insert into public.admin_actions (admin_user_id, action, target_type, target_id, details)
  values (v_admin, 'SUSPEND', 'users', p_user_id, jsonb_build_object('reason', v_reason));
end
$$;

create or replace function public.admin_unsuspend_user(p_user_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin text := (select auth.uid())::text;
begin
  if v_admin is null or not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  delete from public.account_suspensions where user_id = p_user_id;
  if not found then
    raise exception 'NOT_SUSPENDED';
  end if;
  update auth.users set banned_until = null where id::text = p_user_id;
  insert into public.admin_actions (admin_user_id, action, target_type, target_id, details)
  values (v_admin, 'UNSUSPEND', 'users', p_user_id, '{}'::jsonb);
end
$$;

revoke all on function public.admin_suspend_user(text, text) from public, anon;
revoke all on function public.admin_unsuspend_user(text) from public, anon;
grant execute on function public.admin_suspend_user(text, text) to authenticated;
grant execute on function public.admin_unsuspend_user(text) to authenticated;

notify pgrst, 'reload schema';
