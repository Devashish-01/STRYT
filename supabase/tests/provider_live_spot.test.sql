-- Behaviour test for 20261218110000_provider_live_spot.sql and 20261218120000_provider_live_spot_feed.sql (ISSUE-051).
-- Run on staging after 20261218131000_release_location_privacy.sql.
-- Everything happens inside one transaction that is rolled back, so nothing is saved.
-- Passing looks like:  ERROR: ALL_PROVIDER_LIVE_SPOT_CHECKS_PASSED
begin;

create or replace function pg_temp.as_user(p_uid text) returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_uid, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
end $f$;

create or replace function pg_temp.as_server() returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', '', true);
end $f$;

create or replace function pg_temp.chk(p_ok boolean, p_msg text) returns void language plpgsql as $f$
begin
  if p_ok is not true then raise exception 'CHECK FAILED: %', p_msg; end if;
end $f$;

create or replace function pg_temp.fails(p_sql text, p_code text) returns boolean language plpgsql as $f$
begin
  execute p_sql;
  return false;
exception when others then
  return sqlstate = p_code or sqlerrm like p_code || '%';
end $f$;

grant execute on all functions in schema pg_temp to authenticated;

do $test$
declare
  s text := substr(md5(random()::text), 1, 8);
  v_owner text := gen_random_uuid()::text;
  v_fan   text := gen_random_uuid()::text;
  v_other text := gen_random_uuid()::text;
  v_prov  text;
  v_cat   text;
  v_post  text;
  v_near  text;
  v_far   text;
  v_story text;
  v_provider_story text;
  v_json  jsonb;
  v_row   record;
  n       int;
  -- base 22.70 / 75.80; the live spot 22.90 / 75.80 is about 22 km north of it.
begin
  v_prov := 'p_live_' || s;
  select id into v_cat from public.categories limit 1;
  insert into public.users (id, name, alias, show_name_publicly, customer_enabled) values
    (v_owner, 'Live Owner', 'live_' || s, false, true),
    (v_fan,   'Live Fan',   'fan_' || s, false, true),
    (v_other, 'Live Other', 'oth_' || s, false, true);
  insert into public.providers (id, user_id, display_name, category_id, category_name, phone, status, owner_enabled,
      lat, lng, service_radius_km, features_configured, enabled_features)
    values (v_prov, v_owner, 'Live Cook ' || s, v_cat, 'Cook', '+919900' || floor(random()*899999+100000)::text, 'ACTIVE', true,
      22.70, 75.80, 5, true, array['posts']);

  -- 1. Only the owner can switch it on; nothing is stored before consent.
  perform pg_temp.as_user(v_other);
  set local role authenticated;
  perform pg_temp.chk(pg_temp.fails(format('select public.provider_live_spot_set_enabled(%L, true)', v_prov), '42501'),
    'a stranger cannot switch a provider on');
  perform pg_temp.chk(pg_temp.fails(format('select public.provider_live_spot_update(%L, 22.9, 75.8)', v_prov), '42501'),
    'a stranger cannot move a provider');
  reset role;
  perform pg_temp.as_user(v_owner);
  set local role authenticated;
  v_json := public.provider_live_spot_update(v_prov, 22.90, 75.80);
  perform pg_temp.chk(v_json->>'status' = 'off', 'no update before consent: ' || v_json::text);
  perform public.provider_live_spot_set_enabled(v_prov, true);

  -- 2. The raw position is rounded to the 1 km grid and the guards work.
  perform pg_temp.chk(pg_temp.fails(format('select public.provider_live_spot_update(%L, 22.9, 75.8, 10, true)', v_prov), 'MOCK_LOCATION'),
    'a mock location is refused');
  v_json := public.provider_live_spot_update(v_prov, 22.90, 75.80, 5000);
  perform pg_temp.chk(v_json->>'reason' = 'LOW_ACCURACY', 'a very rough reading is ignored');
  v_json := public.provider_live_spot_update(v_prov, 22.90123, 75.80456, 20);
  perform pg_temp.chk(v_json->>'status' = 'ok' and not (v_json->>'in_home_zone')::boolean, 'update accepted: ' || v_json::text);
  reset role;
  select * into v_row from public.provider_live_spots where provider_id = v_prov;
  set local role authenticated;
  perform pg_temp.chk(v_row.lat = 22.9 and v_row.lng = 75.8, 'only the grid centre is stored: ' || v_row.lat || ',' || v_row.lng);
  v_json := public.provider_live_spot_update(v_prov, 22.90001, 75.80001, 20);
  perform pg_temp.chk(v_json->>'reason' = 'SAME_CELL', 'the same cell is not rewritten at once');
  perform pg_temp.chk(pg_temp.fails(format('select public.provider_live_spot_update(%L, 23.9, 75.8)', v_prov), 'IMPLAUSIBLE_JUMP'),
    'an impossible jump is refused');

  -- 3. A provider post goes out from the profile spot but shows where the provider is now.
  insert into public.community_posts (author_user_id, author_type, author_ref_id, author_name, type, title, comment_policy, lat, lng)
    values (v_owner, 'provider', v_prov, 'x', 'GENERAL', 'live post ' || s, 'EVERYONE', 22.70, 75.80)
    returning id into v_post;
  insert into public.stories(user_id, owner_type, owner_id, author_name, lat, lng, image_url, expires_at)
    values (v_owner, 'provider', v_prov, 'Test Cook', 22.70, 75.80,
      'https://api.stryt.in/storage/v1/object/public/stories/test.jpg', now() + interval '1 day');
  reset role;
  select id into v_provider_story from public.stories where owner_id = v_prov;

  perform pg_temp.as_user(v_fan);
  set local role authenticated;
  select count(*) into n from public.community_posts_nearby(75.80, 22.901, 10) where id = v_post;
  perform pg_temp.chk(n = 1, 'the post shows near the live spot');
  perform pg_temp.chk((select lat = 22.9 and lng = 75.8 and ST_Y(geom::geometry) = 22.9
    from public.stories_nearby(75.8, 22.901, 10) where id = v_provider_story),
    'story and map coordinates match the live spot');
  perform pg_temp.chk(not exists (select 1 from public.stories_nearby(75.8, 22.70, 10)
    where id = v_provider_story), 'story leaves the provider base');
  perform pg_temp.chk((select lat = 22.9 and lng = 75.8 and ST_Y(geom::geometry) = 22.9
      from public.community_posts_nearby(75.80, 22.901, 10) where id = v_post), 'post coordinates follow the provider');
  perform pg_temp.chk((select lat = 22.9 and lng = 75.8 from public.providers_nearby(75.80, 22.901, 10)
      where id = v_prov), 'map pin uses the effective spot');
  perform pg_temp.chk(pg_temp.fails('select in_home_zone, spot_at from public.provider_live_spots', '42501'),
    'private location metadata is inaccessible');
  select count(*) into n from public.community_posts_nearby(75.80, 22.70, 10) where id = v_post;
  perform pg_temp.chk(n = 0, 'and no longer near the base spot');
  select count(*) into n from public.community_posts_nearby(75.80, 22.70, 50) where id = v_post;
  perform pg_temp.chk(n = 0, 'a normal radius still respects the provider''s own 5 km reach');
  select count(*) into n from public.community_posts_nearby(75.80, 25.00, 20000) where id = v_post;
  perform pg_temp.chk(n = 1, 'World shows every provider');
  select count(*) into n from public.providers_nearby(75.80, 22.901, 10) where id = v_prov;
  perform pg_temp.chk(n = 1, 'the provider list uses the live spot too');

  select * into v_row from public.provider_content_context(array[v_prov], 75.80, 22.901);
  perform pg_temp.chk(v_row.is_live and not v_row.outside_service_area and not v_row.at_base and v_row.distance_km < 1,
    'context near the live spot: ' || v_row::text);
  select * into v_row from public.provider_content_context(array[v_prov], 75.80, 25.00);
  perform pg_temp.chk(v_row.outside_service_area and v_row.distance_km > 100, 'context far away says outside');

  -- Nobody writes the table directly, and a stranger sees only the rounded spot.
  perform pg_temp.chk(pg_temp.fails(format('update public.provider_live_spots set lat = 1 where provider_id = %L', v_prov), '42501'),
    'no direct writes');
  reset role;

  -- 4. Kill switch: everything goes back to the base spot at once.
  perform pg_temp.as_server();
  update public.platform_switches set enabled = false where key = 'provider_live_spot';
  perform pg_temp.as_user(v_fan);
  set local role authenticated;
  select count(*) into n from public.community_posts_nearby(75.80, 22.70, 10) where id = v_post;
  perform pg_temp.chk(n = 1, 'kill switch: back at the base spot');
  select count(*) into n from public.community_posts_nearby(75.80, 22.901, 10) where id = v_post;
  perform pg_temp.chk(n = 0, 'kill switch: gone from the live spot');
  select count(*) into n from public.provider_live_spots where provider_id = v_prov;
  perform pg_temp.chk(n = 0, 'kill switch hides the spot from other people');
  reset role;
  perform pg_temp.as_server();
  update public.platform_switches set enabled = true where key = 'provider_live_spot';

  -- 5. Home zone: standing at the base shows the base, never a separate "live" spot.
  update public.provider_live_spots set spot_at = now() - interval '2 hours' where provider_id = v_prov;
  perform pg_temp.as_user(v_owner);
  set local role authenticated;
  v_json := public.provider_live_spot_update(v_prov, 22.70, 75.80, 20);
  perform pg_temp.chk((v_json->>'in_home_zone')::boolean, 'standing at home is flagged: ' || v_json::text);
  reset role;
  perform pg_temp.as_user(v_fan);
  set local role authenticated;
  select * into v_row from public.provider_content_context(array[v_prov], 75.80, 22.70);
  perform pg_temp.chk(v_row.at_base and v_row.last_active_at is null, 'at home the base service area is shown');
  reset role;

  -- Crossing a grid boundary by 22 m must not expose a home visit. A same-cell move can enter home.
  perform pg_temp.as_server();
  update public.listing_private_contacts set lat = 22.7049, lng = 75.80
   where target_type = 'PROVIDER' and target_id = v_prov;
  perform pg_temp.as_user(v_owner);
  set local role authenticated;
  v_json := public.provider_live_spot_update(v_prov, 22.7100, 75.8, 10);
  perform pg_temp.chk(not (v_json->>'in_home_zone')::boolean, 'outside home');
  v_json := public.provider_live_spot_update(v_prov, 22.7051, 75.8, 10);
  perform pg_temp.chk((v_json->>'in_home_zone')::boolean, 'home boundary checked before rounding');
  perform pg_temp.as_user(v_fan);
  perform pg_temp.chk(not exists (select provider_id from public.provider_live_spots where provider_id = v_prov),
    'home cell cannot be read even with a direct query');
  perform pg_temp.chk((select at_base and last_active_at is null
    from public.provider_content_context(array[v_prov], 75.8, 22.7)), 'no home activity in context');
  reset role;

  -- 6. "Hide me now" forgets the spot.
  perform pg_temp.as_user(v_owner);
  set local role authenticated;
  perform public.provider_live_spot_set_enabled(v_prov, false);
  reset role;
  select * into v_row from public.provider_live_spots where provider_id = v_prov;
  set local role authenticated;
  perform pg_temp.chk(not v_row.enabled and v_row.lat is null and v_row.geom is null and v_row.spot_at is null, 'hidden and forgotten');
  reset role;

  -- 7. A provider's post leaves the feed after 7 days but stays on the profile.
  perform pg_temp.as_server();
  update public.community_posts set created_at = now() - interval '8 days' where id = v_post;
  perform pg_temp.as_user(v_fan);
  set local role authenticated;
  select count(*) into n from public.community_posts_nearby(75.80, 22.70, 10) where id = v_post;
  perform pg_temp.chk(n = 0, 'gone from the feed after 7 days');
  select count(*) into n from public.community_posts where id = v_post;
  perform pg_temp.chk(n = 1, 'still readable on the profile');
  reset role;

  -- 8. Nearer distance bands come first, newest first inside a band.
  perform pg_temp.as_user(v_other);
  set local role authenticated;
  insert into public.community_posts (author_user_id, author_type, author_name, type, title, comment_policy, lat, lng)
    values (v_other, 'user', 'x', 'GENERAL', 'near old ' || s, 'EVERYONE', 22.70, 75.80) returning id into v_near;
  insert into public.community_posts (author_user_id, author_type, author_name, type, title, comment_policy, lat, lng)
    values (v_other, 'user', 'x', 'GENERAL', 'far new ' || s, 'EVERYONE', 22.75, 75.80) returning id into v_far;
  reset role;
  perform pg_temp.as_server();
  update public.community_posts set created_at = now() - interval '1 day' where id = v_near;
  perform pg_temp.as_user(v_fan);
  set local role authenticated;
  select count(*) into n from (
    select t.id, row_number() over () as rn from public.community_posts_nearby(75.80, 22.70, 20, 100) t
  ) q1, (
    select t.id, row_number() over () as rn from public.community_posts_nearby(75.80, 22.70, 20, 100) t
  ) q2 where q1.id = v_near and q2.id = v_far and q1.rn < q2.rn;
  perform pg_temp.chk(n = 1, 'an older post nearby comes before a newer one farther away');
  reset role;

  -- 9. A story with no location is no longer shown to everyone.
  perform pg_temp.as_user(v_other);
  set local role authenticated;
  insert into public.stories (user_id, owner_type, owner_id, author_name, image_url, expires_at)
    values (v_other, 'user', v_other, 'x', 'https://api.stryt.in/storage/v1/object/public/stories/test.jpg', now() + interval '1 day');
  reset role;
  perform pg_temp.as_server();
  select id into v_story from public.stories where user_id = v_other;
  select count(*) into n from public.stories where id = v_story and geom is null;
  perform pg_temp.chk(n = 1, 'the probe story has no location');
  perform pg_temp.as_user(v_fan);
  set local role authenticated;
  select count(*) into n from public.stories_nearby(75.80, 22.70, 10) where id = v_story;
  perform pg_temp.chk(n = 0, 'a stranger does not get a story with no location');
  perform pg_temp.chk(not exists (select 1 from public.stories where id = v_story),
    'profile and feed without GPS obey the same audience');
  reset role;
  perform pg_temp.as_server();
  insert into public.follows (follower_user_id, target_type, target_id) values (v_fan, 'USER', v_other);
  perform pg_temp.as_user(v_fan);
  set local role authenticated;
  select count(*) into n from public.stories_nearby(75.80, 22.70, 10) where id = v_story;
  perform pg_temp.chk(n = 1, 'a follower does');
  perform pg_temp.chk(exists (select 1 from public.stories where id = v_story), 'followers can read on the profile');
  reset role;

  -- 10. Signed-out callers cannot use the new functions.
  perform pg_temp.chk(not has_function_privilege('anon', 'public.provider_content_context(text[], double precision, double precision)', 'execute'), 'anon cannot read context');
  perform pg_temp.chk(not has_function_privilege('anon', 'public.provider_live_spot_update(text, double precision, double precision, double precision, boolean)', 'execute'), 'anon cannot move anyone');
  perform pg_temp.chk(not has_table_privilege('authenticated', 'public.provider_live_spots', 'insert'), 'no inserts for clients');

  perform pg_temp.chk(not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('providers_nearby', 'stories_nearby', 'community_posts_nearby', 'community_posts_feed')
    and has_function_privilege('anon', p.oid, 'execute')), 'anonymous discovery stays closed');

  -- 11. The Community screen's own query (community_posts_feed, 20261218120000) follows the same rules.
  perform pg_temp.as_server();
  update public.community_posts set created_at = now() where id = v_post;
  perform pg_temp.as_user(v_owner);
  set local role authenticated;
  perform public.provider_live_spot_set_enabled(v_prov, true);
  v_json := public.provider_live_spot_update(v_prov, 22.90, 75.80, 20);
  perform pg_temp.chk(v_json->>'status' = 'ok', 'switched on again: ' || v_json::text);
  reset role;
  perform pg_temp.as_user(v_fan);
  set local role authenticated;
  select count(*) into n from public.community_posts_feed(75.80, 22.901, 10, 1000) where id = v_post;
  perform pg_temp.chk(n = 1, 'feed: the post shows near the live spot');
  perform pg_temp.chk((select lat = 22.9 and lng = 75.8 and ST_Y(geom::geometry) = 22.9
    from public.community_posts_feed(75.8, 22.901, 10, 1000) where id = v_post), 'feed returns the matching coordinates');
  select count(*) into n from public.community_posts_feed(75.80, 22.70, 10, 1000) where id = v_post;
  perform pg_temp.chk(n = 0, 'feed: and no longer near the base spot');
  select count(*) into n from public.community_posts_feed(75.80, 25.00, 20000, 1000) where id = v_post;
  perform pg_temp.chk(n = 1, 'feed: World shows every provider');
  select count(*) into n from (
    select t.id, row_number() over () as rn from public.community_posts_feed(75.80, 22.70, 20000, 1000) t
  ) q1, (
    select t.id, row_number() over () as rn from public.community_posts_feed(75.80, 22.70, 20000, 1000) t
  ) q2 where q1.id = v_near and q2.id = v_far and q1.rn < q2.rn;
  perform pg_temp.chk(n = 1, 'feed: at World radius recent reads nearest first');
  select count(*) into n from (
    select t.id, row_number() over () as rn from public.community_posts_feed(75.80, 22.70, 20, 1000) t
  ) q1, (
    select t.id, row_number() over () as rn from public.community_posts_feed(75.80, 22.70, 20, 1000) t
  ) q2 where q1.id = v_far and q2.id = v_near and q1.rn < q2.rn;
  perform pg_temp.chk(n = 1, 'feed: at a normal radius recent stays newest first');
  reset role;
  perform pg_temp.as_server();
  update public.community_posts set created_at = now() - interval '8 days' where id = v_post;
  perform pg_temp.as_user(v_fan);
  set local role authenticated;
  select count(*) into n from public.community_posts_feed(75.80, 22.901, 10, 1000) where id = v_post;
  perform pg_temp.chk(n = 0, 'feed: gone after 7 days');
  reset role;

  raise exception 'ALL_PROVIDER_LIVE_SPOT_CHECKS_PASSED';
end $test$;

rollback;
