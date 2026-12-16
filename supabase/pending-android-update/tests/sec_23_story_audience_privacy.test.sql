-- Rolled-back verification for SEC-23:
-- Proves viewers cannot read allowed_user_ids / hidden_user_ids on public stories rows,
-- hidden users cannot read the story, close_friends enforcement still works server-side,
-- and only the story author can read story_audiences.
begin;
do $$
declare
  v_author text := '00000000-0000-0000-0000-000000002301';
  v_friend text := '00000000-0000-0000-0000-000000002302';
  v_hidden text := '00000000-0000-0000-0000-000000002303';
  v_st_hidden text := 'st_sec23_hidden';
  v_st_close  text := 'st_sec23_close';
  v_row public.stories;
  v_aud_cnt int;
begin
  set local role service_role;
  insert into public.users (id, name, phone) values (v_author, 'Author23', '+919900002301') on conflict (id) do nothing;
  insert into public.users (id, name, phone) values (v_friend, 'Friend23', '+919900002302') on conflict (id) do nothing;
  insert into public.users (id, name, phone) values (v_hidden, 'Hidden23', '+919900002303') on conflict (id) do nothing;

  insert into public.stories (
    id, owner_type, owner_id, user_id, author_name, image_url, expires_at, visibility, hidden_user_ids
  ) values (
    v_st_hidden, 'user', v_author, v_author, 'Author23', 'https://example.com/1.jpg',
    now() + interval '4 hours', 'everyone', array[v_hidden]
  );

  insert into public.stories (
    id, owner_type, owner_id, user_id, author_name, image_url, expires_at, visibility, allowed_user_ids
  ) values (
    v_st_close, 'user', v_author, v_author, 'Author23', 'https://example.com/2.jpg',
    now() + interval '4 hours', 'close_friends', array[v_friend]
  );

  -- Check public stories row wiped arrays
  select * into v_row from public.stories where id = v_st_close;
  if cardinality(v_row.allowed_user_ids) <> 0 or cardinality(v_row.hidden_user_ids) <> 0 then
    raise exception 'SEC-23 FAIL: stories public row retained audience arrays';
  end if;

  -- Friend can see close_friends story and everyone story, but NEVER hidden/allowed UIDs
  reset role;
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_friend, 'role', 'authenticated')::text, true);

  select * into v_row from public.stories where id = v_st_hidden;
  if not found or cardinality(v_row.hidden_user_ids) <> 0 then
    raise exception 'SEC-23 FAIL: allowed viewer leaked hidden_user_ids or lost access';
  end if;

  select * into v_row from public.stories where id = v_st_close;
  if not found or cardinality(v_row.allowed_user_ids) <> 0 then
    raise exception 'SEC-23 FAIL: close friend did not see story or saw allowed_user_ids';
  end if;

  select count(*) into v_aud_cnt from public.story_audiences where story_id in (v_st_hidden, v_st_close);
  if v_aud_cnt <> 0 then
    raise exception 'SEC-23 FAIL: non-author read story_audiences (% rows)', v_aud_cnt;
  end if;

  -- Hidden user cannot see v_st_hidden OR v_st_close
  perform set_config('request.jwt.claims', json_build_object('sub', v_hidden, 'role', 'authenticated')::text, true);
  if exists (select 1 from public.stories where id in (v_st_hidden, v_st_close)) then
    raise exception 'SEC-23 FAIL: excluded/non-friend user saw private story';
  end if;

  -- Author retains full audience visibility via story_audiences
  perform set_config('request.jwt.claims', json_build_object('sub', v_author, 'role', 'authenticated')::text, true);
  select count(*) into v_aud_cnt from public.story_audiences where story_id in (v_st_hidden, v_st_close);
  if v_aud_cnt <> 2 then
    raise exception 'SEC-23 FAIL: author expected 2 story_audiences rows, got %', v_aud_cnt;
  end if;
end $$;
rollback;
