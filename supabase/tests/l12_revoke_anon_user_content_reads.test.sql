-- Rolled-back verification for L12 (DEC-4):
-- Proves anon cannot read user-content tables or call user discovery/profile RPCs,
-- while /track/:token (get_tracking) and anonymous telemetry (events INSERT) keep working,
-- and authenticated users still read listings and execute discovery RPCs normally.
begin;
do $$
declare
  v_uid text := '00000000-0000-0000-0000-000000005001';
  v_cnt bigint;
  v_tbl text;
  v_tables text[] := array[
    'businesses',
    'providers',
    'requests',
    'community_posts',
    'stories',
    'users',
    'catalog_items',
    'appointments',
    'notifications',
    'events'
  ];
begin
  set local role service_role;
  insert into public.users (id, name, phone) values (v_uid, 'L12 User', '+919900005001') on conflict (id) do nothing;

  reset role;
  set local role anon;

  -- 1. anon SELECT on every user-content/telemetry table must fail with insufficient_privilege.
  foreach v_tbl in array v_tables loop
    begin
      execute format('select count(*) from public.%I', v_tbl) into v_cnt;
      raise exception 'L12 FAIL: anon read % rows from public.%', v_cnt, v_tbl;
    exception when insufficient_privilege then
      null;
    end;
  end loop;

  -- 2. anon cannot execute user discovery/profile RPCs.
  begin
    perform * from public.businesses_nearby(73.85, 18.52, 5.0);
    raise exception 'L12 FAIL: anon called businesses_nearby';
  exception when insufficient_privilege then
    null;
  end;

  begin
    perform * from public.get_public_profile(v_uid);
    raise exception 'L12 FAIL: anon called get_public_profile';
  exception when insufficient_privilege then
    null;
  end;

  -- 3. Public signed-out paths keep working: get_tracking(text) and events INSERT.
  perform * from public.get_tracking('nonexistent-l12-token');
  insert into public.events (session_id, name, props, source)
  values ('s_00000000000000000000000000000001', 'share_link_opened', '{}'::jsonb, 'client');

  -- 4. Signed-in authenticated callers retain normal reads and discovery RPC access.
  reset role;
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);

  perform count(*) from public.businesses;
  perform count(*) from public.providers;
  perform count(*) from public.community_posts;
  perform * from public.businesses_nearby(73.85, 18.52, 5.0);
end $$;
rollback;
