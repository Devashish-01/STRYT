-- Phase 2 (L12 / DEC-4): Close signed-out browsing and revoke anonymous API reads of all user content.
-- Keeps ONLY the surface needed for unauthenticated entrypoints:
--   - public.get_tracking(text) for /track/:token
--   - INSERT-only on public.events (events_insert_guest) for anonymous launch/tracking telemetry
--   - PostGIS extension metadata (spatial_ref_sys, geometry_columns, geography_columns)

drop policy if exists read_requests_anon on public.requests;
drop policy if exists stories_select_anon on public.stories;

do $$
declare
  rec record;
begin
  -- Revoke anon privileges across every user/app table and view in public,
  -- preserving only PostGIS system metadata and INSERT-only on public.events.
  for rec in
    select c.relname
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public'
       and c.relkind in ('r', 'p', 'v', 'm', 'f')
       and c.relname not in ('spatial_ref_sys', 'geometry_columns', 'geography_columns')
  loop
    execute format('revoke all on table public.%I from anon', rec.relname);
    if rec.relname = 'events' then
      execute 'grant insert on table public.events to anon';
    end if;
  end loop;
end $$;

-- Prevent future public tables/views from inheriting anon privileges.
alter default privileges in schema public revoke all on tables from public, anon;

-- Revoke anon execute across user-content, discovery, social, and profile RPCs while keeping authenticated access.
do $$
declare
  fn record;
  target_names text[] := array[
    'businesses_nearby',
    'providers_nearby',
    'category_counts_nearby',
    'community_posts_feed',
    'community_posts_nearby',
    'stories_nearby',
    'search_businesses_nearby',
    'search_providers_nearby',
    'neighborhood_today',
    'get_public_profile',
    'get_public_whatsapp',
    'queue_waiting_line',
    'seller_content_visible',
    'seller_plan_tools',
    'is_blocked_between',
    'can_manage_business',
    'can_manage_business_stories',
    'has_business_scope',
    'is_admin'
  ];
begin
  for fn in
    select n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) as args
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname = any(target_names)
  loop
    execute format('revoke all on function %I.%I(%s) from public, anon', fn.nspname, fn.proname, fn.args);
    execute format('grant execute on function %I.%I(%s) to authenticated, service_role', fn.nspname, fn.proname, fn.args);
  end loop;
end $$;

-- Explicitly preserve public delivery tracking link RPC for /track/:token.
revoke all on function public.get_tracking(text) from public;
grant execute on function public.get_tracking(text) to anon, authenticated, service_role;
