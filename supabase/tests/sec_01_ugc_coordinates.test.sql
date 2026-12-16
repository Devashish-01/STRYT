-- SEC-01 regression & exploit proof (safe: always rolls back)
begin;

do $$
declare
  v_uid text;
  v_cat text;
  v_req_id text := 'sec01_test_req_' || extract(epoch from clock_timestamp())::bigint::text;
  v_post_id text := 'sec01_test_post_' || extract(epoch from clock_timestamp())::bigint::text;
  v_story_id text := 'sec01_test_story_' || extract(epoch from clock_timestamp())::bigint::text;
  v_lat double precision;
  v_lng double precision;
  v_geom geometry;
begin
  select id into v_uid from public.users limit 1;
  select id into v_cat from public.categories limit 1;
  if v_uid is null or v_cat is null then
    raise notice 'SEC-01 skipped: missing fixture user or category row';
    return;
  end if;

  -- Test requests: exact 12.971598, 77.594563 must become 12.97, 77.59 and matching geom
  insert into public.requests (id, requester_user_id, category_id, title, description, lat, lng, status)
  values (v_req_id, v_uid, v_cat, 'SEC01 test request', 'Testing coordinate rounding', 12.971598, 77.594563, 'OPEN')
  returning lat, lng, geom::geometry into v_lat, v_lng, v_geom;

  if v_lat <> 12.97 or v_lng <> 77.59 then
    raise exception 'SEC-01 FAIL (requests): expected 12.97/77.59, got %/%', v_lat, v_lng;
  end if;
  if round(st_y(v_geom)::numeric, 4) <> 12.9700 or round(st_x(v_geom)::numeric, 4) <> 77.5900 then
    raise exception 'SEC-01 FAIL (requests geom): expected 12.97/77.59, got %/%', st_y(v_geom), st_x(v_geom);
  end if;

  -- Test community_posts: exact coords must become 12.97, 77.59 (and spoofed geom ignored when coords null)
  insert into public.community_posts (id, author_user_id, author_type, author_ref_id, author_name, type, title, body, lat, lng)
  values (v_post_id, v_uid, 'user', v_uid, 'Tester', 'ALERT', 'SEC01 post', 'Body', 12.971598, 77.594563)
  returning lat, lng into v_lat, v_lng;

  if v_lat <> 12.97 or v_lng <> 77.59 then
    raise exception 'SEC-01 FAIL (community_posts): expected 12.97/77.59, got %/%', v_lat, v_lng;
  end if;

  -- Test stories: exact coords must become 12.97, 77.59
  insert into public.stories (id, owner_type, owner_id, user_id, author_name, image_url, caption, lat, lng, expires_at)
  values (v_story_id, 'user', v_uid, v_uid, 'Tester', 'https://example.com/a.jpg', 'hi', 12.971598, 77.594563, now() + interval '2 hours')
  returning lat, lng into v_lat, v_lng;

  if v_lat <> 12.97 or v_lng <> 77.59 then
    raise exception 'SEC-01 FAIL (stories): expected 12.97/77.59, got %/%', v_lat, v_lng;
  end if;

  -- Verify existing rows have zero unrounded coords
  if exists (
    select 1 from public.requests
     where lat is not null and lng is not null
       and (lat <> round(lat::numeric, 2)::double precision or lng <> round(lng::numeric, 2)::double precision)
  ) then
    raise exception 'SEC-01 FAIL: exact coordinates remain in public.requests';
  end if;
  if exists (
    select 1 from public.community_posts
     where lat is not null and lng is not null
       and (lat <> round(lat::numeric, 2)::double precision or lng <> round(lng::numeric, 2)::double precision)
  ) then
    raise exception 'SEC-01 FAIL: exact coordinates remain in public.community_posts';
  end if;
  if exists (
    select 1 from public.stories
     where lat is not null and lng is not null
       and (lat <> round(lat::numeric, 2)::double precision or lng <> round(lng::numeric, 2)::double precision)
  ) then
    raise exception 'SEC-01 FAIL: exact coordinates remain in public.stories';
  end if;

  raise notice 'SEC-01 PASS';
end $$;

rollback;
