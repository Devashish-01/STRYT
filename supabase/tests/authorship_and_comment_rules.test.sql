-- Behaviour test for 20261214150000_authorship_and_comment_rules.sql. Run AFTER the migration (and 20261214120000).
-- Runs entirely inside one transaction that ends in an error, so nothing is saved (queued pushes roll back too).
-- Passing looks like:  ERROR: ALL_AUTHORSHIP_CHECKS_PASSED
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

-- True when the statement fails with this message or SQLSTATE.
create or replace function pg_temp.fails(p_sql text, p_code text) returns boolean language plpgsql as $f$
begin
  execute p_sql;
  return false;
exception when others then
  return sqlstate = p_code or sqlerrm = p_code;
end $f$;

do $$
declare
  s text := substr(md5(random()::text), 1, 8);
  a text; b text; c text; v_biz text; v_post text; v_off text; v_open text; v_poll text; v_row record; n int;
begin
  a := gen_random_uuid()::text; b := gen_random_uuid()::text; c := gen_random_uuid()::text;
  insert into public.users (id, name, alias, show_name_publicly, customer_enabled) values
    (a, 'Asha Rao', 'asha_' || s, false, true),
    (b, 'Bela Shah', 'bela_' || s, false, true),
    (c, 'Chetan Jain', null, false, true);
  update public.users set alias = null where id = c;
  insert into public.businesses (name, owner_user_id, status, features_configured, enabled_features)
    values ('Asha Stores ' || s, a, 'ACTIVE', true, array['posts']) returning id into v_biz;

  -- ── Posts carry the signed-in account's name, never one the app sends ──
  perform pg_temp.as_user(b);
  set local role authenticated;
  perform pg_temp.chk(pg_temp.fails(format(
    'insert into public.community_posts (author_user_id, author_type, author_ref_id, author_name, type, title, comment_policy)
     values (%L, ''business'', %L, ''x'', ''GENERAL'', ''x'', ''EVERYONE'')', b, v_biz), '42501'),
    'posting as someone else''s business is refused');
  insert into public.community_posts (author_user_id, author_type, author_name, type, title, comment_policy,
      likes_count, recommendations)
    values (b, 'user', 'Somebody Famous', 'GENERAL', 'b post ' || s, 'EVERYONE', 99, '[{"byName":"Fake"}]'::jsonb)
    returning id into v_post;
  update public.community_posts set likes_count = 50, author_name = 'Somebody Famous' where id = v_post;
  get diagnostics n = row_count;
  reset role;
  perform pg_temp.as_server();
  select * into v_row from public.community_posts where id = v_post;
  perform pg_temp.chk(v_row.author_name = 'bela_' || s and v_row.likes_count = 0 and v_row.recommendations = '[]'::jsonb,
    'the server sets the name and starts counters empty');
  perform pg_temp.chk(n = 0, 'posts are not edited directly');

  perform pg_temp.as_user(a);
  set local role authenticated;
  insert into public.community_posts (author_user_id, author_type, author_ref_id, author_name, type, title, comment_policy)
    values (a, 'business', v_biz, 'Another Name', 'GENERAL', 'shop post ' || s, 'OFF') returning id into v_off;
  insert into public.community_posts (author_user_id, author_type, author_name, type, title, comment_policy)
    values (a, 'user', 'x', 'GENERAL', 'open post ' || s, 'EVERYONE') returning id into v_open;
  reset role;
  perform pg_temp.as_server();
  perform pg_temp.chk((select author_name from public.community_posts where id = v_off) = 'Asha Stores ' || s,
    'a business post carries the business name');

  -- ── Comment rules now hold, and comment names are the account's own ──
  perform pg_temp.as_user(b);
  set local role authenticated;
  perform pg_temp.chk(pg_temp.fails(format(
    'insert into public.post_comments (post_id, author_user_id, author_name, body) values (%L, %L, ''b'', ''x'')', v_off, b), '42501'),
    'comments stay off when the author turned them off');
  insert into public.post_comments (post_id, author_user_id, author_name, body, pinned_at)
    values (v_open, b, 'Asha Stores ' || s, 'as someone else', now());
  reset role;
  perform pg_temp.as_server();
  select * into v_row from public.post_comments where post_id = v_open and body = 'as someone else';
  perform pg_temp.chk(v_row.author_name = 'bela_' || s and v_row.pinned_at is null,
    'another listing''s name and a self-pin are not accepted');

  perform pg_temp.as_user(a);
  set local role authenticated;
  insert into public.post_comments (post_id, author_user_id, author_name, body) values (v_open, a, 'Asha Stores ' || s, 'from the shop');
  reset role;
  perform pg_temp.as_server();
  perform pg_temp.chk((select author_name from public.post_comments where post_id = v_open and body = 'from the shop')
    = 'Asha Stores ' || s, 'a seller may reply as their own business');

  -- ── Recommendations ──
  perform pg_temp.as_user(c);
  set local role authenticated;
  perform public.community_post_add_recommendation(v_post, 'BUSINESS', v_biz, 'Fake Name');
  perform public.community_post_add_recommendation(v_post, 'BUSINESS', v_biz, 'Fake Name');
  perform pg_temp.chk(pg_temp.fails(format('select public.community_post_add_recommendation(%L, ''BUSINESS'', ''nope'', ''x'')', v_post),
    'INVALID_LISTING'), 'only real listings can be recommended');
  reset role;
  perform pg_temp.as_server();
  select * into v_row from public.community_posts where id = v_post;
  perform pg_temp.chk(jsonb_array_length(v_row.recommendations) = 1 and v_row.recommendations->0->>'byName' = 'Chetan',
    'one recommendation, under the account''s public name');
  insert into public.user_blocks (blocker_user_id, blocked_user_id) values (b, c);
  perform pg_temp.as_user(c);
  set local role authenticated;
  perform pg_temp.chk(pg_temp.fails(format('select public.community_post_add_recommendation(%L, ''BUSINESS'', %L, ''x'')', v_post, v_biz),
    '42501'), 'blocked people cannot recommend on your post');
  reset role;
  perform pg_temp.as_server();

  -- ── Polls ──
  insert into public.community_posts (author_user_id, author_type, author_name, type, title, comment_policy, poll_options, poll_ends_at)
    values (a, 'user', 'asha_' || s, 'POLL', 'poll ' || s, 'EVERYONE', '[{"id":"o0","label":"Yes"}]'::jsonb, now() + interval '1 day')
    returning id into v_poll;
  perform pg_temp.as_user(b);
  set local role authenticated;
  insert into public.poll_votes (post_id, user_id, option_id) values (v_poll, b, 'o0');
  perform pg_temp.chk(pg_temp.fails(format('update public.poll_votes set option_id = ''o9'' where post_id = %L and user_id = %L', v_poll, b),
    'POLL_OPTION_UNKNOWN'), 'votes are only for real options');
  reset role;
  perform pg_temp.as_server();
  update public.community_posts set poll_ends_at = now() - interval '1 minute' where id = v_poll;
  perform pg_temp.as_user(c);
  set local role authenticated;
  perform pg_temp.chk(pg_temp.fails(format('insert into public.poll_votes (post_id, user_id, option_id) values (%L, %L, ''o0'')', v_poll, c),
    'POLL_CLOSED'), 'no votes after the poll closes');

  -- ── Stories ──
  insert into public.stories (owner_type, owner_id, user_id, author_name, image_url, expires_at)
    values ('user', c, c, 'Somebody Famous', 'https://example.test/s.jpg', now() + interval '60 days');
  reset role;
  perform pg_temp.as_server();
  select * into v_row from public.stories where user_id = c;
  perform pg_temp.chk(v_row.author_name = 'Chetan' and v_row.expires_at <= now() + interval '168 hours',
    'a story carries the account''s name and lasts at most seven days');

  raise exception 'ALL_AUTHORSHIP_CHECKS_PASSED';
end $$;
