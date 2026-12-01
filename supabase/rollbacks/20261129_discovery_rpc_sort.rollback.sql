-- Rollback: 20261129_discovery_rpc_sort.rollback.sql
-- Restores the 7-argument businesses_nearby and providers_nearby signatures
-- from 20261024_harden_geofence_discovery.sql.

drop function if exists public.businesses_nearby(
  double precision,
  double precision,
  double precision,
  text,
  integer,
  integer,
  text[],
  text
);

drop function if exists public.providers_nearby(
  double precision,
  double precision,
  double precision,
  text,
  integer,
  integer,
  text[],
  text
);

create or replace function public.businesses_nearby(
  in_lng          double precision,
  in_lat          double precision,
  in_radius_km    double precision default 50,
  in_category     text default null,
  in_limit        int default 20,
  in_offset       int default 0,
  in_category_ids text[] default null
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
begin
  if in_lat is null or in_lng is null then
    return;
  end if;

  if in_lat < -90 or in_lat > 90 or in_lng < -180 or in_lng > 180 then
    raise exception 'INVALID_COORDINATES';
  end if;

  if v_is_anon then
    v_effective_radius := least(greatest(coalesce(in_radius_km, 1.0), 0.05), 1.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 20), 1), 25);
  else
    v_effective_radius := least(greatest(coalesce(in_radius_km, 50.0), 0.05), 50.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 20), 1), 100);
  end if;

  return query
  select b.*
  from public.businesses b
  where b.status = 'ACTIVE'
    and b.owner_enabled = true
    and b.deleted_at is null
    and b.geom is not null
    and (in_category is null or b.category_id = in_category)
    and (in_category_ids is null or b.category_id = any(in_category_ids))
    and ST_DWithin(
      b.geom,
      ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography,
      v_effective_radius * 1000
    )
  order by ST_Distance(b.geom, ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography) asc
  limit v_effective_limit
  offset greatest(coalesce(in_offset, 0), 0);
end;
$$;

revoke all on function public.businesses_nearby(
  double precision, double precision, double precision, text, integer, integer, text[]
) from public;
grant execute on function public.businesses_nearby(
  double precision, double precision, double precision, text, integer, integer, text[]
) to anon, authenticated, service_role;

create or replace function public.providers_nearby(
  in_lng          double precision,
  in_lat          double precision,
  in_radius_km    double precision default 50,
  in_category     text default null,
  in_limit        int default 20,
  in_offset       int default 0,
  in_category_ids text[] default null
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
begin
  if in_lat is null or in_lng is null then
    return;
  end if;

  if in_lat < -90 or in_lat > 90 or in_lng < -180 or in_lng > 180 then
    raise exception 'INVALID_COORDINATES';
  end if;

  if v_is_anon then
    v_effective_radius := least(greatest(coalesce(in_radius_km, 1.0), 0.05), 1.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 20), 1), 25);
  else
    v_effective_radius := least(greatest(coalesce(in_radius_km, 50.0), 0.05), 50.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 20), 1), 100);
  end if;

  return query
  select p.*
  from public.providers p
  where p.status = 'ACTIVE'
    and p.owner_enabled = true
    and p.deleted_at is null
    and p.geom is not null
    and (in_category is null or p.category_id = in_category)
    and (in_category_ids is null or p.category_id = any(in_category_ids))
    and ST_DWithin(
      p.geom,
      ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography,
      v_effective_radius * 1000
    )
  order by ST_Distance(p.geom, ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography) asc
  limit v_effective_limit
  offset greatest(coalesce(in_offset, 0), 0);
end;
$$;

revoke all on function public.providers_nearby(
  double precision, double precision, double precision, text, integer, integer, text[]
) from public;
grant execute on function public.providers_nearby(
  double precision, double precision, double precision, text, integer, integer, text[]
) to anon, authenticated, service_role;
