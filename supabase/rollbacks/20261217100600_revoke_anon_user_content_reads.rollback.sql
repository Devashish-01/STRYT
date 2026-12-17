-- Rollback for 20261217100600_revoke_anon_user_content_reads.sql (written as 20261216105000)
-- Restores anon SELECT grants on public app tables and execute on discovery/profile RPCs plus guest read policies.

do $$
declare
  rec record;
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
  for rec in
    select c.relname
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public'
       and c.relkind in ('r', 'p', 'v', 'm', 'f')
       and c.relname not in ('spatial_ref_sys', 'geometry_columns', 'geography_columns')
  loop
    if rec.relname = 'events' then
      execute 'grant insert on table public.events to anon';
    else
      execute format('grant select on table public.%I to anon', rec.relname);
    end if;
  end loop;

  for fn in
    select n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) as args
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname = any(target_names)
  loop
    execute format('grant execute on function %I.%I(%s) to anon, authenticated, service_role', fn.nspname, fn.proname, fn.args);
  end loop;
end $$;

drop policy if exists read_requests_anon on public.requests;
create policy read_requests_anon on public.requests
  for select to anon
  using (hidden_at is null);

drop policy if exists stories_select_anon on public.stories;
create policy stories_select_anon on public.stories
  for select to anon
  using (
    visibility = 'everyone'
    and expires_at > now()
    and hidden_at is null
  );
