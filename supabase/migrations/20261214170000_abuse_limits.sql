-- Uploads accepted any file type and size. `uploads` is public, so any signed-in user could host an Android package or
-- other file on the project's domain, or use up the storage quota with large files. The apps upload only photos there,
-- and photos or PDFs to the private verification bucket (8 MB app limit). The release APK moves to the service-only
-- `app-updates` bucket (scripts/upload-apk.mjs), so apply this together with that change.
update storage.buckets set
  file_size_limit = 10485760,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif','image/avif','image/bmp']
where id = 'uploads';

update storage.buckets set
  file_size_limit = 10485760,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif','image/avif','image/bmp','application/pdf']
where id = 'verification-docs';

-- send-support-email had no limit: any signed-in user could flood the support inbox and its mail account.
alter table public.auth_bridge_attempts drop constraint if exists auth_bridge_attempts_bucket_check;
alter table public.auth_bridge_attempts add constraint auth_bridge_attempts_bucket_check
  check (bucket in ('ip', 'phone', 'support'));

create or replace function public.bridge_rate_check(
  p_bucket   text,
  p_key_hash text,
  p_limit    integer,
  p_window   interval
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if p_bucket not in ('ip', 'phone', 'support') or coalesce(p_key_hash, '') = '' or p_limit < 1 then
    return false;
  end if;

  -- Serialise concurrent checks for the same key so two requests cannot both read "limit - 1".
  perform pg_advisory_xact_lock(hashtextextended(p_bucket || ':' || p_key_hash, 0));

  select count(*) into v_count
  from public.auth_bridge_attempts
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

-- Every new request notifies up to 600 nearby people (200 shops, 200 providers, 200 others), so posting is limited.
-- Counted in its own log, so deleting a request and posting it again does not reset the count.
create table if not exists private.request_post_log (
  user_id text not null references public.users(id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists request_post_log_user_at on private.request_post_log (user_id, at desc);
alter table private.request_post_log enable row level security;
revoke all on private.request_post_log from public, anon, authenticated;

create or replace function private.limit_request_posting()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid text := auth.uid()::text;
begin
  -- Only a person posting for themselves; server jobs and admins are not limited.
  if v_uid is null or new.requester_user_id is distinct from v_uid or public.is_admin() then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('request_post:' || v_uid, 0));
  if (select count(*) from private.request_post_log where user_id = v_uid and at > now() - interval '1 hour') >= 5
     or (select count(*) from private.request_post_log where user_id = v_uid and at > now() - interval '1 day') >= 15 then
    raise exception 'REQUEST_LIMIT_REACHED' using errcode = 'P0001';
  end if;
  insert into private.request_post_log (user_id) values (v_uid);
  delete from private.request_post_log where user_id = v_uid and at < now() - interval '2 days';
  return new;
end $$;
revoke all on function private.limit_request_posting() from public, anon, authenticated;
drop trigger if exists trg_limit_request_posting on public.requests;
create trigger trg_limit_request_posting before insert on public.requests
  for each row execute function private.limit_request_posting();

-- Saved-search alerts said "just joined" again on any later write of an ACTIVE listing's status, matched % and _ as
-- wildcards, and ignored blocks.
create or replace function public.notify_saved_search_matches_business()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  s record;
begin
  if new.status is distinct from 'ACTIVE' then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if old.status in ('ACTIVE', 'SUSPENDED') then
      return new;
    end if;
  end if;

  for s in
    select * from public.saved_searches q
    where (new.name ilike '%' || replace(replace(replace(q.query, '\', '\\'), '%', '\%'), '_', '\_') || '%'
       or coalesce(new.sub_category, '') ilike '%' || replace(replace(replace(q.query, '\', '\\'), '%', '\%'), '_', '\_') || '%'
       or coalesce(new.category_name, '') ilike '%' || replace(replace(replace(q.query, '\', '\\'), '%', '\%'), '_', '\_') || '%')
      and q.user_id is distinct from new.owner_user_id
      and not public._user_blocks_exists(q.user_id, new.owner_user_id)
  loop
    if s.lat is not null and s.lng is not null and new.lat is not null and new.lng is not null
       and public.haversine_km(s.lat, s.lng, new.lat, new.lng) > s.radius_km then
      continue;
    end if;

    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (
      s.user_id,
      'SAVED_SEARCH_MATCH',
      'New match for "' || s.query || '"',
      new.name || ' just joined nearby',
      '/business/' || new.id,
      jsonb_build_object('imageUrl', new.cover_image, 'actorName', new.name, 'category', new.category_name, 'tone', 'brand')
    );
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
  if tg_op = 'UPDATE' then
    if old.status in ('ACTIVE', 'SUSPENDED') then
      return new;
    end if;
  end if;

  for s in
    select * from public.saved_searches q
    where (new.display_name ilike '%' || replace(replace(replace(q.query, '\', '\\'), '%', '\%'), '_', '\_') || '%'
       or coalesce(new.sub_category, '') ilike '%' || replace(replace(replace(q.query, '\', '\\'), '%', '\%'), '_', '\_') || '%'
       or coalesce(new.category_name, '') ilike '%' || replace(replace(replace(q.query, '\', '\\'), '%', '\%'), '_', '\_') || '%')
      and q.user_id is distinct from new.user_id
      and not public._user_blocks_exists(q.user_id, new.user_id)
  loop
    if s.lat is not null and s.lng is not null and new.lat is not null and new.lng is not null
       and public.haversine_km(s.lat, s.lng, new.lat, new.lng) > s.radius_km then
      continue;
    end if;

    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (
      s.user_id,
      'SAVED_SEARCH_MATCH',
      'New match for "' || s.query || '"',
      new.display_name || ' just joined nearby',
      '/provider/' || new.id,
      jsonb_build_object('avatarUrl', new.avatar, 'actorName', new.display_name, 'category', new.category_name, 'tone', 'brand')
    );
  end loop;
  return new;
end $$;
revoke all on function public.notify_saved_search_matches_provider() from public, anon, authenticated;

-- A signed-in user could file a ticket or bug report in someone else's name.
drop policy if exists insert_support_tickets on public.support_tickets;
create policy insert_support_tickets on public.support_tickets for insert to authenticated
  with check (user_id is null or user_id = (select auth.uid())::text);
drop policy if exists insert_bug_reports on public.bug_reports;
create policy insert_bug_reports on public.bug_reports for insert to authenticated
  with check (user_id is null or user_id = (select auth.uid())::text);

-- The admin panel now closes support tickets, so record who did, like every other admin decision.
drop trigger if exists trg_admin_audit_support_tickets on public.support_tickets;
create trigger trg_admin_audit_support_tickets after update of status on public.support_tickets
  for each row when (old.status is distinct from new.status) execute function public.log_admin_action('status');
