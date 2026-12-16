-- Rollback for 20261216102000_sec_20_suspended_provider_protection.sql

drop trigger if exists aa_guard_suspended_provider_delete on public.providers;
drop trigger if exists aa_guard_suspended_business_delete on public.businesses;
drop function if exists private.guard_suspended_listing_delete();

drop trigger if exists aa_guard_suspended_owner_listing on public.providers;
drop trigger if exists aa_guard_suspended_owner_listing on public.businesses;
drop function if exists private.guard_suspended_owner_listing();

drop policy if exists del_providers on public.providers;
create policy del_providers on public.providers
  for delete to public
  using (user_id = (select auth.uid())::text);

drop policy if exists del_businesses on public.businesses;
create policy del_businesses on public.businesses
  for delete to public
  using (owner_user_id = (select auth.uid())::text);
