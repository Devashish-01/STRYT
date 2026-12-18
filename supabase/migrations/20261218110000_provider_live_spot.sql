-- ISSUE-051: a provider's posts and stories travel with the provider.
--
-- Decisions (owner, 2026-12-18): a provider's posts and stories are always shown at the provider's current spot, never
-- pinned to a place; when the provider goes offline they stay at the last spot where the provider was online; the spot
-- is approximate (about 1 km grid), updated only while the app is open and only the latest one is kept (no background
-- location, so no new Google Play location review); opt-in, with "hide me now" and a server kill switch.
--
--  1. platform_switches        a small table of server kill switches ('provider_live_spot' for this feature).
--  2. provider_live_spots      ONE row per provider: consent flag, latest spot (1 km grid), home-zone flag.
--  3. RPCs                     provider_live_spot_set_enabled / _update / _status (owner only), provider_content_context
--                              (labels: "Last active", "Outside their service area").
--  4. community_posts_nearby, stories_nearby, providers_nearby
--       - a provider's post/story/listing sits at the live (or last online) spot, else the provider's base spot;
--       - a provider keeps their own reach (service_radius_km, 5 km if unset), except on World radius (20000 km),
--         where every provider and their content show, nearest first;
--       - distance bands (<1, 1-3, 3-10, 10-50 km, farther), newest first inside each band;
--       - a provider's post leaves the feed after 7 days (it stays on the profile);
--       - a story with no location is no longer shown to every signed-in user: only to its owner, people who follow
--         the owner and close friends.
--     Function bodies are 20261214110000 (identical to staging on 2026-12-18) with those changes only. The return types
--     are unchanged, so older app versions keep working.
-- Rollback: supabase/rollbacks/20261218110000_provider_live_spot.rollback.sql
-- Test:     supabase/tests/provider_live_spot.test.sql

-- 1. Kill switches ------------------------------------------------------------------------------------------------
create table if not exists public.platform_switches (
  key        text primary key,
  enabled    boolean not null default true,
  note       text,
  updated_at timestamptz not null default now()
);
alter table public.platform_switches enable row level security;
revoke all on table public.platform_switches from public, anon, authenticated;
grant select on table public.platform_switches to anon, authenticated;
grant all on table public.platform_switches to service_role;
drop policy if exists platform_switches_read on public.platform_switches;
create policy platform_switches_read on public.platform_switches for select to anon, authenticated using (true);
insert into public.platform_switches (key, enabled, note)
values ('provider_live_spot', true, 'ISSUE-051: set enabled=false to stop using providers'' live spots at once (everything falls back to the base spot)')
on conflict (key) do nothing;

-- 2. One live spot per provider -----------------------------------------------------------------------------------
create table if not exists public.provider_live_spots (
  provider_id  text primary key references public.providers(id) on delete cascade,
  enabled      boolean not null default false,        -- the provider's consent ("Posts and stories travel with me")
  consented_at timestamptz,
  lat          double precision,                      -- centre of a ~1 km grid cell, never the raw position
  lng          double precision,
  geom         geography(Point, 4326),
  in_home_zone boolean not null default false,        -- the spot is within 300 m of the provider's base: the base is shown instead
  spot_at      timestamptz,                           -- last time the provider was online (app open) at this spot
  updated_at   timestamptz not null default now()
);
comment on table public.provider_live_spots is
  'ISSUE-051. Latest approximate (1 km grid) spot of a consenting provider, written only by provider_live_spot_update(). One row per provider, no history.';

alter table public.provider_live_spots enable row level security;
revoke all on table public.provider_live_spots from public, anon, authenticated;
grant select on table public.provider_live_spots to anon, authenticated;
grant all on table public.provider_live_spots to service_role;

-- Signed-in people read the (approximate) spot of consenting providers, only while the kill switch is on; the owner
-- always reads their own row. No client writes: everything goes through the RPCs below.
drop policy if exists provider_live_spots_read on public.provider_live_spots;
create policy provider_live_spots_read on public.provider_live_spots for select to authenticated using (
  (
    enabled
    and exists (select 1 from public.platform_switches sw where sw.key = 'provider_live_spot' and sw.enabled)
  )
  or exists (select 1 from public.providers p where p.id = provider_live_spots.provider_id and p.user_id = auth.uid()::text)
);

-- 3. RPCs ---------------------------------------------------------------------------------------------------------
create or replace function public.provider_live_spot_set_enabled(in_provider_id text, in_enabled boolean)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_on  boolean;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode = '28000'; end if;
  if not exists (select 1 from public.providers p where p.id = in_provider_id and p.user_id = v_uid) then
    raise exception 'NOT_PROVIDER_OWNER' using errcode = '42501';
  end if;

  if coalesce(in_enabled, false) then
    select sw.enabled into v_on from public.platform_switches sw where sw.key = 'provider_live_spot';
    if not coalesce(v_on, false) then
      raise exception 'LIVE_SPOT_UNAVAILABLE';
    end if;
    insert into public.provider_live_spots (provider_id, enabled, consented_at, updated_at)
    values (in_provider_id, true, now(), now())
    on conflict (provider_id) do update
      set enabled = true, consented_at = coalesce(public.provider_live_spots.consented_at, now()), updated_at = now();
  else
    -- "Hide me now" / switching it off: forget the spot completely, content falls back to the base spot.
    insert into public.provider_live_spots (provider_id, enabled, updated_at)
    values (in_provider_id, false, now())
    on conflict (provider_id) do update
      set enabled = false, lat = null, lng = null, geom = null, in_home_zone = false, spot_at = null, updated_at = now();
  end if;

  return jsonb_build_object('enabled', coalesce(in_enabled, false));
end;
$$;

create or replace function public.provider_live_spot_update(
  in_provider_id text,
  in_lat         double precision,
  in_lng         double precision,
  in_accuracy_m  double precision default null,
  in_is_mock     boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid   text := auth.uid()::text;
  v_on    boolean;
  v_row   public.provider_live_spots%rowtype;
  v_lat   double precision;
  v_lng   double precision;
  v_new   geography;
  v_base  geography;
  v_km    double precision;
  v_hours double precision;
  v_home  boolean;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode = '28000'; end if;
  if not exists (select 1 from public.providers p where p.id = in_provider_id and p.user_id = v_uid) then
    raise exception 'NOT_PROVIDER_OWNER' using errcode = '42501';
  end if;

  select sw.enabled into v_on from public.platform_switches sw where sw.key = 'provider_live_spot';
  if not coalesce(v_on, false) then
    return jsonb_build_object('status', 'off', 'reason', 'SWITCH');
  end if;

  select * into v_row from public.provider_live_spots where provider_id = in_provider_id for update;
  if not found or not v_row.enabled then
    return jsonb_build_object('status', 'off', 'reason', 'NOT_ENABLED');
  end if;

  if in_lat is null or in_lng is null or in_lat < -90 or in_lat > 90 or in_lng < -180 or in_lng > 180
     or (in_lat = 0 and in_lng = 0) then
    raise exception 'INVALID_COORDINATES';
  end if;
  if coalesce(in_is_mock, false) then
    raise exception 'MOCK_LOCATION';
  end if;
  if in_accuracy_m is not null and in_accuracy_m > 2000 then
    return jsonb_build_object('status', 'skipped', 'reason', 'LOW_ACCURACY');
  end if;

  -- The raw position is never stored: only the centre of its ~1 km grid cell (0.01 degree).
  v_lat := round((in_lat * 100)::numeric) / 100.0;
  v_lng := round((in_lng * 100)::numeric) / 100.0;
  v_new := ST_SetSRID(ST_MakePoint(v_lng, v_lat), 4326)::geography;

  if v_row.geom is not null and v_row.spot_at is not null then
    if v_row.lat = v_lat and v_row.lng = v_lng and v_row.spot_at > now() - interval '2 minutes' then
      return jsonb_build_object('status', 'skipped', 'reason', 'SAME_CELL');
    end if;
    -- Impossible jump (for example 40 km in two minutes): ignore the reading and keep the old spot.
    v_km    := ST_Distance(v_row.geom, v_new) / 1000.0;
    v_hours := greatest(extract(epoch from (now() - v_row.spot_at)) / 3600.0, 1.0 / 3600.0);
    if v_km > 5 and v_km / v_hours > 250 then
      raise exception 'IMPLAUSIBLE_JUMP';
    end if;
  end if;

  select p.geom into v_base from public.providers p where p.id = in_provider_id;
  v_home := v_base is not null and ST_DWithin(v_new, v_base, 300);

  update public.provider_live_spots
     set lat = v_lat, lng = v_lng, geom = v_new, in_home_zone = v_home, spot_at = now(), updated_at = now()
   where provider_id = in_provider_id;

  return jsonb_build_object('status', 'ok', 'in_home_zone', v_home, 'spot_at', now());
end;
$$;

create or replace function public.provider_live_spot_status(in_provider_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_on  boolean;
  v_row public.provider_live_spots%rowtype;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode = '28000'; end if;
  if not exists (select 1 from public.providers p where p.id = in_provider_id and p.user_id = v_uid) then
    raise exception 'NOT_PROVIDER_OWNER' using errcode = '42501';
  end if;
  select sw.enabled into v_on from public.platform_switches sw where sw.key = 'provider_live_spot';
  select * into v_row from public.provider_live_spots where provider_id = in_provider_id;
  return jsonb_build_object(
    'available', coalesce(v_on, false),
    'enabled', coalesce(v_row.enabled, false),
    'spot_at', v_row.spot_at,
    'in_home_zone', coalesce(v_row.in_home_zone, false)
  );
end;
$$;

-- Labels for the lists: how long ago a provider was last active, how far they are, and whether the viewer is outside
-- their service area. Returns the same approximate spot the content is shown at, nothing finer.
create or replace function public.provider_content_context(
  in_provider_ids text[],
  in_lng          double precision,
  in_lat          double precision
)
returns table (
  provider_id          text,
  last_active_at       timestamptz,
  is_live              boolean,
  distance_km          numeric,
  outside_service_area boolean,
  at_base              boolean
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_pt  geography;
  v_on  boolean;
begin
  if auth.uid() is null then raise exception 'NOT_AUTHENTICATED' using errcode = '28000'; end if;
  if in_lat is null or in_lng is null or in_lat < -90 or in_lat > 90 or in_lng < -180 or in_lng > 180 then
    raise exception 'INVALID_COORDINATES';
  end if;
  v_pt := ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography;
  select sw.enabled into v_on from public.platform_switches sw where sw.key = 'provider_live_spot';

  return query
  select p.id,
         case when used.live then ls.spot_at end,
         coalesce(used.live and ls.spot_at > now() - interval '15 minutes', false),
         round((ST_Distance(eff.g, v_pt) / 1000.0)::numeric, 1),
         ST_Distance(eff.g, v_pt) / 1000.0 > coalesce(nullif(p.service_radius_km, 0), 5),
         not used.live
    from public.providers p
    left join public.provider_live_spots ls on ls.provider_id = p.id
    cross join lateral (
      select coalesce(v_on and ls.enabled and ls.geom is not null and not ls.in_home_zone, false) as live
    ) used
    cross join lateral (select case when used.live then ls.geom else p.geom end as g) eff
   where p.id = any (in_provider_ids[1:100])
     and p.status = 'ACTIVE' and p.deleted_at is null
     and eff.g is not null;
end;
$$;

revoke all on function public.provider_live_spot_set_enabled(text, boolean) from public, anon;
revoke all on function public.provider_live_spot_update(text, double precision, double precision, double precision, boolean) from public, anon;
revoke all on function public.provider_live_spot_status(text) from public, anon;
revoke all on function public.provider_content_context(text[], double precision, double precision) from public, anon;
grant execute on function public.provider_live_spot_set_enabled(text, boolean) to authenticated, service_role;
grant execute on function public.provider_live_spot_update(text, double precision, double precision, double precision, boolean) to authenticated, service_role;
grant execute on function public.provider_live_spot_status(text) to authenticated, service_role;
grant execute on function public.provider_content_context(text[], double precision, double precision) to authenticated, service_role;

-- 4. Discovery functions ------------------------------------------------------------------------------------------
create or replace function public.providers_nearby(
  in_lng          double precision,
  in_lat          double precision,
  in_radius_km    double precision default 50,
  in_category     text default null,
  in_limit        int default 20,
  in_offset       int default 0,
  in_category_ids text[] default null,
  in_sort         text default 'nearby'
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
  v_sort             text := lower(coalesce(in_sort, 'nearby'));
  v_pt               geography;
  v_spots_on         boolean := coalesce((select sw.enabled from public.platform_switches sw where sw.key = 'provider_live_spot'), false);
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
    v_effective_radius := least(greatest(coalesce(in_radius_km, 50.0), 0.05), 20000.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 20), 1), 100);
  end if;
  v_pt := ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography;

  return query
  select p.*
  from public.providers p
  left join public.provider_live_spots ls
    on v_spots_on and ls.provider_id = p.id and ls.enabled and ls.geom is not null and not ls.in_home_zone
  cross join lateral (select coalesce(ls.geom, p.geom) as g) eff
  where p.status = 'ACTIVE'
    and p.owner_enabled = true
    and p.deleted_at is null
    and eff.g is not null
    and (in_category is null or p.category_id = in_category)
    and (in_category_ids is null or p.category_id = any(in_category_ids))
    and ST_DWithin(eff.g, v_pt, v_effective_radius * 1000)
  order by
    case when v_sort = 'rating' then coalesce(p.rating_avg, 0) end desc nulls last,
    case when v_sort = 'rating' then coalesce(p.rating_count, 0) end desc nulls last,
    case when v_sort = 'new' then coalesce(p.is_new, false) end desc nulls last,
    case when v_sort = 'new' then p.created_at end desc nulls last,
    ST_Distance(eff.g, v_pt) asc
  limit v_effective_limit
  offset greatest(coalesce(in_offset, 0), 0);
end;
$$;

revoke all on function public.providers_nearby(double precision, double precision, double precision, text, integer, integer, text[], text) from public;
grant execute on function public.providers_nearby(double precision, double precision, double precision, text, integer, integer, text[], text) to anon, authenticated, service_role;

create or replace function public.community_posts_nearby(
  in_lng          double precision,
  in_lat          double precision,
  in_radius_km    double precision default 10,
  in_limit        integer default 50,
  in_offset       integer default 0
)
returns setof public.community_posts
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_effective_radius double precision;
  v_effective_limit  integer;
  v_is_anon          boolean := (auth.role() = 'anon' or auth.uid() is null);
  v_world            boolean;
  v_pt               geography;
  v_spots_on         boolean := coalesce((select sw.enabled from public.platform_switches sw where sw.key = 'provider_live_spot'), false);
begin
  if in_lat is null or in_lng is null then
    return;
  end if;

  if in_lat < -90 or in_lat > 90 or in_lng < -180 or in_lng > 180 then
    raise exception 'INVALID_COORDINATES';
  end if;

  if v_is_anon then
    v_effective_radius := least(greatest(coalesce(in_radius_km, 1.0), 0.05), 1.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 50), 1), 30);
  else
    v_effective_radius := least(greatest(coalesce(in_radius_km, 50.0), 0.05), 20000.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 50), 1), 100);
  end if;
  v_world := not v_is_anon and v_effective_radius >= 20000.0;
  v_pt := ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography;

  return query
  select cp.*
  from public.community_posts cp
  left join public.businesses b
    on cp.author_type = 'business' and b.id = cp.author_ref_id
  left join public.providers p
    on cp.author_type = 'provider' and p.id = cp.author_ref_id
  left join public.provider_live_spots ls
    on v_spots_on and p.id is not null and ls.provider_id = p.id and ls.enabled and ls.geom is not null and not ls.in_home_zone
  -- A provider's post sits where the provider is (live or last online spot, else the base spot); everything else stays put.
  cross join lateral (
    select case when cp.author_type = 'provider' then coalesce(ls.geom, p.geom, cp.geom) else cp.geom end as g
  ) eff
  where eff.g is not null
    and (cp.expires_at is null or cp.expires_at > now())
    -- A provider's post leaves the feed after about 7 days; it stays on the provider's profile.
    and (cp.author_type is distinct from 'provider' or cp.created_at > now() - interval '7 days')
    and ST_DWithin(
      eff.g,
      v_pt,
      case
        -- World shows every provider, nearest first; the app labels the ones outside their service area.
        when cp.author_type = 'provider' and v_world then v_effective_radius
        else least(
          v_effective_radius,
          case
            when cp.author_type = 'business' then greatest(coalesce(nullif(b.broadcast_radius, 0), 5), 0)
            when cp.author_type = 'provider'  then greatest(coalesce(nullif(p.service_radius_km, 0), 5), 0)
            else v_effective_radius
          end
        )
      end * 1000
    )
  order by
    case
      when ST_Distance(eff.g, v_pt) < 1000  then 0
      when ST_Distance(eff.g, v_pt) < 3000  then 1
      when ST_Distance(eff.g, v_pt) < 10000 then 2
      when ST_Distance(eff.g, v_pt) < 50000 then 3
      else 4
    end,
    cp.created_at desc
  limit v_effective_limit
  offset greatest(coalesce(in_offset, 0), 0);
end;
$$;

revoke all on function public.community_posts_nearby(double precision, double precision, double precision, integer, integer) from public;
grant execute on function public.community_posts_nearby(double precision, double precision, double precision, integer, integer) to anon, authenticated, service_role;

create or replace function public.stories_nearby(
  in_lng          double precision,
  in_lat          double precision,
  in_radius_km    double precision default 5,
  in_limit        integer default 50
)
returns setof public.stories
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_effective_radius double precision;
  v_effective_limit  integer;
  v_is_anon          boolean := (auth.role() = 'anon' or auth.uid() is null);
  v_uid              text := auth.uid()::text;
  v_world            boolean;
  v_pt               geography;
  v_spots_on         boolean := coalesce((select sw.enabled from public.platform_switches sw where sw.key = 'provider_live_spot'), false);
begin
  if in_lat is null or in_lng is null then
    return;
  end if;

  if in_lat < -90 or in_lat > 90 or in_lng < -180 or in_lng > 180 then
    raise exception 'INVALID_COORDINATES';
  end if;

  if v_is_anon then
    v_effective_radius := least(greatest(coalesce(in_radius_km, 1.0), 0.05), 1.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 50), 1), 30);
  else
    v_effective_radius := least(greatest(coalesce(in_radius_km, 50.0), 0.05), 20000.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 50), 1), 100);
  end if;
  v_world := not v_is_anon and v_effective_radius >= 20000.0;
  v_pt := ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography;

  return query
  select s.*
  from public.stories s
  left join public.businesses b on s.owner_type = 'business' and b.id = s.owner_id
  left join public.providers  p on s.owner_type = 'provider'  and p.id = s.owner_id
  left join public.provider_live_spots ls
    on v_spots_on and p.id is not null and ls.provider_id = p.id and ls.enabled and ls.geom is not null and not ls.in_home_zone
  cross join lateral (
    select case when s.owner_type = 'provider' then coalesce(ls.geom, p.geom, s.geom) else s.geom end as g
  ) eff
  where s.expires_at > now()
    and (not v_is_anon or eff.g is not null)
    and (
      case
        when eff.g is null then
          -- A story saved without any location is no longer shown to everybody: its owner, the people who follow the
          -- owner, and close friends (the story's own audience rules still apply on top).
          v_uid is not null and (
            s.user_id = v_uid
            or s.visibility = 'close_friends'
            or exists (
              select 1 from public.follows f
               where f.follower_user_id = v_uid
                 and lower(f.target_type) = lower(coalesce(s.owner_type, 'user'))
                 and f.target_id = case when lower(coalesce(s.owner_type, 'user')) = 'user' then s.user_id else s.owner_id end
            )
          )
        else
          ST_DWithin(
            eff.g,
            v_pt,
            case
              when s.owner_type = 'provider' and v_world then v_effective_radius
              else least(
                v_effective_radius,
                case
                  when s.owner_type = 'business' then greatest(coalesce(nullif(b.broadcast_radius, 0), 5), 0)
                  when s.owner_type = 'provider'  then greatest(coalesce(nullif(p.service_radius_km, 0), 5), 0)
                  else v_effective_radius
                end
              )
            end * 1000
          )
      end
    )
  order by
    case
      when eff.g is null then 5
      when ST_Distance(eff.g, v_pt) < 1000  then 0
      when ST_Distance(eff.g, v_pt) < 3000  then 1
      when ST_Distance(eff.g, v_pt) < 10000 then 2
      when ST_Distance(eff.g, v_pt) < 50000 then 3
      else 4
    end,
    s.created_at desc
  limit v_effective_limit;
end;
$$;

revoke all on function public.stories_nearby(double precision, double precision, double precision, integer) from public;
grant execute on function public.stories_nearby(double precision, double precision, double precision, integer) to anon, authenticated, service_role;
