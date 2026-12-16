-- SEC-07: Prevent catalog items from setting both business_id and provider_id (or neither),
-- and split catalog_items write policies so each owner column is checked independently.

alter table public.catalog_items
  drop constraint if exists catalog_items_single_owner;
alter table public.catalog_items
  add constraint catalog_items_single_owner check (num_nonnulls(business_id, provider_id) = 1);

drop policy if exists delegated_access_catalog on public.catalog_items;
create policy delegated_access_catalog on public.catalog_items
  for all to authenticated
  using (
    (
      business_id is not null
      and provider_id is null
      and (
        public.has_business_scope(business_id, (select auth.uid())::text, 'catalog')
        or exists (
          select 1 from public.businesses b
           where b.id = catalog_items.business_id
             and b.owner_user_id = (select auth.uid())::text
        )
      )
    )
    or (
      provider_id is not null
      and business_id is null
      and exists (
        select 1 from public.providers p
         where p.id = catalog_items.provider_id
           and p.user_id = (select auth.uid())::text
      )
    )
  )
  with check (
    (
      business_id is not null
      and provider_id is null
      and (
        public.has_business_scope(business_id, (select auth.uid())::text, 'catalog')
        or exists (
          select 1 from public.businesses b
           where b.id = catalog_items.business_id
             and b.owner_user_id = (select auth.uid())::text
        )
      )
    )
    or (
      provider_id is not null
      and business_id is null
      and exists (
        select 1 from public.providers p
         where p.id = catalog_items.provider_id
           and p.user_id = (select auth.uid())::text
      )
    )
  );
