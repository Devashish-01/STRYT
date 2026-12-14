-- Rollback for 20261214200000_release_issue_001_011_gaps.sql.
-- Drops the registration confirmation triggers/helper and restores 20261214110000 search RPCs +
-- 20261005 / 20261007 appointment functions.

drop trigger if exists trg_notify_listing_submitted on public.businesses;
drop trigger if exists trg_notify_listing_submitted on public.providers;
drop function if exists private.notify_listing_submitted();
drop function if exists private.business_supports_commerce(text);

create or replace function public.search_businesses_nearby(
  in_q text,
  in_lng double precision default null,
  in_lat double precision default null,
  in_radius_km double precision default 25,
  in_limit integer default 20,
  in_offset integer default 0
)
returns setof public.businesses
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_effective_radius double precision;
  v_effective_limit  integer;
  v_is_anon          boolean := (auth.role() = 'anon' or auth.uid() is null);
  v_clean_q          text := nullif(trim(coalesce(in_q, '')), '');
begin
  if v_is_anon and (in_lat is null or in_lng is null) then
    return;
  end if;
  if in_lat is not null and (in_lat < -90 or in_lat > 90) then
    raise exception 'INVALID_COORDINATES';
  end if;
  if in_lng is not null and (in_lng < -180 or in_lng > 180) then
    raise exception 'INVALID_COORDINATES';
  end if;

  if v_is_anon then
    v_effective_radius := least(greatest(coalesce(in_radius_km, 1.0), 0.05), 1.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 20), 1), 25);
  else
    v_effective_radius := least(greatest(coalesce(in_radius_km, 50.0), 0.05), 20000.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 20), 1), 100);
  end if;

  return query
  with viewer as (
    select case
      when in_lat is null or in_lng is null then null
      else ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography
    end as pt
  )
  select b.*
  from public.businesses b
  cross join viewer v
  where b.status = 'ACTIVE'
    and b.owner_enabled = true
    and b.deleted_at is null
    and (
      v.pt is null
      or (b.geom is not null and (
        ST_DWithin(b.geom, v.pt, v_effective_radius * 1000)
        or (not v_is_anon and char_length(v_clean_q) >= 2
            and ST_DWithin(b.geom, v.pt, least(coalesce(b.broadcast_radius, 0), 20000) * 1000))
      ))
    )
    and (
      v_clean_q is null
      or b.name ilike '%' || v_clean_q || '%'
      or b.category_name ilike '%' || v_clean_q || '%'
      or coalesce(b.sub_category, '') ilike '%' || v_clean_q || '%'
      or exists (
        select 1 from public.catalog_items ci
        where ci.business_id = b.id
          and (ci.name ilike '%' || v_clean_q || '%' or coalesce(ci.description, '') ilike '%' || v_clean_q || '%')
      )
    )
  order by
    case when v.pt is not null and b.geom is not null then ST_Distance(b.geom, v.pt) end asc nulls last,
    b.rating_avg desc nulls last,
    b.id asc
  limit v_effective_limit
  offset greatest(coalesce(in_offset, 0), 0);
end;
$$;

revoke all on function public.search_businesses_nearby(text, double precision, double precision, double precision, integer, integer) from public;
grant execute on function public.search_businesses_nearby(text, double precision, double precision, double precision, integer, integer) to anon, authenticated, service_role;

create or replace function public.search_providers_nearby(
  in_q text,
  in_lng double precision default null,
  in_lat double precision default null,
  in_radius_km double precision default 25,
  in_limit integer default 20,
  in_offset integer default 0
)
returns setof public.providers
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_effective_radius double precision;
  v_effective_limit  integer;
  v_is_anon          boolean := (auth.role() = 'anon' or auth.uid() is null);
  v_clean_q          text := nullif(trim(coalesce(in_q, '')), '');
begin
  if v_is_anon and (in_lat is null or in_lng is null) then
    return;
  end if;
  if in_lat is not null and (in_lat < -90 or in_lat > 90) then
    raise exception 'INVALID_COORDINATES';
  end if;
  if in_lng is not null and (in_lng < -180 or in_lng > 180) then
    raise exception 'INVALID_COORDINATES';
  end if;

  if v_is_anon then
    v_effective_radius := least(greatest(coalesce(in_radius_km, 1.0), 0.05), 1.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 20), 1), 25);
  else
    v_effective_radius := least(greatest(coalesce(in_radius_km, 50.0), 0.05), 20000.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 20), 1), 100);
  end if;

  return query
  with viewer as (
    select case
      when in_lat is null or in_lng is null then null
      else ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography
    end as pt
  )
  select p.*
  from public.providers p
  cross join viewer v
  where p.status = 'ACTIVE'
    and p.owner_enabled = true
    and p.deleted_at is null
    and (
      v.pt is null
      or (p.geom is not null and (
        ST_DWithin(p.geom, v.pt, v_effective_radius * 1000)
        or (not v_is_anon and char_length(v_clean_q) >= 2
            and ST_DWithin(p.geom, v.pt, least(coalesce(p.service_radius_km, 0), 20000) * 1000))
      ))
    )
    and (
      v_clean_q is null
      or p.display_name ilike '%' || v_clean_q || '%'
      or p.category_name ilike '%' || v_clean_q || '%'
      or coalesce(p.sub_category, '') ilike '%' || v_clean_q || '%'
      or exists (
        select 1 from public.catalog_items ci
        where ci.provider_id = p.id
          and (ci.name ilike '%' || v_clean_q || '%' or coalesce(ci.description, '') ilike '%' || v_clean_q || '%')
      )
    )
  order by
    case when v.pt is not null and p.geom is not null then ST_Distance(p.geom, v.pt) end asc nulls last,
    p.rating_avg desc nulls last,
    p.id asc
  limit v_effective_limit
  offset greatest(coalesce(in_offset, 0), 0);
end;
$$;

revoke all on function public.search_providers_nearby(text, double precision, double precision, double precision, integer, integer) from public;
grant execute on function public.search_providers_nearby(text, double precision, double precision, double precision, integer, integer) to anon, authenticated, service_role;

-- Restore pre-20261214200000 appointment_create / appointment_create_walk_in_payment bodies by
-- re-applying supabase/migrations/20261005_delivery_order_lifecycle.sql §5 and
-- supabase/migrations/20261007_instore_order_items.sql §2 if rolling back.
