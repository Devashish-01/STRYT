-- SEC-20: Block deleting a suspended business or provider profile and block creating new
-- active listings while the owner has an unresolved suspension.

drop policy if exists del_providers on public.providers;
create policy del_providers on public.providers
  for delete to authenticated
  using (user_id = (select auth.uid())::text and status is distinct from 'SUSPENDED'::public.entity_status);

drop policy if exists del_businesses on public.businesses;
create policy del_businesses on public.businesses
  for delete to authenticated
  using (owner_user_id = (select auth.uid())::text and status is distinct from 'SUSPENDED'::public.entity_status);

create or replace function private.guard_suspended_listing_delete()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if old.status = 'SUSPENDED'::public.entity_status
     and (auth.uid() is not null or coalesce(auth.role(), '') in ('authenticated', 'anon'))
     and coalesce(auth.role(), '') is distinct from 'service_role'
     and not public.is_admin() then
    raise exception 'SUSPENDED_LISTING_CANNOT_BE_DELETED' using errcode = '42501';
  end if;
  return old;
end;
$$;
revoke all on function private.guard_suspended_listing_delete() from public, anon, authenticated;

drop trigger if exists aa_guard_suspended_provider_delete on public.providers;
create trigger aa_guard_suspended_provider_delete
  before delete on public.providers
  for each row execute function private.guard_suspended_listing_delete();

drop trigger if exists aa_guard_suspended_business_delete on public.businesses;
create trigger aa_guard_suspended_business_delete
  before delete on public.businesses
  for each row execute function private.guard_suspended_listing_delete();

-- public.guard_listing_status() is deliberately left unchanged: it must stay SECURITY INVOKER, because its
-- current_user check is what lets owner-called SECURITY DEFINER RPCs (delete_business) change status.

create or replace function private.guard_suspended_owner_listing()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_owner text;
begin
  if auth.uid() is null or coalesce(auth.role(), '') = 'service_role' or public.is_admin() then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if old.status = 'SUSPENDED'::public.entity_status and new.status is distinct from old.status then
      raise exception 'SUSPENDED_LISTING_STATUS_LOCKED' using errcode = '42501';
    end if;
    return new;
  end if;

  -- Branch with IF: a CASE expression resolves both fields, and each table has only one of them.
  if tg_table_name = 'providers' then
    v_owner := new.user_id;
  else
    v_owner := new.owner_user_id;
  end if;

  if v_owner is not null and (
    exists (select 1 from public.providers p where p.user_id = v_owner and p.status = 'SUSPENDED'::public.entity_status)
    or exists (select 1 from public.businesses b where b.owner_user_id = v_owner and b.status = 'SUSPENDED'::public.entity_status)
    or exists (select 1 from public.account_suspensions s where s.user_id = v_owner)
  ) then
    raise exception 'SUSPENDED_OWNER_CANNOT_CREATE_LISTING' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_suspended_owner_listing() from public, anon, authenticated;

drop trigger if exists aa_guard_suspended_owner_listing on public.providers;
create trigger aa_guard_suspended_owner_listing
  before insert or update of status on public.providers
  for each row execute function private.guard_suspended_owner_listing();

drop trigger if exists aa_guard_suspended_owner_listing on public.businesses;
create trigger aa_guard_suspended_owner_listing
  before insert or update of status on public.businesses
  for each row execute function private.guard_suspended_owner_listing();
