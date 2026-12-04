alter table public.users
  add column whatsapp text,
  add column show_whatsapp_publicly boolean not null default false,
  add constraint users_whatsapp_valid check (
    (whatsapp is null or whatsapp ~ '^[+][1-9][0-9]{7,14}$')
    and (not show_whatsapp_publicly or whatsapp is not null)
  );

-- The own-profile RPC already returns the authenticated user's composite row.
-- PostgreSQL also removes existing column grants on a table-wide REVOKE.
-- Verify that the table is already granted by column before tightening this
-- subset, so profile reads keep working while the migration is deployed.
do $$
begin
  if has_table_privilege('anon', 'public.users', 'SELECT')
    or has_table_privilege('authenticated', 'public.users', 'SELECT') then
    raise exception 'Replace table-wide user SELECT with scoped column grants before this migration';
  end if;
end;
$$;
revoke select (whatsapp, show_whatsapp_publicly, phone) on public.users from public, anon, authenticated;
grant update (whatsapp, show_whatsapp_publicly) on public.users to authenticated;

-- Older clients can include the original value in a profile patch. A
-- changed sign-in number must go through the existing verified auth flow.
create or replace function private.protect_login_phone()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user in ('anon', 'authenticated') and new.phone is distinct from old.phone then
    raise exception 'The sign-in phone number is read-only.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.protect_login_phone() from public, anon, authenticated;
create trigger protect_login_phone before update of phone on public.users
  for each row execute function private.protect_login_phone();

create or replace function public.get_public_whatsapp(p_user_id text)
returns text language sql stable security definer set search_path = public, pg_temp as $$
  select u.whatsapp from public.users u
  where u.id = p_user_id and u.customer_enabled and u.customer_deleted_at is null
    and u.show_whatsapp_publicly
    and ((select auth.uid()) is null or not public._user_blocks_exists((select auth.uid())::text, u.id));
$$;
revoke all on function public.get_public_whatsapp(text) from public, anon, authenticated;
grant execute on function public.get_public_whatsapp(text) to anon, authenticated;

-- Keep the existing public-profile result shape for installed clients while
-- removing their access to authentication phone numbers.
create or replace function public.get_public_profile(target_id text)
returns table (
  id text, name text, phone text, avatar text, area text, rating_avg numeric,
  rating_count int, created_at timestamptz, show_posts_publicly boolean,
  show_asks_publicly boolean, show_badges_publicly boolean, show_phone_publicly boolean,
  show_city_publicly boolean, show_rating_publicly boolean, distance_km numeric,
  email text, show_email_publicly boolean, show_name_publicly boolean, alias text
)
language plpgsql security definer stable set search_path = public, pg_temp as $$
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
end $$;
revoke execute on function public.get_public_profile(text) from public;
grant execute on function public.get_public_profile(text) to authenticated, anon;

-- Historical inquiries stay visible to the listing owner; the login number
-- is no longer a contact channel for a lead.
create or replace function public.provider_leads(p_provider_id text)
returns table (
  id text, provider_id text, from_user_id text, kind text, note text,
  handled boolean, created_at timestamptz, from_name text, from_alias text,
  from_avatar text, from_phone text
)
language sql stable security definer set search_path = public, pg_temp as $$
  select l.id, l.provider_id, l.from_user_id, l.kind, l.note, l.handled, l.created_at,
         case when coalesce(u.show_name_publicly, false) then u.name end, u.alias, u.avatar, null::text
  from public.leads l left join public.users u on u.id = l.from_user_id
  where l.provider_id = p_provider_id and exists (
    select 1 from public.providers p
    where p.id = p_provider_id and p.user_id = (select auth.uid())::text
  )
  order by l.created_at desc limit 100;
$$;
revoke all on function public.provider_leads(text) from public, anon, authenticated;
grant execute on function public.provider_leads(text) to authenticated;

notify pgrst, 'reload schema';
