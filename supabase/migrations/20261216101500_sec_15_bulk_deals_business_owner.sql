-- SEC-15: Require ownership or 'catalog' scope on business_id whenever a bulk deal attaches to a shop.
-- Stops an attacker setting owner_user_id = auth.uid() with a victim business_id.

drop policy if exists write_bulk_deals on public.bulk_deals;
create policy write_bulk_deals on public.bulk_deals
  for all to authenticated
  using (
    (business_id is null and owner_user_id = (select auth.uid())::text)
    or (business_id is not null and public.has_business_scope(business_id, (select auth.uid())::text, 'catalog'))
    or public.is_admin()
  )
  with check (
    (business_id is null and owner_user_id = (select auth.uid())::text)
    or (business_id is not null and public.has_business_scope(business_id, (select auth.uid())::text, 'catalog'))
    or public.is_admin()
  );
