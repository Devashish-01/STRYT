-- Behaviour test for 20261214140000_blocking_and_unsolicited_notices.sql. Run AFTER the migration (and 20261214120000).
-- Runs entirely inside one transaction that ends in an error, so nothing is saved (queued pushes roll back too).
-- Passing looks like:  ERROR: ALL_BLOCKING_CHECKS_PASSED
create or replace function pg_temp.as_user(p_uid text) returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_uid, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
end $f$;

-- Back to the server: the claims would otherwise stay on whoever acted last.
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

create or replace function pg_temp.refused(p_sql text) returns boolean language plpgsql as $f$
begin
  execute p_sql;
  return false;
exception when insufficient_privilege then
  return true;
end $f$;

do $$
declare
  s text := substr(md5(random()::text), 1, 8);
  a text; b text; c text;
  v_post text; v_other_post text; v_comment text; v_reply_target text; v_share text; v_story text; v_request text;
begin
  a := gen_random_uuid()::text; b := gen_random_uuid()::text; c := gen_random_uuid()::text;
  -- Far from every real user, so nearby broadcasts reach only these three.
  insert into public.users (id, name, alias, show_name_publicly, customer_enabled, lat, lng) values
    (a, 'Asha Rao', 'asha_' || s, false, true, 0.51, -30.51),
    (b, 'Bela Shah', 'bela_' || s, false, true, 0.51, -30.51),
    (c, 'Chetan Jain', 'chetan_' || s, false, true, 0.51, -30.51);

  -- ── Location requests ──
  perform pg_temp.as_user(b);
  set local role authenticated;
  perform public.request_location_share(a);
  perform public.request_location_share(a);
  perform pg_temp.chk(pg_temp.refused(format(
    'insert into public.location_share_grants (owner_user_id, requester_user_id, status) values (%L, %L, ''PENDING'')', c, b)),
    'requests cannot be inserted directly');
  reset role;
  perform pg_temp.as_server();
  perform pg_temp.chk(exists (select 1 from public.location_share_grants where owner_user_id = a and requester_user_id = b and status = 'PENDING'),
    'a request creates a pending grant');
  perform pg_temp.chk((select count(*) from public.notifications where user_id = a and type = 'LOCATION_REQUEST'
    and metadata->>'requesterUserId' = b) = 1, 'asking twice gives one notice');
  perform pg_temp.chk(exists (select 1 from public.notifications where user_id = a and type = 'LOCATION_REQUEST'
    and metadata->>'suppressPush' = 'false' and deep_link = '/settings/location' and entity_type = 'CUSTOMER'
    and body = 'bela_' || s || ' wants to see your exact location for 24 hours'), 'the request notice is personal and named');

  perform pg_temp.as_user(a);
  set local role authenticated;
  perform public.respond_location_share(b, false);
  reset role;
  perform pg_temp.as_server();
  perform pg_temp.as_user(b);
  set local role authenticated;
  perform public.request_location_share(a);
  reset role;
  perform pg_temp.as_server();
  perform pg_temp.chk((select count(*) from public.notifications where user_id = a and type = 'LOCATION_REQUEST'
    and metadata->>'requesterUserId' = b and metadata->>'suppressPush' = 'true') = 1,
    'asking again soon reaches the inbox once, without a push');

  perform pg_temp.as_user(a);
  set local role authenticated;
  perform public.respond_location_share(b, true);
  perform public.respond_location_share(b, true);
  reset role;
  perform pg_temp.as_server();
  perform pg_temp.chk((select count(*) from public.notifications where user_id = b and type = 'LOCATION_APPROVED') = 1,
    'approving twice notifies once');
  perform pg_temp.as_user(b);
  set local role authenticated;
  perform pg_temp.chk((select count(*) from public.get_shared_location(a)) = 1, 'an approved requester sees the location');
  reset role;
  perform pg_temp.as_server();

  -- Nobody can send "approved" or "stopped sharing" notices without a request.
  perform pg_temp.as_user(c);
  set local role authenticated;
  perform public.respond_location_share(b, true);
  perform public.revoke_location_share(b);
  reset role;
  perform pg_temp.as_server();
  perform pg_temp.chk(not exists (select 1 from public.notifications where user_id = b and metadata->>'ownerUserId' = c),
    'no location notices without a request');

  -- ── Live share, then a block ──
  insert into public.emergency_contacts (owner_user_id, contact_user_id) values (a, b), (a, c);
  perform pg_temp.as_user(a);
  set local role authenticated;
  v_share := public.start_live_share(0.51, -30.51);
  reset role;
  perform pg_temp.as_server();
  perform pg_temp.chk((select count(*) from public.live_share_recipients where share_id = v_share) = 2, 'both contacts get it');

  insert into public.user_blocks (blocker_user_id, blocked_user_id) values (a, b);
  perform pg_temp.chk(not exists (select 1 from public.location_share_grants where owner_user_id = a and requester_user_id = b),
    'blocking ends location access');
  perform pg_temp.chk(not exists (select 1 from public.notifications where user_id = a and type = 'LOCATION_REQUEST'
    and metadata->>'requesterUserId' = b), 'blocking removes the pending request notice');
  perform pg_temp.chk((select count(*) from public.live_share_recipients where share_id = v_share) = 1
    and (select status from public.live_shares where id = v_share) = 'ACTIVE', 'blocking drops only that live recipient');

  perform pg_temp.as_user(b);
  set local role authenticated;
  perform public.request_location_share(a);
  perform pg_temp.chk((select count(*) from public.get_shared_location(a)) = 0, 'a blocked user sees no location');
  perform pg_temp.chk((select count(*) from public.get_live_share(v_share)) = 0, 'a blocked user sees no live share');
  reset role;
  perform pg_temp.as_server();
  perform pg_temp.chk(not exists (select 1 from public.location_share_grants where owner_user_id = a and requester_user_id = b),
    'a blocked request does nothing');

  -- A blocked emergency contact is skipped instead of failing the share.
  update public.live_shares set status = 'ENDED', ended_at = now() where id = v_share;
  perform pg_temp.as_user(a);
  set local role authenticated;
  v_share := public.start_live_share(0.51, -30.51);
  reset role;
  perform pg_temp.as_server();
  perform pg_temp.chk((select array_agg(recipient_user_id) from public.live_share_recipients where share_id = v_share) = array[c],
    'the blocked contact is left out');

  -- ── Comments and notices between a blocked pair ──
  insert into public.community_posts (author_user_id, author_type, author_name, type, title, comment_policy)
    values (a, 'user', 'asha_' || s, 'GENERAL', 'Block test ' || s, 'EVERYONE') returning id into v_post;
  insert into public.community_posts (author_user_id, author_type, author_name, type, title, comment_policy)
    values (c, 'user', 'chetan_' || s, 'GENERAL', 'Block test two ' || s, 'EVERYONE') returning id into v_other_post;
  insert into public.post_comments (post_id, author_user_id, author_name, body) values (v_other_post, a, 'asha_' || s, 'hi')
    returning id into v_reply_target;
  insert into public.post_comments (post_id, author_user_id, author_name, body) values (v_post, c, 'chetan_' || s, 'hello')
    returning id into v_comment;

  perform pg_temp.as_user(b);
  set local role authenticated;
  perform pg_temp.chk(pg_temp.refused(format(
    'insert into public.post_comments (post_id, author_user_id, author_name, body) values (%L, %L, ''b'', ''x'')', v_post, b)),
    'a blocked user cannot comment on the post');
  perform pg_temp.chk(pg_temp.refused(format(
    'insert into public.post_comments (post_id, author_user_id, author_name, body, parent_id) values (%L, %L, ''b'', ''x'', %L)',
    v_other_post, b, v_reply_target)), 'a blocked user cannot reply elsewhere either');
  insert into public.post_likes (post_id, user_id) values (v_post, b);
  reset role;
  perform pg_temp.as_server();
  insert into public.comment_reactions (comment_id, user_id, emoji) values (v_reply_target, b, '👍');
  perform pg_temp.chk(not exists (select 1 from public.notifications where user_id = a
    and type in ('COMMUNITY_LIKE', 'COMMUNITY_COMMENT_REACTION')), 'no like or reaction notice from a blocked user');

  update public.community_posts set resolved = true where id = v_post;
  perform pg_temp.chk(not exists (select 1 from public.notifications where user_id = b and type = 'COMMUNITY_RESOLVED'),
    'no resolved notice to a blocked user');
  perform pg_temp.chk(exists (select 1 from public.notifications where user_id = c and type = 'COMMUNITY_RESOLVED'),
    'others still hear it was resolved');

  insert into public.stories (owner_type, owner_id, user_id, author_name, image_url, expires_at)
    values ('user', a, a, 'asha_' || s, 'https://example.test/s.jpg', now() + interval '1 hour') returning id into v_story;
  insert into public.story_views (story_id, viewer_user_id, reaction) values (v_story, b, '🔥');
  perform pg_temp.chk(not exists (select 1 from public.notifications where user_id = a and type = 'STORY_REACTION'),
    'no story reaction notice from a blocked user');

  insert into public.requests (requester_user_id, title, lat, lng, radius_km)
    values (b, 'Need a ladder ' || s, 0.51, -30.51, 5) returning id into v_request;
  perform pg_temp.chk(not exists (select 1 from public.notifications where user_id = a and type = 'NEARBY_REQUEST'
    and metadata->>'requestId' = v_request), 'no nearby-request notice across a block');
  perform pg_temp.chk(exists (select 1 from public.notifications where user_id = c and type = 'NEARBY_REQUEST'
    and metadata->>'requestId' = v_request), 'other neighbours are still told');

  insert into public.requests (requester_user_id, title) values (a, 'Me too test ' || s) returning id into v_request;
  insert into public.request_me_toos (request_id, user_id) values (v_request, b);
  perform pg_temp.chk(not exists (select 1 from public.notifications where user_id = a and type = 'ME_TOO'),
    'no "me too" notice from a blocked user');

  -- ── Follow requests: the repeat does not push again ──
  perform pg_temp.as_user(c);
  set local role authenticated;
  perform public.set_personal_follow(b, true);
  perform public.set_personal_follow(b, false);
  perform public.set_personal_follow(b, true);
  reset role;
  perform pg_temp.as_server();
  perform pg_temp.chk((select count(*) from public.notifications where user_id = b and metadata->>'followRequesterId' = c
    and metadata->>'suppressPush' = 'true') = 1, 'asking to follow again soon does not push');

  -- Blocking the last live recipient ends the share.
  insert into public.user_blocks (blocker_user_id, blocked_user_id) values (c, a);
  perform pg_temp.chk((select status from public.live_shares where id = v_share) = 'ENDED', 'a share nobody can see ends');

  raise exception 'ALL_BLOCKING_CHECKS_PASSED';
end $$;
