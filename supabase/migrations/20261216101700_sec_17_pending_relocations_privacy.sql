-- SEC-17: Isolate pending business relocation coordinates (pending_lat, pending_lng) into
-- RLS-protected public.listing_pending_relocations and clear them from public.businesses.

create table if not exists public.listing_pending_relocations (
  business_id text primary key references public.businesses(id) on delete cascade,
  owner_user_id text not null references public.users(id) on delete cascade,
  pending_lat double precision not null,
  pending_lng double precision not null,
  requested_at timestamptz not null default now()
);
alter table public.listing_pending_relocations enable row level security;
revoke all on table public.listing_pending_relocations from public, anon, authenticated;
grant select on table public.listing_pending_relocations to authenticated, service_role;

drop policy if exists lpr_select_owner_or_admin on public.listing_pending_relocations;
create policy lpr_select_owner_or_admin on public.listing_pending_relocations
  for select to authenticated
  using (owner_user_id = (select auth.uid())::text or public.is_admin());

-- Backfill any existing staged coordinates and clear them from public.businesses.
insert into public.listing_pending_relocations (
  business_id, owner_user_id, pending_lat, pending_lng, requested_at
)
select b.id, b.owner_user_id, b.pending_lat, b.pending_lng, coalesce(b.pending_location_requested_at, now())
  from public.businesses b
 where b.owner_user_id is not null
   and b.pending_lat is not null
   and b.pending_lng is not null
on conflict (business_id) do update
   set owner_user_id = excluded.owner_user_id,
       pending_lat = excluded.pending_lat,
       pending_lng = excluded.pending_lng,
       requested_at = excluded.requested_at;

update public.businesses
   set pending_lat = null,
       pending_lng = null
 where pending_lat is not null or pending_lng is not null;

create or replace function private.sync_pending_relocation()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.pending_lat is not null and new.pending_lng is not null then
    insert into public.listing_pending_relocations (
      business_id, owner_user_id, pending_lat, pending_lng, requested_at
    ) values (
      new.id, new.owner_user_id, new.pending_lat, new.pending_lng, coalesce(new.pending_location_requested_at, now())
    )
    on conflict (business_id) do update
       set owner_user_id = excluded.owner_user_id,
           pending_lat = excluded.pending_lat,
           pending_lng = excluded.pending_lng,
           requested_at = excluded.requested_at;
    new.pending_lat := null;
    new.pending_lng := null;
  elsif tg_op = 'UPDATE' and old.location_review_status = 'PENDING' and new.location_review_status = 'NONE' then
    delete from public.listing_pending_relocations where business_id = new.id;
  end if;
  return new;
end;
$$;
revoke all on function private.sync_pending_relocation() from public, anon, authenticated;

drop trigger if exists zy_sync_pending_relocation on public.businesses;
create trigger zy_sync_pending_relocation
  before insert or update on public.businesses
  for each row execute function private.sync_pending_relocation();

create or replace function public.admin_pending_relocations()
returns table(
  id text,
  name text,
  cover_image text,
  lat double precision,
  lng double precision,
  pending_lat double precision,
  pending_lng double precision,
  owner_user_id text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;

  return query
    select b.id,
           b.name,
           b.cover_image,
           coalesce(lpc.lat, b.lat) as lat,
           coalesce(lpc.lng, b.lng) as lng,
           lpr.pending_lat,
           lpr.pending_lng,
           b.owner_user_id
      from public.businesses b
      join public.listing_pending_relocations lpr on lpr.business_id = b.id
      left join public.listing_private_contacts lpc on lpc.target_type = 'BUSINESS' and lpc.target_id = b.id
     where b.location_review_status = 'PENDING'
     order by coalesce(b.pending_location_requested_at, lpr.requested_at) asc;
end;
$$;
revoke all on function public.admin_pending_relocations() from public, anon;
grant execute on function public.admin_pending_relocations() to authenticated, service_role;

create or replace function public.admin_approve_relocation(p_business_id text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reloc public.listing_pending_relocations%rowtype;
  v_owner text;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;

  select * into v_reloc from public.listing_pending_relocations where business_id = p_business_id for update;
  if not found then
    raise exception 'NO_PENDING_RELOCATION';
  end if;

  update public.businesses
     set lat = v_reloc.pending_lat,
         lng = v_reloc.pending_lng,
         pending_lat = null,
         pending_lng = null,
         location_review_status = 'NONE',
         pending_location_requested_at = null
   where id = p_business_id
  returning owner_user_id into v_owner;

  delete from public.listing_pending_relocations where business_id = p_business_id;
  return v_owner;
end;
$$;
revoke all on function public.admin_approve_relocation(text) from public, anon;
grant execute on function public.admin_approve_relocation(text) to authenticated, service_role;

create or replace function public.admin_reject_relocation(p_business_id text, p_reason text default null::text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_owner text;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;

  update public.businesses
     set pending_lat = null,
         pending_lng = null,
         location_review_status = 'NONE',
         pending_location_requested_at = null
   where id = p_business_id
  returning owner_user_id into v_owner;

  delete from public.listing_pending_relocations where business_id = p_business_id;
  return v_owner;
end;
$$;
revoke all on function public.admin_reject_relocation(text, text) from public, anon;
grant execute on function public.admin_reject_relocation(text, text) to authenticated, service_role;
