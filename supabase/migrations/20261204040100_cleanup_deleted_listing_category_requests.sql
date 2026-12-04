-- Soft deletion keeps the listing row, so it needs an explicit queue cleanup.
-- Preserve terminal review history and close older pending rows from the rollout.
create function public.supersede_deleted_listing_category_changes()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_table_name = 'businesses' then
    update public.listing_category_change_requests set status = 'SUPERSEDED'
    where business_id = new.id and status = 'PENDING';
  else
    update public.listing_category_change_requests set status = 'SUPERSEDED'
    where provider_id = new.id and status = 'PENDING';
  end if;
  return new;
end;
$$;

revoke all on function public.supersede_deleted_listing_category_changes() from public, anon, authenticated;

create trigger supersede_deleted_business_category_changes
  after update of deleted_at on public.businesses
  for each row when (old.deleted_at is null and new.deleted_at is not null)
  execute function public.supersede_deleted_listing_category_changes();

create trigger supersede_deleted_provider_category_changes
  after update of deleted_at on public.providers
  for each row when (old.deleted_at is null and new.deleted_at is not null)
  execute function public.supersede_deleted_listing_category_changes();

update public.listing_category_change_requests r
set status = 'SUPERSEDED'
where r.status = 'PENDING' and (
  exists (select 1 from public.businesses b where b.id = r.business_id and b.deleted_at is not null)
  or exists (select 1 from public.providers p where p.id = r.provider_id and p.deleted_at is not null)
);

notify pgrst, 'reload schema';
