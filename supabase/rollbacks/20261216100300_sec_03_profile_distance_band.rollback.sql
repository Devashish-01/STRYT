-- Rollback for 20261216100300_sec_03_profile_distance_band.sql

drop function if exists public.get_public_profile(text);

create or replace function public.get_public_profile(target_id text)
returns table(
  id text, name text, phone text, avatar text, area text, rating_avg numeric, rating_count integer,
  created_at timestamp with time zone, show_posts_publicly boolean, show_asks_publicly boolean,
  show_badges_publicly boolean, show_phone_publicly boolean, show_city_publicly boolean,
  show_rating_publicly boolean, distance_km numeric, email text, show_email_publicly boolean,
  show_name_publicly boolean, alias text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_is_self_or_admin boolean;
  v_my_lat double precision;
  v_my_lng double precision;
begin
  select (target_id = v_uid) or ('admin' = any(u.roles))
    into v_is_self_or_admin from public.users u where u.id = v_uid;
  select u.lat, u.lng into v_my_lat, v_my_lng from public.users u where u.id = v_uid;

  return query
    select u.id,
      case when v_is_self_or_admin or coalesce(u.show_name_publicly, false) then u.name end,
      null::text,
      u.avatar,
      case when v_is_self_or_admin or u.show_city_publicly then u.area end,
      u.rating_avg, u.rating_count, u.created_at, u.show_posts_publicly, u.show_asks_publicly,
      u.show_badges_publicly, false, u.show_city_publicly, u.show_rating_publicly,
      case when v_my_lat is null or v_my_lng is null or u.lat is null or u.lng is null then null
           else round((2 * 6371 * asin(sqrt(
             sin(radians(u.lat - v_my_lat) / 2) ^ 2 +
             cos(radians(v_my_lat)) * cos(radians(u.lat)) * sin(radians(u.lng - v_my_lng) / 2) ^ 2
           )))::numeric, 1)
      end,
      case when v_is_self_or_admin or
        (coalesce(u.show_email_publicly, false) and (v_uid is null or not public._user_blocks_exists(v_uid, u.id)))
        then u.email end,
      coalesce(u.show_email_publicly, false), coalesce(u.show_name_publicly, false), u.alias
    from public.users u
    where u.id = target_id
      and (v_is_self_or_admin or (u.customer_enabled = true and u.customer_deleted_at is null) or u.id = v_uid);
end;
$$;

grant execute on function public.get_public_profile(text) to anon, authenticated, service_role;
