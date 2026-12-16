-- Rolled-back verification for SEC-24:
-- Proves anon/other authenticated users cannot read another user's poll_votes row,
-- while voter reads only their own row and poll_vote_totals() returns aggregate counts only.
begin;
do $$
declare
  v_voter_a text := '00000000-0000-0000-0000-000000002401';
  v_voter_b text := '00000000-0000-0000-0000-000000002402';
  v_post_id text := 'cp_sec24_probe';
  v_visible_rows int;
  v_total_opt1 bigint;
begin
  set local role service_role;
  insert into public.users (id, name, phone) values (v_voter_a, 'VoterA', '+919900002401') on conflict (id) do nothing;
  insert into public.users (id, name, phone) values (v_voter_b, 'VoterB', '+919900002402') on conflict (id) do nothing;
  insert into public.community_posts (id, author_user_id, title, body, type, poll_options)
  values (
    v_post_id, v_voter_a, 'Best chai?', '', 'POLL',
    '[{"id":"opt1","label":"Ginger"},{"id":"opt2","label":"Masala"}]'::jsonb
  );
  insert into public.poll_votes (post_id, user_id, option_id) values
    (v_post_id, v_voter_a, 'opt1'),
    (v_post_id, v_voter_b, 'opt1');

  reset role;
  set local role anon;
  begin
    select count(*) into v_visible_rows from public.poll_votes where post_id = v_post_id;
    if v_visible_rows <> 0 then
      raise exception 'SEC-24 FAIL: anon read % poll_votes rows', v_visible_rows;
    end if;
  exception when insufficient_privilege then
    null;
  end;

  reset role;
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_voter_a, 'role', 'authenticated')::text, true);

  select count(*) into v_visible_rows from public.poll_votes where post_id = v_post_id;
  if v_visible_rows <> 1 then
    raise exception 'SEC-24 FAIL: authenticated user expected 1 own vote row, saw %', v_visible_rows;
  end if;

  select vote_count into v_total_opt1
    from public.poll_vote_totals(array[v_post_id])
   where option_id = 'opt1';
  if v_total_opt1 is distinct from 2 then
    raise exception 'SEC-24 FAIL: poll_vote_totals returned % instead of 2', v_total_opt1;
  end if;
end $$;
rollback;
