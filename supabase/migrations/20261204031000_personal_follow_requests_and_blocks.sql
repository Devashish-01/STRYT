create table public.follow_requests (
  requester_user_id text not null references public.users(id) on delete cascade,
  target_user_id text not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (requester_user_id, target_user_id),
  check (requester_user_id <> target_user_id)
);

create index follow_requests_inbox_idx on public.follow_requests (target_user_id, created_at desc);
alter table public.follow_requests enable row level security;
revoke all on public.follow_requests from public, anon, authenticated;
grant select on public.follow_requests to authenticated;
create policy read_own_follow_requests on public.follow_requests for select to authenticated
  using ((select auth.uid())::text in (requester_user_id, target_user_id));

create or replace function private.lock_follow_pair(p_a text, p_b text)
returns void language sql set search_path = public, pg_temp as $$
  select pg_advisory_xact_lock(hashtextextended('follow:' || least(p_a, p_b) || ':' || greatest(p_a, p_b), 0));
$$;
revoke all on function private.lock_follow_pair(text, text) from public, anon, authenticated;

create or replace function private.assert_not_blocked(p_a text, p_b text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_a is not null and p_b is not null and p_a <> p_b and public._user_blocks_exists(p_a, p_b) then
    raise exception 'This interaction is unavailable.' using errcode = '42501';
  end if;
end;
$$;
revoke all on function private.assert_not_blocked(text, text) from public, anon, authenticated;

create or replace function private.follow_target_owner(p_type text, p_target text)
returns text language sql stable set search_path = public, pg_temp as $$
  select case upper(p_type)
    when 'USER' then (select u.id from public.users u where u.id = p_target)
    when 'BUSINESS' then (select b.owner_user_id from public.businesses b where b.id = p_target)
    when 'PROVIDER' then (select p.user_id from public.providers p where p.id = p_target)
  end;
$$;
revoke all on function private.follow_target_owner(text, text) from public, anon, authenticated;

create or replace function private.guard_follow_write()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_owner text := private.follow_target_owner(new.target_type, new.target_id);
  v_actor text := auth.uid()::text;
begin
  if v_owner is null or v_owner = new.follower_user_id then
    raise exception 'This follow is unavailable.' using errcode = '42501';
  end if;
  perform private.lock_follow_pair(new.follower_user_id, v_owner);
  perform private.assert_not_blocked(new.follower_user_id, v_owner);
  -- The approval RPC runs within the target's authenticated identity. Older
  -- clients can still write their direct Business and Provider follows.
  if upper(new.target_type) = 'USER' and v_actor is not null and v_actor <> v_owner then
    raise exception 'A follow request must be approved first.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_follow_write() from public, anon, authenticated;
create trigger guard_follow_write before insert or update of follower_user_id, target_type, target_id
  on public.follows for each row execute function private.guard_follow_write();

create or replace function private.remove_follow_request_notice(p_requester text, p_target text)
returns void language sql set search_path = public, pg_temp as $$
  delete from public.notifications where user_id = p_target and type = 'SYSTEM'
    and deep_link = '/followers' and metadata->>'followRequesterId' = p_requester;
$$;
revoke all on function private.remove_follow_request_notice(text, text) from public, anon, authenticated;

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
  perform private.assert_not_blocked(v_uid, p_target_user_id);
  if not exists (
    select 1 from public.users u where u.id = p_target_user_id
      and u.customer_enabled and u.customer_deleted_at is null
  ) then
    raise exception 'This follow is unavailable.' using errcode = '42501';
  end if;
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

create or replace function private.remove_blocked_follows()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform private.lock_follow_pair(new.blocker_user_id, new.blocked_user_id);
  delete from public.follow_requests r
  where (r.requester_user_id = new.blocker_user_id and r.target_user_id = new.blocked_user_id)
     or (r.requester_user_id = new.blocked_user_id and r.target_user_id = new.blocker_user_id);
  perform private.remove_follow_request_notice(new.blocker_user_id, new.blocked_user_id);
  perform private.remove_follow_request_notice(new.blocked_user_id, new.blocker_user_id);
  delete from public.follows f
  where (f.follower_user_id = new.blocker_user_id
         and private.follow_target_owner(f.target_type, f.target_id) = new.blocked_user_id)
     or (f.follower_user_id = new.blocked_user_id
         and private.follow_target_owner(f.target_type, f.target_id) = new.blocker_user_id);
  return new;
end;
$$;
revoke all on function private.remove_blocked_follows() from public, anon, authenticated;
create trigger remove_blocked_follows after insert on public.user_blocks
  for each row execute function private.remove_blocked_follows();

delete from public.follows f using public.user_blocks b
where (f.follower_user_id = b.blocker_user_id and private.follow_target_owner(f.target_type, f.target_id) = b.blocked_user_id)
   or (f.follower_user_id = b.blocked_user_id and private.follow_target_owner(f.target_type, f.target_id) = b.blocker_user_id);

-- Block new contact and work only. Existing records still use their normal
-- payment, completion, cancellation, review, and safety-report paths.
create or replace function private.guard_new_blocked_interaction()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_actor text;
  v_other text;
  v_owner text;
  v_pair record;
begin
  case tg_table_name
    when 'appointments' then
      v_actor := new.customer_user_id;
      v_other := coalesce(private.follow_target_owner(new.target_type, new.target_id), new.target_owner_user_id);
    when 'proposals' then
      v_actor := new.responder_user_id;
      select r.requester_user_id into v_other from public.requests r where r.id = new.request_id;
      v_owner := private.follow_target_owner(new.responder_type, new.responder_entity_id);
    when 'conversations' then
      v_actor := new.participant_a;
      v_other := new.participant_b;
      v_owner := private.follow_target_owner(new.subject_type, new.subject_id);
    when 'leads' then
      v_actor := new.from_user_id;
      v_other := case when new.business_id is not null
        then private.follow_target_owner('BUSINESS', new.business_id)
        else private.follow_target_owner('PROVIDER', new.provider_id)
      end;
    when 'business_qna' then
      if tg_op = 'UPDATE' and (new.answer is null or new.answer is not distinct from old.answer) then return new; end if;
      v_actor := new.asker_user_id;
      v_other := private.follow_target_owner('BUSINESS', new.business_id);
    when 'queue_tokens' then
      v_actor := new.customer_user_id;
      v_other := private.follow_target_owner('BUSINESS', new.business_id);
  end case;
  -- All checks use the same pair locks as a block write. Sort multiple
  -- conversation relationships consistently before checking them.
  for v_pair in
    select distinct least(a, b) as a, greatest(a, b) as b
    from unnest(array[v_actor, v_owner, v_owner],
      array[v_other, v_other, case when tg_table_name = 'conversations' then v_actor end]) as pair(a, b)
    where pair.a is not null and pair.b is not null and pair.a <> pair.b
    order by 1, 2
  loop
    perform private.lock_follow_pair(v_pair.a, v_pair.b);
    perform private.assert_not_blocked(v_pair.a, v_pair.b);
  end loop;
  return new;
end;
$$;
revoke all on function private.guard_new_blocked_interaction() from public, anon, authenticated;

create trigger guard_new_blocked_appointment before insert on public.appointments
  for each row execute function private.guard_new_blocked_interaction();
create trigger guard_new_blocked_proposal before insert on public.proposals
  for each row execute function private.guard_new_blocked_interaction();
create trigger guard_new_blocked_chat before insert on public.conversations
  for each row execute function private.guard_new_blocked_interaction();
create trigger guard_new_blocked_lead before insert on public.leads
  for each row execute function private.guard_new_blocked_interaction();
create trigger guard_new_blocked_qna before insert or update of answer on public.business_qna
  for each row execute function private.guard_new_blocked_interaction();
create trigger guard_new_blocked_queue before insert on public.queue_tokens
  for each row execute function private.guard_new_blocked_interaction();
