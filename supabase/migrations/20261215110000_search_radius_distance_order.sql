-- ISSUE-040: Search radius partitioning and unrounded nearest-first ordering.
--
-- Fixes:
--   1. Orders both `search_businesses_nearby` and `search_providers_nearby` strictly by:
--        a) Bucket: local (unrounded spherical ST_Distance <= radius * 1000.0) first (0),
--           farther within listing reach second (1), missing-coord (signed-in named search only) last (2).
--        b) Unrounded exact ST_Distance(..., false) ASC NULLS LAST (so 0.7, 0.9, 1.2, 1.3 km
--           sort strictly nearest-first ahead of name-match tier, matching client Haversine within ~1 cm).
--        c) Name match tier ASC (exact > prefix > contains > catalog) as tie-breaker on equal distance.
--        d) rating_avg DESC NULLS LAST, id ASC for deterministic pagination.
--   2. Excludes missing-coordinate listings from guests and 500 m local buckets cleanly,
--      while allowing signed-in named searches (>= 2 chars) to surface active missing-coordinate
--      listings last (Bucket 2 = Location unavailable).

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
set search_path = public
as $$
declare
  v_effective_radius double precision;
  v_effective_limit  integer;
  v_is_anon          boolean := (auth.role() = 'anon' or auth.uid() is null);
  v_raw_q            text := nullif(regexp_replace(trim(coalesce(in_q, '')), '\s+', ' ', 'g'), '');
  v_esc_q            text;
  v_alnum_q          text;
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

  if v_raw_q is not null then
    v_esc_q := replace(replace(replace(v_raw_q, '\', '\\'), '%', '\%'), '_', '\_');
    v_alnum_q := nullif(regexp_replace(trim(regexp_replace(v_raw_q, '[^[:alnum:]]+', ' ', 'g')), '\s+', ' ', 'g'), '');
    if v_alnum_q is not null then
      v_alnum_q := replace(replace(replace(v_alnum_q, '\', '\\'), '%', '\%'), '_', '\_');
    end if;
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
      or (b.geom is null and not v_is_anon and char_length(v_raw_q) >= 2)
      or (b.geom is not null and (
        (
          ST_DWithin(b.geom, v.pt, (v_effective_radius * 1000.0) + 5.0)
          and ST_Distance(b.geom, v.pt, false) <= v_effective_radius * 1000.0
        )
        or (not v_is_anon and char_length(v_raw_q) >= 2
            and ST_DWithin(b.geom, v.pt, (case when coalesce(b.broadcast_radius, 0) >= 20000 then 20050.0 else greatest(coalesce(b.broadcast_radius, 0), 0) end) * 1000.0))
      ))
    )
    and (
      v_esc_q is null
      or b.name ilike '%' || v_esc_q || '%' escape '\'
      or (v_alnum_q is not null and regexp_replace(trim(regexp_replace(b.name, '[^[:alnum:]]+', ' ', 'g')), '\s+', ' ', 'g') ilike '%' || v_alnum_q || '%' escape '\')
      or b.category_name ilike '%' || v_esc_q || '%' escape '\'
      or coalesce(b.sub_category, '') ilike '%' || v_esc_q || '%' escape '\'
      or exists (
        select 1 from public.catalog_items ci
        where ci.business_id = b.id
          and (ci.name ilike '%' || v_esc_q || '%' escape '\' or coalesce(ci.description, '') ilike '%' || v_esc_q || '%' escape '\')
      )
    )
  order by
    case
      when v.pt is null then 0
      when b.geom is null then 2
      when ST_Distance(b.geom, v.pt, false) <= v_effective_radius * 1000.0 then 0
      else 1
    end asc,
    case when v.pt is not null and b.geom is not null then ST_Distance(b.geom, v.pt, false) end asc nulls last,
    case
      when v_esc_q is null then 0
      when lower(b.name) = lower(v_raw_q) then 0
      when b.name ilike v_esc_q || '%' escape '\' then 1
      when b.name ilike '%' || v_esc_q || '%' escape '\' then 2
      when v_alnum_q is not null and regexp_replace(trim(regexp_replace(b.name, '[^[:alnum:]]+', ' ', 'g')), '\s+', ' ', 'g') ilike '%' || v_alnum_q || '%' escape '\' then 2
      else 3
    end asc,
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
set search_path = public
as $$
declare
  v_effective_radius double precision;
  v_effective_limit  integer;
  v_is_anon          boolean := (auth.role() = 'anon' or auth.uid() is null);
  v_raw_q            text := nullif(regexp_replace(trim(coalesce(in_q, '')), '\s+', ' ', 'g'), '');
  v_esc_q            text;
  v_alnum_q          text;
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

  if v_raw_q is not null then
    v_esc_q := replace(replace(replace(v_raw_q, '\', '\\'), '%', '\%'), '_', '\_');
    v_alnum_q := nullif(regexp_replace(trim(regexp_replace(v_raw_q, '[^[:alnum:]]+', ' ', 'g')), '\s+', ' ', 'g'), '');
    if v_alnum_q is not null then
      v_alnum_q := replace(replace(replace(v_alnum_q, '\', '\\'), '%', '\%'), '_', '\_');
    end if;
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
      or (p.geom is null and not v_is_anon and char_length(v_raw_q) >= 2)
      or (p.geom is not null and (
        (
          ST_DWithin(p.geom, v.pt, (v_effective_radius * 1000.0) + 5.0)
          and ST_Distance(p.geom, v.pt, false) <= v_effective_radius * 1000.0
        )
        or (not v_is_anon and char_length(v_raw_q) >= 2
            and ST_DWithin(p.geom, v.pt, (case when coalesce(p.service_radius_km, 0) >= 20000 then 20050.0 else greatest(coalesce(p.service_radius_km, 0), 0) end) * 1000.0))
      ))
    )
    and (
      v_esc_q is null
      or p.display_name ilike '%' || v_esc_q || '%' escape '\'
      or (v_alnum_q is not null and regexp_replace(trim(regexp_replace(p.display_name, '[^[:alnum:]]+', ' ', 'g')), '\s+', ' ', 'g') ilike '%' || v_alnum_q || '%' escape '\')
      or p.category_name ilike '%' || v_esc_q || '%' escape '\'
      or coalesce(p.sub_category, '') ilike '%' || v_esc_q || '%' escape '\'
      or exists (
        select 1 from public.catalog_items ci
        where ci.provider_id = p.id
          and (ci.name ilike '%' || v_esc_q || '%' escape '\' or coalesce(ci.description, '') ilike '%' || v_esc_q || '%' escape '\')
      )
    )
  order by
    case
      when v.pt is null then 0
      when p.geom is null then 2
      when ST_Distance(p.geom, v.pt, false) <= v_effective_radius * 1000.0 then 0
      else 1
    end asc,
    case when v.pt is not null and p.geom is not null then ST_Distance(p.geom, v.pt, false) end asc nulls last,
    case
      when v_esc_q is null then 0
      when lower(p.display_name) = lower(v_raw_q) then 0
      when p.display_name ilike v_esc_q || '%' escape '\' then 1
      when p.display_name ilike '%' || v_esc_q || '%' escape '\' then 2
      when v_alnum_q is not null and regexp_replace(trim(regexp_replace(p.display_name, '[^[:alnum:]]+', ' ', 'g')), '\s+', ' ', 'g') ilike '%' || v_alnum_q || '%' escape '\' then 2
      else 3
    end asc,
    p.rating_avg desc nulls last,
    p.id asc
  limit v_effective_limit
  offset greatest(coalesce(in_offset, 0), 0);
end;
$$;

revoke all on function public.search_providers_nearby(text, double precision, double precision, double precision, integer, integer) from public;
grant execute on function public.search_providers_nearby(text, double precision, double precision, double precision, integer, integer) to anon, authenticated, service_role;
