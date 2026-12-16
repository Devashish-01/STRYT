-- SEC-33: Replace SELECT * in admin_recent_users and admin_search_users with an explicit
-- non-secret column list so PIN/password/recovery hashes never leave the database.

drop function if exists public.admin_recent_users();
create function public.admin_recent_users()
returns table(
  id text,
  name text,
  phone text,
  avatar text,
  roles text[],
  area text,
  city text,
  rating_avg numeric(2,1),
  rating_count integer,
  language text,
  notification_radius_km numeric(7,1),
  created_at timestamptz,
  lat double precision,
  lng double precision,
  society_id uuid,
  unit_number text,
  alias text,
  customer_enabled boolean,
  customer_deleted_at timestamptz,
  show_posts_publicly boolean,
  show_asks_publicly boolean,
  show_badges_publicly boolean,
  show_phone_publicly boolean,
  show_city_publicly boolean,
  show_rating_publicly boolean,
  email text,
  show_email_publicly boolean,
  location_public boolean,
  onboarding_completed_at timestamptz,
  show_name_publicly boolean,
  terms_accepted_version text,
  terms_accepted_at timestamptz,
  notif_new_business boolean,
  notif_nearby_requests boolean,
  notif_offers boolean,
  notif_silent boolean,
  notif_quiet_hours boolean,
  timezone text,
  interest_category_ids text[],
  notif_nearby_alerts boolean,
  notif_digest_push boolean,
  whatsapp text,
  show_whatsapp_publicly boolean
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (select 1 from public.users u where u.id = auth.uid()::text and 'admin' = any(u.roles)) then
    raise exception 'NOT_ADMIN';
  end if;
  return query
    select u.id, u.name, u.phone, u.avatar, u.roles, u.area, u.city, u.rating_avg, u.rating_count,
           u.language, u.notification_radius_km, u.created_at, u.lat, u.lng, u.society_id, u.unit_number,
           u.alias, u.customer_enabled, u.customer_deleted_at, u.show_posts_publicly, u.show_asks_publicly,
           u.show_badges_publicly, u.show_phone_publicly, u.show_city_publicly, u.show_rating_publicly,
           u.email, u.show_email_publicly, u.location_public, u.onboarding_completed_at, u.show_name_publicly,
           u.terms_accepted_version, u.terms_accepted_at, u.notif_new_business, u.notif_nearby_requests,
           u.notif_offers, u.notif_silent, u.notif_quiet_hours, u.timezone, u.interest_category_ids,
           u.notif_nearby_alerts, u.notif_digest_push, u.whatsapp, u.show_whatsapp_publicly
      from public.users u
     order by u.created_at desc
     limit 30;
end;
$$;
revoke all on function public.admin_recent_users() from public, anon;
grant execute on function public.admin_recent_users() to authenticated, service_role;

drop function if exists public.admin_search_users(text);
create function public.admin_search_users(term text)
returns table(
  id text,
  name text,
  phone text,
  avatar text,
  roles text[],
  area text,
  city text,
  rating_avg numeric(2,1),
  rating_count integer,
  language text,
  notification_radius_km numeric(7,1),
  created_at timestamptz,
  lat double precision,
  lng double precision,
  society_id uuid,
  unit_number text,
  alias text,
  customer_enabled boolean,
  customer_deleted_at timestamptz,
  show_posts_publicly boolean,
  show_asks_publicly boolean,
  show_badges_publicly boolean,
  show_phone_publicly boolean,
  show_city_publicly boolean,
  show_rating_publicly boolean,
  email text,
  show_email_publicly boolean,
  location_public boolean,
  onboarding_completed_at timestamptz,
  show_name_publicly boolean,
  terms_accepted_version text,
  terms_accepted_at timestamptz,
  notif_new_business boolean,
  notif_nearby_requests boolean,
  notif_offers boolean,
  notif_silent boolean,
  notif_quiet_hours boolean,
  timezone text,
  interest_category_ids text[],
  notif_nearby_alerts boolean,
  notif_digest_push boolean,
  whatsapp text,
  show_whatsapp_publicly boolean
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not exists (select 1 from public.users u where u.id = auth.uid()::text and 'admin' = any(u.roles)) then
    raise exception 'NOT_ADMIN';
  end if;
  return query
    select u.id, u.name, u.phone, u.avatar, u.roles, u.area, u.city, u.rating_avg, u.rating_count,
           u.language, u.notification_radius_km, u.created_at, u.lat, u.lng, u.society_id, u.unit_number,
           u.alias, u.customer_enabled, u.customer_deleted_at, u.show_posts_publicly, u.show_asks_publicly,
           u.show_badges_publicly, u.show_phone_publicly, u.show_city_publicly, u.show_rating_publicly,
           u.email, u.show_email_publicly, u.location_public, u.onboarding_completed_at, u.show_name_publicly,
           u.terms_accepted_version, u.terms_accepted_at, u.notif_new_business, u.notif_nearby_requests,
           u.notif_offers, u.notif_silent, u.notif_quiet_hours, u.timezone, u.interest_category_ids,
           u.notif_nearby_alerts, u.notif_digest_push, u.whatsapp, u.show_whatsapp_publicly
      from public.users u
     where u.name ilike '%' || term || '%'
        or u.phone ilike '%' || term || '%'
        or u.email ilike '%' || term || '%'
     limit 20;
end;
$$;
revoke all on function public.admin_search_users(text) from public, anon;
grant execute on function public.admin_search_users(text) to authenticated, service_role;
