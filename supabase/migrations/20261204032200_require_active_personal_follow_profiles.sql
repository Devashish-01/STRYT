create or replace function private.lock_active_personal_follow_parties(p_first text, p_second text)
returns boolean language sql set search_path = public, pg_temp as $$
  select count(*) = 2 from (
    select u.id from public.users u
    where u.id in (p_first, p_second) and u.customer_enabled and u.customer_deleted_at is null
    order by u.id for share
  ) as active_parties;
$$;
revoke all on function private.lock_active_personal_follow_parties(text, text) from public, anon, authenticated;

create or replace function public.set_personal_follow(p_target_user_id text, p_follow boolean)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null or p_target_user_id is null or p_target_user_id = v_uid or p_follow is null then
    raise exception 'This follow is unavailable.' using errcode = '42501';
  end if;
  perform private.lock_follow_pair(v_uid, p_target_user_id);
  if not p_follow then
    delete from public.follow_requests where requester_user_id = v_uid and target_user_id = p_target_user_id;
    perform private.remove_follow_request_notice(v_uid, p_target_user_id);
    delete from public.follows where follower_user_id = v_uid and target_id = p_target_user_id
      and target_type in ('USER', 'user');
    return 'NONE';
  end if;

  if not private.lock_active_personal_follow_parties(v_uid, p_target_user_id) then
    raise exception 'This follow is unavailable.' using errcode = '42501';
  end if;
  perform private.assert_not_blocked(v_uid, p_target_user_id);
  if exists (
    select 1 from public.follows f where f.follower_user_id = v_uid and f.target_id = p_target_user_id
      and f.target_type in ('USER', 'user')
  ) then return 'FOLLOWING'; end if;
  insert into public.follow_requests (requester_user_id, target_user_id)
  values (v_uid, p_target_user_id) on conflict do nothing;
  if found then
    insert into public.notifications (user_id, type, title, body, deep_link, entity_type, entity_id, metadata)
    values (p_target_user_id, 'SYSTEM', 'New follow request', 'Review this request in Followers.',
      '/followers', 'CUSTOMER', p_target_user_id, jsonb_build_object('followRequesterId', v_uid));
  end if;
  return 'REQUESTED';
end;
$$;
revoke all on function public.set_personal_follow(text, boolean) from public, anon;
grant execute on function public.set_personal_follow(text, boolean) to authenticated;

create or replace function public.respond_to_follow_request(p_requester_user_id text, p_accept boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid text := auth.uid()::text;
  v_requested boolean;
begin
  if v_uid is null or p_requester_user_id is null or v_uid = p_requester_user_id or p_accept is null then
    raise exception 'This follow request is unavailable.' using errcode = '42501';
  end if;
  perform private.lock_follow_pair(v_uid, p_requester_user_id);
  -- Lock users before touching the request. Finalized deletion takes the
  -- user lock first, then clears its requests and accepted relationships.
  if p_accept and not private.lock_active_personal_follow_parties(v_uid, p_requester_user_id) then
    raise exception 'This follow request is unavailable.' using errcode = '42501';
  end if;
  delete from public.follow_requests where requester_user_id = p_requester_user_id and target_user_id = v_uid;
  v_requested := found;
  perform private.remove_follow_request_notice(p_requester_user_id, v_uid);
  if not v_requested or not p_accept then return; end if;
  perform private.assert_not_blocked(v_uid, p_requester_user_id);
  insert into public.follows (follower_user_id, target_type, target_id)
  select p_requester_user_id, 'USER', v_uid
  where not exists (
    select 1 from public.follows f where f.follower_user_id = p_requester_user_id
      and f.target_id = v_uid and f.target_type in ('USER', 'user')
  ) on conflict do nothing;
end;
$$;
revoke all on function public.respond_to_follow_request(text, boolean) from public, anon;
grant execute on function public.respond_to_follow_request(text, boolean) to authenticated;

create or replace function private.remove_deleted_customer_follow_requests()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_request record;
begin
  delete from private.notification_digest_state where user_id = new.id;
  for v_request in
    delete from public.follow_requests
    where requester_user_id = new.id or target_user_id = new.id
    returning requester_user_id, target_user_id
  loop
    perform private.remove_follow_request_notice(v_request.requester_user_id, v_request.target_user_id);
  end loop;
  delete from public.follows
  where target_type in ('USER', 'user') and (follower_user_id = new.id or target_id = new.id);
  return new;
end;
$$;
revoke all on function private.remove_deleted_customer_follow_requests() from public, anon, authenticated;
