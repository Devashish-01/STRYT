-- SEC-03: Replace exact 0.1 km distance exposure on get_public_profile with server-side coarse distance bands,
-- strictly gated by location_public = true, signed-in non-self viewer, and absence of user blocks,
-- using 2-decimal rounded (~1.1 km) coordinates so trilateration cannot recover exact home location.

drop function if exists public.get_public_profile(text);

create or replace function public.get_public_profile(target_id text)
returns table(
  id text,
  name text,
  phone text,
  avatar text,
  area text,
  rating_avg numeric,
  rating_count integer,
  created_at timestamp with time zone,
  show_posts_publicly boolean,
  show_asks_publicly boolean,
  show_badges_publicly boolean,
  show_phone_publicly boolean,
  show_city_publicly boolean,
  show_rating_publicly boolean,
  distance_km numeric,
  email text,
  show_email_publicly boolean,
  show_name_publicly boolean,
  alias text,
  distance_band text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_is_self_or_admin boolean := false;
  v_my_lat double precision;
  v_my_lng double precision;
begin
  if v_uid is not null then
    select coalesce((target_id = v_uid) or ('admin' = any(u.roles)), false),
           round(u.lat::numeric, 2)::double precision,
           round(u.lng::numeric, 2)::double precision
      into v_is_self_or_admin, v_my_lat, v_my_lng
      from public.users u
     where u.id = v_uid;
  end if;

  return query
    select u.id,
      case when v_is_self_or_admin or coalesce(u.show_name_publicly, false) then u.name end,
      null::text,
      u.avatar,
      case when v_is_self_or_admin or u.show_city_publicly then u.area end,
      u.rating_avg, u.rating_count, u.created_at, u.show_posts_publicly, u.show_asks_publicly,
      u.show_badges_publicly, false, u.show_city_publicly, u.show_rating_publicly,
      -- Keep distance_km NULL so older clients never reveal or crash on precise distance.
      null::numeric as distance_km,
      case when v_is_self_or_admin or
        (coalesce(u.show_email_publicly, false) and (v_uid is null or not public._user_blocks_exists(v_uid, u.id)))
        then u.email end,
      coalesce(u.show_email_publicly, false), coalesce(u.show_name_publicly, false), u.alias,
      case
        when v_uid is null
          or target_id = v_uid
          or not coalesce(u.location_public, false)
          or public._user_blocks_exists(v_uid, u.id)
          or v_my_lat is null or v_my_lng is null
          or u.lat is null or u.lng is null
        then null::text
        else (
          select case
            when km < 1.0 then 'under 1 km'
            when km < 3.0 then '1 to 3 km'
            when km < 5.0 then '3 to 5 km'
            when km < 10.0 then '5 to 10 km'
            else '10+ km'
          end
          from (
            select 2 * 6371 * asin(sqrt(
              least(1.0::double precision,
                sin(radians(round(u.lat::numeric, 2)::double precision - v_my_lat) / 2) ^ 2 +
                cos(radians(v_my_lat)) * cos(radians(round(u.lat::numeric, 2)::double precision)) *
                sin(radians(round(u.lng::numeric, 2)::double precision - v_my_lng) / 2) ^ 2
              )
            )) as km
          ) d
        )
      end as distance_band
    from public.users u
    where u.id = target_id
      and (v_is_self_or_admin or (u.customer_enabled = true and u.customer_deleted_at is null) or u.id = v_uid);
end;
$$;

grant execute on function public.get_public_profile(text) to anon, authenticated, service_role;
