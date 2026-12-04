-- Listing owners propose taxonomy changes without changing the live listing.
create table public.listing_category_change_requests (
  id uuid primary key default gen_random_uuid(),
  business_id text references public.businesses(id) on delete cascade,
  provider_id text references public.providers(id) on delete cascade,
  listing_name text not null,
  current_category_name text,
  requested_category_id text not null references public.categories(id) on delete cascade,
  requested_category_name text not null,
  status text not null default 'PENDING' check (status in ('PENDING', 'APPROVED', 'REJECTED', 'SUPERSEDED')),
  requested_at timestamptz not null default clock_timestamp(),
  reviewed_at timestamptz,
  check ((business_id is null) <> (provider_id is null))
);

create index listing_category_change_pending_idx
  on public.listing_category_change_requests(requested_at) where status = 'PENDING';
create unique index listing_category_business_pending_idx
  on public.listing_category_change_requests(business_id) where status = 'PENDING' and business_id is not null;
create unique index listing_category_provider_pending_idx
  on public.listing_category_change_requests(provider_id) where status = 'PENDING' and provider_id is not null;
create index listing_category_business_history_idx
  on public.listing_category_change_requests(business_id, requested_at desc) where business_id is not null;
create index listing_category_provider_history_idx
  on public.listing_category_change_requests(provider_id, requested_at desc) where provider_id is not null;

alter table public.listing_category_change_requests enable row level security;
revoke all on public.listing_category_change_requests from public, anon, authenticated;
grant select on public.listing_category_change_requests to authenticated;
create policy listing_category_changes_read on public.listing_category_change_requests
  for select to authenticated using (
    (select public.is_admin())
    or exists (select 1 from public.businesses b where b.id = listing_category_change_requests.business_id and b.owner_user_id = (select auth.uid())::text)
    or exists (select 1 from public.providers p where p.id = listing_category_change_requests.provider_id and p.user_id = (select auth.uid())::text)
  );

-- This runs for existing clients that still submit a direct profile PATCH.
-- The trigger name sorts before sync_*_seller_features, so a combined legacy
-- category/page-type edit cannot change the live feature configuration.
create function public.preserve_listing_category_until_review()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := (select auth.uid())::text;
  v_business boolean := tg_table_name = 'businesses';
  v_category public.categories%rowtype;
  v_business_id text;
  v_provider_id text;
  v_name text;
begin
  if v_uid is null or public.is_admin() then return new; end if;

  if new.category_id is distinct from old.category_id then
    if v_business then
      if old.owner_user_id is distinct from v_uid then raise exception 'Only the listing owner can request a category change' using errcode = '42501'; end if;
    elsif old.user_id is distinct from v_uid then
      raise exception 'Only the listing owner can request a category change' using errcode = '42501';
    end if;
    if old.deleted_at is not null then raise exception 'This listing is unavailable'; end if;

    select c.* into v_category from public.categories c
      where c.id = new.category_id and c.status = 'ACTIVE'
        and (c.kind = 'BOTH' or (v_business and c.kind = 'BUSINESS') or (not v_business and c.kind = 'SERVICE'));
    if not found then raise exception 'Choose an available category for this listing'; end if;

    if v_business then
      v_business_id := old.id;
      v_name := new.name;
      new.operating_model := old.operating_model;
      new.fulfillment_capabilities := old.fulfillment_capabilities;
      new.delivery_enabled := old.delivery_enabled;
      new.package_mismatch_dismissed_category := old.package_mismatch_dismissed_category;
    else
      v_provider_id := old.id;
      v_name := new.display_name;
    end if;

    -- The profile UPDATE already locks this listing. Superseding a pending
    -- request retains its history and creates a new ID the reviewer must see.
    update public.listing_category_change_requests
      set status = 'SUPERSEDED'
      where status = 'PENDING' and (business_id = v_business_id or provider_id = v_provider_id)
        and requested_category_id is distinct from v_category.id;
    insert into public.listing_category_change_requests(
      business_id, provider_id, listing_name, current_category_name, requested_category_id, requested_category_name
    ) values (v_business_id, v_provider_id, v_name, old.category_name, v_category.id, v_category.name)
    on conflict do nothing;

    new.category_id := old.category_id;
    new.package_key := old.package_key;
    new.bookings_enabled := old.bookings_enabled;
    new.features_configured := old.features_configured;
    new.enabled_features := old.enabled_features;
  end if;

  new.category_name := old.category_name;
  new.sub_category := old.sub_category;
  return new;
end;
$$;

revoke all on function public.preserve_listing_category_until_review() from public, anon, authenticated;
create trigger preserve_business_category_until_review before update of category_id, category_name, sub_category
  on public.businesses for each row execute function public.preserve_listing_category_until_review();
create trigger preserve_provider_category_until_review before update of category_id, category_name, sub_category
  on public.providers for each row execute function public.preserve_listing_category_until_review();

create function public.review_listing_category_change(p_request_id uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_request public.listing_category_change_requests%rowtype;
  v_category public.categories%rowtype;
  v_uid text := (select auth.uid())::text;
  v_status text := case when p_approve then 'APPROVED' else 'REJECTED' end;
begin
  if v_uid is null or public.is_admin() is distinct from true then
    raise exception 'Only an administrator can review a category change' using errcode = '42501';
  end if;
  if p_approve is null then raise exception 'Choose whether to approve the request'; end if;

  select * into v_request from public.listing_category_change_requests where id = p_request_id and status = 'PENDING';
  if not found then raise exception 'This category request has already changed. Reload the queue'; end if;
  -- Use the listing -> request lock order shared with owner profile updates.
  if v_request.business_id is not null then
    perform 1 from public.businesses where id = v_request.business_id and deleted_at is null for update;
  else
    perform 1 from public.providers where id = v_request.provider_id and deleted_at is null for update;
  end if;
  if not found then raise exception 'This listing is unavailable'; end if;
  select * into v_request from public.listing_category_change_requests where id = p_request_id and status = 'PENDING' for update;
  if not found then raise exception 'This category request has already changed. Reload the queue'; end if;

  if p_approve then
    select c.* into v_category from public.categories c
      where c.id = v_request.requested_category_id and c.status = 'ACTIVE' and
        (c.kind = 'BOTH' or (v_request.business_id is not null and c.kind = 'BUSINESS')
          or (v_request.provider_id is not null and c.kind = 'SERVICE'))
      for share;
    if not found then raise exception 'The requested category is no longer available'; end if;
    if v_request.business_id is not null then
      update public.businesses set category_id = v_category.id, category_name = v_category.name,
        sub_category = '', package_mismatch_dismissed_category = null where id = v_request.business_id;
    else
      update public.providers set category_id = v_category.id, category_name = v_category.name,
        sub_category = '' where id = v_request.provider_id;
    end if;
  end if;

  update public.listing_category_change_requests
    set status = v_status, reviewed_at = now()
    where id = p_request_id;
  insert into public.admin_actions(admin_user_id, action, target_type, target_id, details)
    values (v_uid, 'UPDATE', 'listing_category_change_requests', p_request_id::text, jsonb_strip_nulls(jsonb_build_object(
      'business_id', v_request.business_id, 'provider_id', v_request.provider_id,
      'requested_category_id', v_request.requested_category_id,
      'changes', jsonb_build_object('status', jsonb_build_object('from', 'PENDING', 'to', v_status))
    )));
end;
$$;

revoke all on function public.review_listing_category_change(uuid, boolean) from public, anon;
grant execute on function public.review_listing_category_change(uuid, boolean) to authenticated;
