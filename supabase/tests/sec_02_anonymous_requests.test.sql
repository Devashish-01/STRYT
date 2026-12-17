-- SEC-02 regression & exploit proof (safe: always rolls back)
begin;

do $$
declare
  v_u1 text;
  v_u2 text;
  v_cat text;
  v_req_id text := 'sec02_anon_' || extract(epoch from clock_timestamp())::bigint::text;
  v_prop_id text := 'sec02_prop_' || extract(epoch from clock_timestamp())::bigint::text;
  v_visible_uid text;
  v_owner_check boolean;
begin
  select id into v_u1 from public.users order by created_at asc limit 1;
  select id into v_u2 from public.users where id <> v_u1 order by created_at asc limit 1;
  select id into v_cat from public.categories limit 1;
  if v_u1 is null or v_u2 is null or v_cat is null then
    raise notice 'SEC-02 skipped: need 2 users + 1 category';
    return;
  end if;

  -- Act as authenticated requester u1 creating an anonymous request
  perform set_config('request.jwt.claims', json_build_object('sub', v_u1, 'role', 'authenticated')::text, true);
  set local role authenticated;

  insert into public.requests (id, requester_user_id, category_id, title, description, is_anonymous, lat, lng, status)
  values (v_req_id, v_u1, v_cat, 'Need help privately', 'Anonymous test', true, 12.97, 77.59, 'OPEN')
  returning requester_user_id into v_visible_uid;

  if v_visible_uid is not null then
    raise exception 'SEC-02 FAIL: anonymous request exposed requester_user_id=% on insert', v_visible_uid;
  end if;

  if not public.is_request_owner(v_req_id) then
    raise exception 'SEC-02 FAIL: creator does not own their anonymous request';
  end if;

  if not exists (select 1 from public.my_request_ids() id where id = v_req_id) then
    raise exception 'SEC-02 FAIL: creator my_request_ids() missing anonymous request';
  end if;

  -- Owner can update their anonymous request even with requester_user_id = null
  update public.requests set title = 'Updated privately' where id = v_req_id;
  if not found then
    raise exception 'SEC-02 FAIL: creator could not update own anonymous request';
  end if;

  -- Switch to responder u2: cannot see requester_user_id, is_request_owner must be false, cannot update
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_u2, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select requester_user_id into v_visible_uid from public.requests where id = v_req_id;
  if v_visible_uid is not null then
    raise exception 'SEC-02 FAIL: responder read requester_user_id=% on anonymous request', v_visible_uid;
  end if;

  select public.is_request_owner(v_req_id) into v_owner_check;
  if v_owner_check then
    raise exception 'SEC-02 FAIL: responder wrongly marked as owner';
  end if;

  -- An INSERT that collides with someone else's request id must not transfer ownership.
  begin
    insert into public.requests (id, requester_user_id, category_id, title, description, is_anonymous, lat, lng, status)
    values (v_req_id, v_u2, v_cat, 'Hijack', 'Hijack', true, 12.97, 77.59, 'OPEN')
    on conflict (id) do nothing;
  exception when insufficient_privilege then
    null;
  end;
  if public.is_request_owner(v_req_id) then
    raise exception 'SEC-02 FAIL: ON CONFLICT insert transferred ownership of another user''s request';
  end if;

  insert into public.proposals (id, request_id, responder_user_id, responder_type, responder_name, price, status)
  values (v_prop_id, v_req_id, v_u2, 'user', 'Responder', 500, 'SUBMITTED');

  -- Switch back to u1 and accept proposal -> agreement must capture real owner u1
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_u1, 'role', 'authenticated')::text, true);
  set local role authenticated;

  if public.accept_proposal(v_prop_id) is null then
    raise exception 'SEC-02 FAIL: accept_proposal failed on anonymous request';
  end if;

  reset role;
  if pg_get_functiondef('public.sync_request_me_too()'::regprocedure) not like '%private.request_owner_id(id)%' then
    raise exception 'SEC-02 FAIL: me-too notifications still read requests.requester_user_id';
  end if;

  if exists (
    select 1 from public.requests where coalesce(is_anonymous, false) = true and requester_user_id is not null
  ) then
    raise exception 'SEC-02 FAIL: unmasked anonymous request rows remain';
  end if;

  raise notice 'SEC-02 PASS';
end $$;

rollback;
