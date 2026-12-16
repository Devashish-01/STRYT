-- Rollback for 20261216101500_sec_15_bulk_deals_business_owner.sql

drop policy if exists write_bulk_deals on public.bulk_deals;
create policy write_bulk_deals on public.bulk_deals
  for all to authenticated
  using ((owner_user_id = (select auth.uid())::text) or public.has_business_scope(business_id, (select auth.uid())::text, 'catalog') or public.is_admin())
  with check ((owner_user_id = (select auth.uid())::text) or public.has_business_scope(business_id, (select auth.uid())::text, 'catalog') or public.is_admin());
