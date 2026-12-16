-- Compatibility halves of SEC-02, SEC-18 and SEC-24 (20261216100200, 101800, 102400): the new client gets its API
-- while the installed Android app keeps reading what it reads today. Rolled back; safe on staging.
begin;

do $test$
declare
  v_uid text := gen_random_uuid()::text;
  v_req text := 'req_compat_' || replace(gen_random_uuid()::text, '-', '');
  v_owner text;
  v_biz text;
  v_upi text;
begin
  set local session_replication_role = replica;
  insert into auth.users (id, aud, role, created_at, updated_at)
    values (v_uid::uuid, 'authenticated', 'authenticated', now(), now());
  insert into public.users (id, name) values (v_uid, 'compat test');
  set local session_replication_role = origin;

  -- SEC-02a: an anonymous post sent with a null owner (new client) is stored with its owner.
  perform set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_uid, true);
  execute 'set local role authenticated';
  insert into public.requests (id, requester_user_id, title, description, is_anonymous, status)
    values (v_req, null, 'compat', 'compat', true, 'OPEN');
  if not public.is_request_owner(v_req) then
    raise exception 'SEC-02a: poster is not the owner of their anonymous request';
  end if;
  if v_req not in (select public.my_request_ids()) then
    raise exception 'SEC-02a: my_request_ids() misses the anonymous request';
  end if;
  -- The installed app's own query still finds it.
  if not exists (select 1 from public.requests where id = v_req and requester_user_id = v_uid) then
    raise exception 'SEC-02a: installed app can no longer find its anonymous request by requester_user_id';
  end if;
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);

  -- SEC-18a: the UPI ID stays on the listing row, is copied to the private row, and clearing clears both.
  select b.id, b.owner_user_id into v_biz, v_owner
    from public.businesses b
   where b.status = 'ACTIVE' and b.deleted_at is null and b.owner_user_id is not null
   limit 1;
  if v_biz is null then
    raise exception 'SEC-18a: no active business on this database to test with';
  end if;

  update public.businesses set upi_id = 'compat@okaxis' where id = v_biz;
  if (select upi_id from public.businesses where id = v_biz) is distinct from 'compat@okaxis' then
    raise exception 'SEC-18a: upi_id is no longer readable on the listing row';
  end if;
  if not (select has_upi from public.businesses where id = v_biz) then
    raise exception 'SEC-18a: has_upi not set';
  end if;
  select upi_id into v_upi from public.listing_private_contacts where target_type = 'BUSINESS' and target_id = v_biz;
  if v_upi is distinct from 'compat@okaxis' then
    raise exception 'SEC-18a: private copy not written';
  end if;

  update public.businesses set upi_id = null where id = v_biz;
  if (select upi_id from public.businesses where id = v_biz) is not null
     or (select has_upi from public.businesses where id = v_biz)
     or (select upi_id from public.listing_private_contacts where target_type = 'BUSINESS' and target_id = v_biz) is not null then
    raise exception 'SEC-18a: clearing the UPI ID from the previous app did not clear it';
  end if;

  -- SEC-24a: totals function exists for signed-in users and poll_votes is still readable as before.
  if not has_function_privilege('authenticated', 'public.poll_vote_totals(text[])', 'execute') then
    raise exception 'SEC-24a: authenticated cannot execute poll_vote_totals';
  end if;
  if not exists (
    select 1 from pg_policies
     where schemaname = 'public' and tablename = 'poll_votes' and policyname = 'Allow read access to poll_votes for all'
  ) then
    raise exception 'SEC-24a: poll_votes read policy changed early';
  end if;
end
$test$;

rollback;
