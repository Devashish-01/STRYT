update storage.buckets set file_size_limit = null, allowed_mime_types = null where id in ('uploads', 'verification-docs');

delete from public.auth_bridge_attempts where bucket = 'support';
alter table public.auth_bridge_attempts drop constraint if exists auth_bridge_attempts_bucket_check;
alter table public.auth_bridge_attempts add constraint auth_bridge_attempts_bucket_check check (bucket in ('ip', 'phone'));

create or replace function public.bridge_rate_check(p_bucket text, p_key_hash text, p_limit integer, p_window interval)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_count integer;
begin
  if p_bucket not in ('ip', 'phone') or coalesce(p_key_hash, '') = '' or p_limit < 1 then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_bucket || ':' || p_key_hash, 0));
  select count(*) into v_count from public.auth_bridge_attempts
  where bucket = p_bucket and key_hash = p_key_hash and at > now() - p_window;
  if v_count >= p_limit then
    return false;
  end if;
  insert into public.auth_bridge_attempts (bucket, key_hash) values (p_bucket, p_key_hash);
  if random() < 0.02 then
    delete from public.auth_bridge_attempts where at < now() - interval '1 day';
  end if;
  return true;
end;
$$;
revoke all on function public.bridge_rate_check(text, text, integer, interval) from public, anon, authenticated;
grant execute on function public.bridge_rate_check(text, text, integer, interval) to service_role;

drop trigger if exists trg_limit_request_posting on public.requests;
drop function if exists private.limit_request_posting();
drop table if exists private.request_post_log;

-- Previous saved-search alert functions.
create or replace function public.notify_saved_search_matches_business()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  s record;
begin
  if new.status is distinct from 'ACTIVE' then
    return new;
  end if;
  for s in
    select * from public.saved_searches
    where new.name ilike '%' || query || '%'
       or coalesce(new.sub_category, '') ilike '%' || query || '%'
       or coalesce(new.category_name, '') ilike '%' || query || '%'
  loop
    if s.lat is not null and s.lng is not null and new.lat is not null and new.lng is not null
       and public.haversine_km(s.lat, s.lng, new.lat, new.lng) > s.radius_km then
      continue;
    end if;
    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (s.user_id, 'SAVED_SEARCH_MATCH', 'New match for "' || s.query || '"', new.name || ' just joined nearby',
      '/business/' || new.id,
      jsonb_build_object('imageUrl', new.cover_image, 'actorName', new.name, 'category', new.category_name, 'tone', 'brand'));
  end loop;
  return new;
end $$;
revoke all on function public.notify_saved_search_matches_business() from public, anon, authenticated;

create or replace function public.notify_saved_search_matches_provider()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  s record;
begin
  if new.status is distinct from 'ACTIVE' then
    return new;
  end if;
  for s in
    select * from public.saved_searches
    where new.display_name ilike '%' || query || '%'
       or coalesce(new.sub_category, '') ilike '%' || query || '%'
       or coalesce(new.category_name, '') ilike '%' || query || '%'
  loop
    if s.lat is not null and s.lng is not null and new.lat is not null and new.lng is not null
       and public.haversine_km(s.lat, s.lng, new.lat, new.lng) > s.radius_km then
      continue;
    end if;
    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (s.user_id, 'SAVED_SEARCH_MATCH', 'New match for "' || s.query || '"', new.display_name || ' just joined nearby',
      '/provider/' || new.id,
      jsonb_build_object('avatarUrl', new.avatar, 'actorName', new.display_name, 'category', new.category_name, 'tone', 'brand'));
  end loop;
  return new;
end $$;
revoke all on function public.notify_saved_search_matches_provider() from public, anon, authenticated;

drop trigger if exists trg_admin_audit_support_tickets on public.support_tickets;
drop policy if exists insert_support_tickets on public.support_tickets;
create policy insert_support_tickets on public.support_tickets for insert to public
  with check ((select auth.role()) = 'authenticated');
drop policy if exists insert_bug_reports on public.bug_reports;
create policy insert_bug_reports on public.bug_reports for insert to public
  with check ((select auth.role()) = 'authenticated');
