-- Rollback for 20261216101000_sec_10_staff_scope_enforcement.sql

drop policy if exists read_bulk_deal_pledges on public.bulk_deal_pledges;
create policy read_bulk_deal_pledges on public.bulk_deal_pledges
  for select to authenticated
  using (
    (user_id = (select auth.uid())::text)
    or exists (
      select 1 from public.bulk_deals d
       where d.id = bulk_deal_pledges.deal_id
         and public.has_business_access(d.business_id, (select auth.uid())::text)
    )
    or public.is_admin((select auth.uid())::text)
  );

drop policy if exists read_bulk_deal_tokens on public.bulk_deal_tokens;
create policy read_bulk_deal_tokens on public.bulk_deal_tokens
  for select to authenticated
  using (
    (holder_user_id = (select auth.uid())::text)
    or (issuer_user_id = (select auth.uid())::text)
    or (business_id is not null and public.has_business_access(business_id, (select auth.uid())::text))
    or public.is_admin((select auth.uid())::text)
  );

drop policy if exists stories_delete_own on public.stories;
create policy stories_delete_own on public.stories
  for delete to authenticated
  using (
    (owner_type = 'user' and user_id = (select auth.uid())::text)
    or (owner_type = 'business' and public.can_manage_business(owner_id))
    or (owner_type = 'provider' and exists (select 1 from public.providers p where p.id = stories.owner_id and p.user_id = (select auth.uid())::text))
  );

drop policy if exists stories_insert_own on public.stories;
create policy stories_insert_own on public.stories
  for insert to authenticated
  with check (
    user_id = (select auth.uid())::text
    and (
      (owner_type = 'user' and owner_id = (select auth.uid())::text)
      or (owner_type = 'business' and public.can_manage_business(owner_id))
      or (owner_type = 'provider' and exists (select 1 from public.providers p where p.id = stories.owner_id and p.user_id = (select auth.uid())::text))
    )
  );

drop policy if exists stories_update_own on public.stories;
create policy stories_update_own on public.stories
  for update to authenticated
  using (
    (owner_type = 'user' and user_id = (select auth.uid())::text)
    or (owner_type = 'business' and public.can_manage_business(owner_id))
    or (owner_type = 'provider' and exists (select 1 from public.providers p where p.id = stories.owner_id and p.user_id = (select auth.uid())::text))
  )
  with check (
    (owner_type = 'user' and user_id = (select auth.uid())::text)
    or (owner_type = 'business' and public.can_manage_business(owner_id))
    or (owner_type = 'provider' and exists (select 1 from public.providers p where p.id = stories.owner_id and p.user_id = (select auth.uid())::text))
  );
