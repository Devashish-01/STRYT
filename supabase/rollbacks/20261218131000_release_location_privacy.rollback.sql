-- Pre-change staging catalog, 18 Dec 2026. Review before use. Roll back in reverse migration order.
set local search_path = public, pg_temp;

CREATE OR REPLACE FUNCTION public.can_view_story(p_story_id text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select exists (
    select 1
      from public.stories s
      left join public.story_audiences sa on sa.story_id = s.id
     where s.id = p_story_id
       and (
         (auth.uid() is not null and s.user_id is not null and s.user_id = auth.uid()::text)
         or (auth.uid() is not null and s.owner_type = 'business' and public.has_business_scope(s.owner_id, auth.uid()::text, 'stories'))
         or (auth.uid() is not null and s.owner_type = 'provider' and exists (
           select 1 from public.providers p where p.id = s.owner_id and p.user_id = auth.uid()::text
         ))
         or (auth.uid() is not null and public.is_admin(auth.uid()::text))
         or (
           s.visibility = 'everyone'
           and (
             auth.uid() is null
             or not (auth.uid()::text = any(coalesce(sa.hidden_user_ids, s.hidden_user_ids, '{}'::text[])))
           )
         )
         or (
           s.visibility = 'close_friends'
           and auth.uid() is not null
           and auth.uid()::text = any(coalesce(sa.allowed_user_ids, s.allowed_user_ids, '{}'::text[]))
         )
       )
  );
$function$;

CREATE OR REPLACE FUNCTION public.community_posts_feed(in_lng double precision DEFAULT NULL::double precision, in_lat double precision DEFAULT NULL::double precision, in_radius_km double precision DEFAULT 5, in_limit integer DEFAULT 20, in_offset integer DEFAULT 0, in_type text DEFAULT NULL::text, in_sort text DEFAULT 'recent'::text, in_query text DEFAULT NULL::text)
 RETURNS SETOF community_posts
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  with viewer as (
    select
      case
        when in_lat is null or in_lng is null then null
        else ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography
      end as pt,
      public.community_search_tsquery(in_query) as q,
      coalesce((select sw.enabled from public.platform_switches sw where sw.key = 'provider_live_spot'), false) as spots_on
  )
  select cp.*
  from public.community_posts cp
  cross join viewer v
  left join public.businesses b
    on cp.author_type = 'business' and b.id = cp.author_ref_id
  left join public.providers p
    on cp.author_type = 'provider' and p.id = cp.author_ref_id
  left join public.provider_live_spots ls
    on v.spots_on and p.id is not null and ls.provider_id = p.id and ls.enabled and ls.geom is not null and not ls.in_home_zone
  cross join lateral (
    select case when cp.author_type = 'provider' then coalesce(ls.geom, p.geom, cp.geom) else cp.geom end as g
  ) eff
  where
    (cp.expires_at is null or cp.expires_at > now())
    and (cp.author_type is distinct from 'provider' or cp.created_at > now() - interval '7 days')
    and (in_type is null or cp.type = in_type)
    and (
      v.q is null
      or to_tsvector(
           'simple',
           coalesce(cp.title, '') || ' ' || coalesce(cp.body, '') || ' ' || coalesce(cp.author_name, '')
         ) @@ v.q
    )
    and (
      v.pt is null
      or (
        eff.g is not null
        and ST_DWithin(
          eff.g,
          v.pt,
          case
            when cp.author_type = 'provider' and in_radius_km >= 20000 then in_radius_km
            else least(
              in_radius_km,
              case
                when cp.author_type = 'business' then greatest(coalesce(nullif(b.broadcast_radius, 0), 5), 0)
                when cp.author_type = 'provider'  then greatest(coalesce(nullif(p.service_radius_km, 0), 5), 0)
                else in_radius_km
              end
            )
          end * 1000
        )
      )
    )
  order by
    case when in_sort = 'trending' then
      public.community_post_hot_score(cp.likes_count, cp.comments_count, cp.created_at)
    end desc nulls last,
    case when in_sort = 'nearest' and v.pt is not null and eff.g is not null then
      ST_Distance(eff.g, v.pt)
    end asc nulls last,
    case when in_sort = 'recent' and in_radius_km >= 20000 and v.pt is not null and eff.g is not null then
      case
        when ST_Distance(eff.g, v.pt) < 1000  then 0
        when ST_Distance(eff.g, v.pt) < 3000  then 1
        when ST_Distance(eff.g, v.pt) < 10000 then 2
        when ST_Distance(eff.g, v.pt) < 50000 then 3
        else 4
      end
    end asc nulls last,
    cp.created_at desc,
    cp.id desc
  limit greatest(coalesce(in_limit, 20), 1)
  offset greatest(coalesce(in_offset, 0), 0);
$function$;

CREATE OR REPLACE FUNCTION public.community_posts_nearby(in_lng double precision, in_lat double precision, in_radius_km double precision DEFAULT 10, in_limit integer DEFAULT 50, in_offset integer DEFAULT 0)
 RETURNS SETOF community_posts
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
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
  cross join lateral (
    select case when cp.author_type = 'provider' then coalesce(ls.geom, p.geom, cp.geom) else cp.geom end as g
  ) eff
  where eff.g is not null
    and (cp.expires_at is null or cp.expires_at > now())
    and (cp.author_type is distinct from 'provider' or cp.created_at > now() - interval '7 days')
    and ST_DWithin(
      eff.g,
      v_pt,
      case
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
$function$;

CREATE OR REPLACE FUNCTION public.provider_content_context(in_provider_ids text[], in_lng double precision, in_lat double precision)
 RETURNS TABLE(provider_id text, last_active_at timestamp with time zone, is_live boolean, distance_km numeric, outside_service_area boolean, at_base boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.provider_live_spot_update(in_provider_id text, in_lat double precision, in_lng double precision, in_accuracy_m double precision DEFAULT NULL::double precision, in_is_mock boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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

  v_lat := round((in_lat * 100)::numeric) / 100.0;
  v_lng := round((in_lng * 100)::numeric) / 100.0;
  v_new := ST_SetSRID(ST_MakePoint(v_lng, v_lat), 4326)::geography;

  if v_row.geom is not null and v_row.spot_at is not null then
    if v_row.lat = v_lat and v_row.lng = v_lng and v_row.spot_at > now() - interval '2 minutes' then
      return jsonb_build_object('status', 'skipped', 'reason', 'SAME_CELL');
    end if;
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
$function$;

CREATE OR REPLACE FUNCTION public.providers_nearby(in_lng double precision, in_lat double precision, in_radius_km double precision DEFAULT 50, in_category text DEFAULT NULL::text, in_limit integer DEFAULT 20, in_offset integer DEFAULT 0, in_category_ids text[] DEFAULT NULL::text[], in_sort text DEFAULT 'nearby'::text)
 RETURNS SETOF providers
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.stories_nearby(in_lng double precision, in_lat double precision, in_radius_km double precision DEFAULT 5, in_limit integer DEFAULT 50)
 RETURNS SETOF stories
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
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
$function$;

-- Restore pre-change grants and policy. This restores the weaker discovery rules.
revoke select (provider_id, geom) on public.provider_live_spots from authenticated;
grant select on table public.provider_live_spots to anon, authenticated;
drop policy if exists provider_live_spots_read on public.provider_live_spots;
create policy provider_live_spots_read on public.provider_live_spots for select to authenticated using (((enabled AND (EXISTS ( SELECT 1
   FROM platform_switches sw
  WHERE ((sw.key = 'provider_live_spot'::text) AND sw.enabled)))) OR (EXISTS ( SELECT 1
   FROM providers p
  WHERE ((p.id = provider_live_spots.provider_id) AND (p.user_id = (auth.uid())::text))))));
grant execute on function public.community_posts_nearby(in_lng double precision, in_lat double precision, in_radius_km double precision, in_limit integer, in_offset integer) to anon;
grant execute on function public.providers_nearby(in_lng double precision, in_lat double precision, in_radius_km double precision, in_category text, in_limit integer, in_offset integer, in_category_ids text[], in_sort text) to anon;
grant execute on function public.stories_nearby(in_lng double precision, in_lat double precision, in_radius_km double precision, in_limit integer) to anon;

notify pgrst, 'reload schema';
