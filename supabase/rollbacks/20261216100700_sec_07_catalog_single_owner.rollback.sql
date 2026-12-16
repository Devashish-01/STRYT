-- Rollback for 20261216100700_sec_07_catalog_single_owner.sql

alter table public.catalog_items
  drop constraint if exists catalog_items_single_owner;

drop policy if exists delegated_access_catalog on public.catalog_items;
create policy delegated_access_catalog on public.catalog_items
  for all to public
  using (
    public.has_business_scope(business_id, (select auth.uid())::text, 'catalog')
    or (business_id is not null and exists (select 1 from public.businesses b where b.id = catalog_items.business_id and b.owner_user_id = (select auth.uid())::text))
    or (provider_id is not null and exists (select 1 from public.providers p where p.id = catalog_items.provider_id and p.user_id = (select auth.uid())::text))
  )
  with check (
    public.has_business_scope(business_id, (select auth.uid())::text, 'catalog')
    or (business_id is not null and exists (select 1 from public.businesses b where b.id = catalog_items.business_id and b.owner_user_id = (select auth.uid())::text))
    or (provider_id is not null and exists (select 1 from public.providers p where p.id = catalog_items.provider_id and p.user_id = (select auth.uid())::text))
  );
