-- SEC-02: Prevent leaking requester_user_id on anonymous requests over PostgREST or Realtime.
-- Moves anonymous request ownership into private.request_owners, nulls public.requests.requester_user_id
-- when is_anonymous = true, updates all ownership-checking policies/triggers/RPCs, and protects
-- requester anonymity across proposal counter-negotiation as well.

-- Remove the bridge (20261216100200_sec_02a) that kept the previous Android app working.
drop trigger if exists a0_fill_anonymous_request_owner on public.requests;
drop function if exists private.fill_anonymous_request_owner();
drop trigger if exists aa_stamp_counter_role on public.proposal_counters;
drop function if exists private.stamp_counter_role();

create table if not exists private.request_owners (
  request_id text primary key references public.requests(id) on delete cascade deferrable initially deferred,
  owner_user_id text not null references public.users(id) on delete cascade
);
create index if not exists request_owners_owner_idx on private.request_owners (owner_user_id);
revoke all on private.request_owners from public, anon, authenticated;

-- Backfill any pre-existing anonymous requests that still carry requester_user_id.
insert into private.request_owners (request_id, owner_user_id)
select id, requester_user_id
  from public.requests
 where requester_user_id is not null
   and coalesce(is_anonymous, false) = true
on conflict (request_id) do nothing;

update public.requests
   set requester_user_id = null
 where coalesce(is_anonymous, false) = true
   and requester_user_id is not null;

-- Add explicit by_role on proposal_counters so negotiation UI and RPCs never need requester_user_id
-- on anonymous requests, and clear requester user IDs from existing anonymous request counters.
alter table public.proposal_counters
  add column if not exists by_role text;
alter table public.proposal_counters
  alter column by_user_id drop not null;

create or replace function private.request_owner_id(p_request_id text)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    (select o.owner_user_id from private.request_owners o where o.request_id = p_request_id),
    (select r.requester_user_id from public.requests r where r.id = p_request_id)
  );
$$;
revoke all on function private.request_owner_id(text) from public, anon, authenticated;

update public.proposal_counters c
   set by_role = case
         when c.by_user_id = private.request_owner_id(p.request_id) then 'requester'
         else 'responder'
       end,
       by_user_id = case
         when c.by_user_id = private.request_owner_id(p.request_id) and coalesce(r.is_anonymous, false) then null
         else c.by_user_id
       end
  from public.proposals p
  join public.requests r on r.id = p.request_id
 where p.id = c.proposal_id
   and (
     c.by_role is null
     or (coalesce(r.is_anonymous, false) and c.by_user_id = private.request_owner_id(p.request_id))
   );

-- VOLATILE on purpose: the INSERT policy (and INSERT ... RETURNING) call this in the same
-- statement whose BEFORE trigger wrote the private.request_owners row. A STABLE function
-- reads the statement's starting snapshot and would reject every anonymous post.
create or replace function public.is_request_owner(p_request_id text)
returns boolean
language sql
volatile
security definer
set search_path = public, pg_temp
as $$
  select (select auth.uid())::text is not null
     and (select auth.uid())::text = private.request_owner_id(p_request_id);
$$;
revoke all on function public.is_request_owner(text) from public, anon;
grant execute on function public.is_request_owner(text) to authenticated, service_role;

create or replace function public.my_request_ids()
returns setof text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select r.id
    from public.requests r
    left join private.request_owners o on o.request_id = r.id
   where (select auth.uid())::text is not null
     and coalesce(r.requester_user_id, o.owner_user_id) = (select auth.uid())::text
   order by r.created_at desc;
$$;
revoke all on function public.my_request_ids() from public, anon;
grant execute on function public.my_request_ids() to authenticated, service_role;

create or replace function private.prepare_request_privacy()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_owner text;
begin
  if tg_op = 'INSERT' then
    -- BEFORE INSERT also fires for INSERT ... ON CONFLICT on an id that already exists. Writing
    -- an owner row here would hand that existing request to the caller, so do nothing and let
    -- the conflict (and the UPDATE policy) decide.
    if exists (select 1 from public.requests r where r.id = new.id) then
      return new;
    end if;

    if (v_uid is not null or coalesce(auth.role(), '') in ('authenticated', 'anon'))
       and coalesce(auth.role(), '') is distinct from 'service_role' then
      if v_uid is null then
        raise exception 'UNAUTHENTICATED' using errcode = '42501';
      end if;
      if new.requester_user_id is not null and new.requester_user_id is distinct from v_uid then
        raise exception 'FORBIDDEN' using errcode = '42501';
      end if;
      v_owner := v_uid;
    else
      v_owner := coalesce(new.requester_user_id, v_uid);
    end if;

    if coalesce(new.is_anonymous, false) then
      if v_owner is not null then
        insert into private.request_owners (request_id, owner_user_id)
        values (new.id, v_owner)
        on conflict (request_id) do nothing;
        if (select o.owner_user_id from private.request_owners o where o.request_id = new.id)
           is distinct from v_owner then
          raise exception 'FORBIDDEN' using errcode = '42501';
        end if;
      end if;
      new.requester_user_id := null;
    else
      new.requester_user_id := v_owner;
    end if;
    return new;
  end if;

  if (v_uid is not null or coalesce(auth.role(), '') in ('authenticated', 'anon'))
     and coalesce(auth.role(), '') is distinct from 'service_role'
     and not public.is_admin() then
    v_owner := coalesce(old.requester_user_id, private.request_owner_id(old.id));
    if coalesce(old.is_anonymous, false) then
      new.is_anonymous := true;
    end if;
    if coalesce(new.is_anonymous, false) then
      if v_owner is not null then
        insert into private.request_owners (request_id, owner_user_id)
        values (old.id, v_owner)
        on conflict (request_id) do nothing;
      end if;
      new.requester_user_id := null;
    else
      new.requester_user_id := v_owner;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.prepare_request_privacy() from public, anon, authenticated;

drop trigger if exists ab_prepare_request_privacy on public.requests;
create trigger ab_prepare_request_privacy
  before insert or update on public.requests
  for each row execute function private.prepare_request_privacy();

-- Update RLS policies on requests, proposals, proposal_counters to support private.request_owners.
drop policy if exists read_requests on public.requests;
drop policy if exists read_requests_anon on public.requests;
create policy read_requests_anon on public.requests
  for select to anon
  using (hidden_at is null);
create policy read_requests on public.requests
  for select to authenticated
  using ((hidden_at is null) or public.is_request_owner(id) or (select public.is_admin()));

drop policy if exists ins_requests on public.requests;
create policy ins_requests on public.requests
  for insert to authenticated
  with check (
    (not coalesce(is_anonymous, false) and requester_user_id = (select auth.uid())::text)
    or (coalesce(is_anonymous, false) and requester_user_id is null and public.is_request_owner(id))
  );

drop policy if exists upd_requests on public.requests;
create policy upd_requests on public.requests
  for update to authenticated
  using (public.is_request_owner(id))
  with check (public.is_request_owner(id));

drop policy if exists del_requests on public.requests;
create policy del_requests on public.requests
  for delete to authenticated
  using (public.is_request_owner(id));

drop policy if exists "Proposal parties can read counters" on public.proposal_counters;
create policy "Proposal parties can read counters" on public.proposal_counters
  for select to authenticated
  using (
    exists (
      select 1
        from public.proposals p
       where p.id = proposal_counters.proposal_id
         and (
           p.responder_user_id = (select auth.uid())::text
           or public.is_request_owner(p.request_id)
         )
    )
  );

drop policy if exists accept_proposals on public.proposals;
create policy accept_proposals on public.proposals
  for update to authenticated
  using (
    public.is_request_owner(request_id)
    or responder_user_id = (select auth.uid())::text
  )
  with check (responder_user_id = (select auth.uid())::text);

drop policy if exists read_proposals on public.proposals;
create policy read_proposals on public.proposals
  for select to authenticated
  using (
    responder_user_id = (select auth.uid())::text
    or (responder_type = 'business' and public.has_business_scope(responder_entity_id, (select auth.uid())::text, 'leads'))
    or public.is_request_owner(request_id)
    or (select public.is_admin())
  );

-- Update triggers and RPCs so anonymous requests enforce limits, blocks, awards, alerts, and deals identically.
create or replace function private.limit_request_posting()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_owner text := coalesce(new.requester_user_id, private.request_owner_id(new.id));
begin
  if v_uid is null or v_owner is distinct from v_uid or public.is_admin() then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('request_post:' || v_uid, 0));
  if (select count(*) from private.request_post_log where user_id = v_uid and at > now() - interval '1 hour') >= 5
     or (select count(*) from private.request_post_log where user_id = v_uid and at > now() - interval '1 day') >= 15 then
    raise exception 'REQUEST_LIMIT_REACHED' using errcode = 'P0001';
  end if;
  insert into private.request_post_log (user_id) values (v_uid);
  delete from private.request_post_log where user_id = v_uid and at < now() - interval '2 days';
  return new;
end;
$$;
revoke all on function private.limit_request_posting() from public, anon, authenticated;

create or replace function public._award_request_points()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_owner text := coalesce(new.requester_user_id, private.request_owner_id(new.id));
begin
  if v_owner is not null then
    perform public._award_leaderboard_points(v_owner, 2);
  end if;
  return new;
end;
$$;
revoke all on function public._award_request_points() from public, anon, authenticated;

create or replace function public.notify_on_request()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  delta double precision;
  v_meta jsonb;
  v_req_parent text;
  v_req_root text;
  v_owner text := coalesce(new.requester_user_id, private.request_owner_id(new.id), '');
begin
  if new.lat is null or new.lng is null then
    return new;
  end if;
  delta := coalesce(new.radius_km, 5) / 111.0;

  v_meta := jsonb_build_object(
    'requestId', new.id,
    'category', new.category_name,
    'imageUrl', new.photos[1],
    'amount', new.budget_max,
    'amountLabel', case when new.budget_min is not null and new.budget_max is not null
                        and new.budget_min <> new.budget_max
                     then '₹' || new.budget_min::text || '–' || new.budget_max::text
                     else 'Budget' end,
    'statusPill', case when coalesce(new.is_urgent, false) then 'Urgent' else null end,
    'tone', case when coalesce(new.is_urgent, false) then 'warning' else 'info' end
  );

  if new.category_id is not null then
    select c.parent_id into v_req_parent from public.categories c where c.id = new.category_id;
    v_req_root := coalesce(v_req_parent, new.category_id);

    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    select b.owner_user_id, 'NEARBY_REQUEST',
           'New ' || coalesce(new.category_name, 'request') || ' request',
           left(coalesce(new.title, new.description, 'A customer nearby needs help'), 80),
           '/business/' || b.id || '/manage/requests',
           v_meta
      from public.businesses b
      left join public.categories bc on bc.id = b.category_id
     where (b.category_id = new.category_id
            or ((bc.parent_id is null or v_req_parent is null) and coalesce(bc.parent_id, b.category_id) = v_req_root))
       and b.status = 'ACTIVE'
       and coalesce(b.owner_user_id, '') <> v_owner
       and (v_owner = '' or not public._user_blocks_exists(b.owner_user_id, v_owner))
       and b.lat is not null and b.lng is not null
       and b.lat between new.lat - delta and new.lat + delta
       and b.lng between new.lng - delta and new.lng + delta
     limit 200;

    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    select p.user_id, 'NEARBY_REQUEST',
           'New ' || coalesce(new.category_name, 'request') || ' request',
           left(coalesce(new.title, new.description, 'A customer nearby needs help'), 80),
           '/provider/' || p.id || '/manage/find-work',
           v_meta
      from public.providers p
      left join public.categories pc on pc.id = p.category_id
     where (p.category_id = new.category_id
            or ((pc.parent_id is null or v_req_parent is null) and coalesce(pc.parent_id, p.category_id) = v_req_root))
       and p.status = 'ACTIVE'
       and coalesce(p.user_id, '') <> v_owner
       and (v_owner = '' or not public._user_blocks_exists(p.user_id, v_owner))
       and p.lat is not null and p.lng is not null
       and p.lat between new.lat - delta and new.lat + delta
       and p.lng between new.lng - delta and new.lng + delta
     limit 200;
  end if;

  insert into public.notifications (user_id, type, title, body, deep_link, metadata)
  select u.id, 'NEARBY_REQUEST',
         'New request near you',
         coalesce(new.category_name, 'Someone') || ' needs help: "' || left(coalesce(new.title, new.description, 'a request'), 60) || '"',
         '/request/' || new.id,
         v_meta
    from public.users u
   where u.id <> v_owner
     and (v_owner = '' or not public._user_blocks_exists(u.id, v_owner))
     and u.lat is not null and u.lng is not null
     and not exists (
       select 1 from public.notifications n
        where n.user_id = u.id and n.type = 'NEARBY_REQUEST' and n.metadata->>'requestId' = new.id
     )
     and u.lat between new.lat - delta and new.lat + delta
     and u.lng between new.lng - delta and new.lng + delta
   limit 200;

  return new;
end;
$$;
revoke all on function public.notify_on_request() from public, anon, authenticated;

create or replace function private.guard_new_blocked_interaction()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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
      v_other := private.request_owner_id(new.request_id);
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

do $patch$
declare
  v_def text := pg_get_functiondef('public.sync_request_me_too()'::regprocedure);
  v_new text;
begin
  if position('private.request_owner_id' in v_def) > 0 then
    return;
  end if;
  v_new := replace(
    v_def,
    'returning requester_user_id, title, is_group_buy, group_buy_target, me_too_count',
    'returning private.request_owner_id(id), title, is_group_buy, group_buy_target, me_too_count'
  );
  if v_new = v_def then
    raise exception 'SEC-02: sync_request_me_too no longer matches the expected definition';
  end if;
  execute v_new;
end
$patch$;

create or replace function public.notify_on_proposal()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  req_owner text;
  req_title text;
  v_meta jsonb;
begin
  select private.request_owner_id(id), title
    into req_owner, req_title
    from public.requests
   where id = new.request_id;

  if req_owner is null or req_owner = new.responder_user_id then
    return new;
  end if;

  v_meta := jsonb_build_object(
    'requestId', new.request_id,
    'requestTitle', coalesce(req_title, 'Custom Request'),
    'proposalId', new.id,
    'proposerName', new.responder_name,
    'avatarUrl', new.responder_avatar,
    'actorName', new.responder_name,
    'amount', new.price,
    'quotedPrice', new.price,
    'amountLabel', 'Quoted',
    'message', coalesce(new.message, ''),
    'statusPill', 'New Quote',
    'tone', 'brand',
    'actions', jsonb_build_array('VIEW_QUOTE', 'ACCEPT_QUOTE', 'COUNTER_QUOTE')
  );

  insert into public.notifications (
    user_id, type, title, body, deep_link, metadata, entity_type, entity_id
  ) values (
    req_owner,
    'PROPOSAL',
    coalesce(new.responder_name, 'A provider') || ' sent a quote',
    '₹' || new.price::text || ' for "' || left(coalesce(req_title, 'your request'), 60) || '"',
    '/request/' || new.request_id,
    v_meta,
    null,
    null
  );

  return new;
end;
$$;
revoke all on function public.notify_on_proposal() from public, anon, authenticated;

create or replace function public.notify_on_proposal_broadcast()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  req_owner text;
  req_title text;
  v_meta jsonb;
begin
  select private.request_owner_id(id), title
    into req_owner, req_title
    from public.requests
   where id = new.request_id;

  v_meta := jsonb_build_object(
    'requestId', new.request_id,
    'requestTitle', coalesce(req_title, 'Group Request'),
    'proposalId', new.id,
    'proposerName', new.responder_name,
    'avatarUrl', new.responder_avatar,
    'actorName', new.responder_name,
    'amount', new.price,
    'quotedPrice', new.price,
    'amountLabel', 'Group Quote',
    'message', coalesce(new.message, ''),
    'statusPill', 'Group Deal',
    'tone', 'brand',
    'actions', jsonb_build_array('VIEW_QUOTE', 'JOIN_DEAL')
  );

  insert into public.notifications (
    user_id, type, title, body, deep_link, metadata
  )
  select mt.user_id,
         'QUOTE_BROADCAST',
         coalesce(new.responder_name, 'A provider') || ' sent a group quote',
         '₹' || new.price::text || ' on "' || left(coalesce(req_title, 'a request you joined'), 60) || '"',
         '/request/' || new.request_id,
         v_meta
    from public.request_me_toos mt
   where mt.request_id = new.request_id
     and mt.user_id <> coalesce(req_owner, '')
     and mt.user_id <> new.responder_user_id;

  return new;
end;
$$;
revoke all on function public.notify_on_proposal_broadcast() from public, anon, authenticated;

create or replace function public.accept_proposal(p_proposal_id text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_proposal public.proposals%rowtype;
  v_request public.requests%rowtype;
  v_req_owner text;
  v_agreement_id text;
  v_rejected_responder text;
  v_resp_entity_type text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_proposal from public.proposals
  where id = p_proposal_id for update;
  if not found then raise exception 'PROPOSAL_NOT_FOUND'; end if;

  select * into v_request from public.requests
  where id = v_proposal.request_id for update;
  if not found then raise exception 'REQUEST_NOT_FOUND'; end if;

  v_req_owner := private.request_owner_id(v_request.id);
  if v_req_owner is distinct from v_uid then
    raise exception 'NOT_REQUEST_OWNER';
  end if;
  if v_request.status <> 'OPEN' or v_proposal.status <> 'SUBMITTED' then
    raise exception 'REQUEST_NOT_OPEN';
  end if;
  if v_proposal.price is null or v_proposal.price <= 0 then
    raise exception 'INVALID_PRICE';
  end if;

  if exists (select 1 from public.agreements a
             where a.request_id = v_request.id or a.proposal_id = p_proposal_id) then
    raise exception 'AGREEMENT_ALREADY_EXISTS';
  end if;

  update public.proposals set status = 'ACCEPTED'
  where id = p_proposal_id and status = 'SUBMITTED';
  if not found then raise exception 'PROPOSAL_ALREADY_DECIDED'; end if;

  insert into public.agreements (
    request_id, request_title, proposal_id,
    requester_user_id, responder_user_id,
    responder_entity_id, responder_type,
    agreed_price, terms, requester_confirmed, responder_confirmed, payment_mode, status
  ) values (
    v_request.id, v_request.title, v_proposal.id,
    v_req_owner, v_proposal.responder_user_id,
    v_proposal.responder_entity_id, v_proposal.responder_type,
    v_proposal.price, coalesce(v_proposal.message, ''), false, false, 'OFFLINE', 'PENDING'
  ) returning id into v_agreement_id;

  update public.requests set status = 'IN_PROGRESS'
  where id = v_request.id and status = 'OPEN';
  if not found then raise exception 'REQUEST_ALREADY_DECIDED'; end if;

  v_resp_entity_type := case when v_proposal.responder_type in ('business', 'provider') then upper(v_proposal.responder_type) else null end;

  for v_rejected_responder in
    update public.proposals set status = 'REJECTED'
    where request_id = v_request.id and id <> p_proposal_id and status = 'SUBMITTED'
    returning responder_user_id
  loop
    begin
      insert into public.notifications (user_id, type, title, body, deep_link, metadata)
      values (
        v_rejected_responder,
        'PROPOSAL',
        'Quote not accepted',
        'The requester went with another quote for "' || left(coalesce(v_request.title, 'this request'), 60) || '".',
        '/request/' || v_request.id,
        jsonb_build_object(
          'requestId', v_request.id,
          'statusPill', 'Not Chosen',
          'tone', 'neutral',
          'actions', jsonb_build_array('VIEW_REQUEST')
        )
      );
    exception when others then null;
    end;
  end loop;

  insert into public.notifications (
    user_id, type, title, body, deep_link, metadata, entity_type, entity_id
  ) values (
    v_proposal.responder_user_id,
    'AGREEMENT',
    'Your quote was accepted! 🎉',
    'Confirm within 12 hours to lock in "' || left(coalesce(v_request.title, 'this request'), 60) || '".',
    '/agreement/' || v_agreement_id,
    jsonb_build_object(
      'agreementId', v_agreement_id,
      'requestId', v_request.id,
      'requestTitle', v_request.title,
      'amount', v_proposal.price,
      'agreedPrice', v_proposal.price,
      'amountLabel', 'Accepted at',
      'statusPill', 'Confirm within 12h',
      'tone', 'success',
      'actions', jsonb_build_array('VIEW_AGREEMENT')
    ),
    v_resp_entity_type,
    v_proposal.responder_entity_id
  );

  return v_agreement_id;
end;
$$;
revoke all on function public.accept_proposal(text) from public, anon;
grant execute on function public.accept_proposal(text) to authenticated, service_role;

create or replace function public.accept_proposal_counter(p_proposal_id text, p_counter_id text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_proposal public.proposals%rowtype;
  v_request public.requests%rowtype;
  v_req_owner text;
  v_counter public.proposal_counters%rowtype;
  v_agreement_id text;
  v_rejected_responder text;
  v_is_requester boolean := false;
  v_is_responder boolean := false;
  v_notif_target text;
  v_target_entity_type text := null;
  v_target_entity_id text := null;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_proposal from public.proposals
  where id = p_proposal_id for update;
  if not found then raise exception 'PROPOSAL_NOT_FOUND'; end if;

  select * into v_request from public.requests
  where id = v_proposal.request_id for update;
  if not found then raise exception 'REQUEST_NOT_FOUND'; end if;

  v_req_owner := private.request_owner_id(v_request.id);

  if v_request.status <> 'OPEN' or v_proposal.status <> 'SUBMITTED' then
    raise exception 'REQUEST_NOT_OPEN';
  end if;

  select * into v_counter
  from public.proposal_counters c
  where c.proposal_id = p_proposal_id
  order by c.created_at desc, c.id desc
  limit 1 for update;

  if not found or v_counter.id is distinct from p_counter_id then
    raise exception 'COUNTER_NOT_LATEST';
  end if;
  if v_counter.amount is null or v_counter.amount <= 0 then
    raise exception 'INVALID_PRICE';
  end if;

  if v_uid = v_req_owner then
    v_is_requester := true;
    if coalesce(v_counter.by_role, case when v_counter.by_user_id = v_proposal.responder_user_id then 'responder' else 'requester' end) <> 'responder' then
      raise exception 'COUNTER_NOT_OFFERED_BY_RESPONDER';
    end if;
  elsif v_uid = v_proposal.responder_user_id
        or (v_proposal.responder_type = 'business' and public.has_business_scope(v_proposal.responder_entity_id, v_uid, 'leads'))
        or (v_proposal.responder_type = 'provider' and exists(select 1 from public.providers p where p.id = v_proposal.responder_entity_id and p.user_id = v_uid))
        or public.is_admin(v_uid) then
    v_is_responder := true;
    if coalesce(v_counter.by_role, case when v_counter.by_user_id = v_req_owner then 'requester' else 'responder' end) <> 'requester' then
      raise exception 'COUNTER_NOT_OFFERED_BY_REQUESTER';
    end if;
  else
    raise exception 'NOT_AUTHORIZED_TO_ACCEPT_COUNTER';
  end if;

  if exists (select 1 from public.agreements a
             where a.request_id = v_request.id or a.proposal_id = p_proposal_id) then
    raise exception 'AGREEMENT_ALREADY_EXISTS';
  end if;

  update public.proposals set status = 'ACCEPTED', price = v_counter.amount
  where id = p_proposal_id and status = 'SUBMITTED';
  if not found then raise exception 'PROPOSAL_ALREADY_DECIDED'; end if;

  insert into public.agreements (
    request_id, request_title, proposal_id,
    requester_user_id, responder_user_id,
    responder_entity_id, responder_type,
    agreed_price, terms, requester_confirmed, responder_confirmed, payment_mode, status
  ) values (
    v_request.id, v_request.title, p_proposal_id,
    v_req_owner, v_proposal.responder_user_id,
    v_proposal.responder_entity_id, v_proposal.responder_type,
    v_counter.amount::integer, coalesce(v_proposal.message, ''),
    v_is_requester, v_is_responder,
    'OFFLINE', 'PENDING'
  ) returning id into v_agreement_id;

  update public.requests set status = 'IN_PROGRESS'
  where id = v_request.id and status = 'OPEN';
  if not found then raise exception 'REQUEST_ALREADY_DECIDED'; end if;

  for v_rejected_responder in
    update public.proposals set status = 'REJECTED'
    where request_id = v_request.id and id <> p_proposal_id and status = 'SUBMITTED'
    returning responder_user_id
  loop
    begin
      insert into public.notifications (user_id, type, title, body, deep_link, metadata)
      values (
        v_rejected_responder,
        'PROPOSAL',
        'Quote not accepted',
        'The requester went with another quote for "' || left(coalesce(v_request.title, 'this request'), 60) || '".',
        '/request/' || v_request.id,
        jsonb_build_object('requestId', v_request.id, 'statusPill', 'Not Chosen', 'tone', 'neutral')
      );
    exception when others then null;
    end;
  end loop;

  v_notif_target := case when v_is_requester then v_proposal.responder_user_id else v_req_owner end;
  if v_is_requester and v_proposal.responder_type in ('business', 'provider') then
    v_target_entity_type := upper(v_proposal.responder_type);
    v_target_entity_id := v_proposal.responder_entity_id;
  end if;

  begin
    insert into public.notifications (
      user_id, type, title, body, deep_link, metadata, entity_type, entity_id
    ) values (
      v_notif_target,
      'AGREEMENT',
      'Counter-offer accepted! 🎉',
      'The counter of ₹' || v_counter.amount::text || ' was accepted. Confirm within 12 hours to lock in.',
      '/agreement/' || v_agreement_id,
      jsonb_build_object(
        'agreementId', v_agreement_id,
        'requestId', v_request.id,
        'requestTitle', v_request.title,
        'amount', v_counter.amount,
        'agreedPrice', v_counter.amount,
        'amountLabel', 'Agreed at',
        'statusPill', 'Confirm within 12h',
        'tone', 'success',
        'actions', jsonb_build_array('VIEW_AGREEMENT')
      ),
      v_target_entity_type,
      v_target_entity_id
    );
  exception when others then null;
  end;

  return v_agreement_id;
end;
$$;
revoke all on function public.accept_proposal_counter(text, text) from public, anon;
grant execute on function public.accept_proposal_counter(text, text) to authenticated, service_role;

create or replace function public.accept_proposal_at_price(p_proposal_id text, p_final_price integer)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_original_price integer;
  v_counter_id text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select p.price into v_original_price
  from public.proposals p
  join public.requests r on r.id = p.request_id
  where p.id = p_proposal_id and private.request_owner_id(r.id) = v_uid;
  if not found then raise exception 'NOT_REQUEST_OWNER'; end if;

  if p_final_price = v_original_price then
    return public.accept_proposal(p_proposal_id);
  end if;

  select c.id into v_counter_id
  from public.proposal_counters c
  join public.proposals p on p.id = c.proposal_id
  where c.proposal_id = p_proposal_id
    and coalesce(c.by_role, case when c.by_user_id = p.responder_user_id then 'responder' else 'requester' end) = 'responder'
    and c.amount = p_final_price
  order by c.created_at desc, c.id desc
  limit 1;

  if v_counter_id is null then raise exception 'PRICE_NOT_NEGOTIATED'; end if;
  return public.accept_proposal_counter(p_proposal_id, v_counter_id);
end;
$$;
revoke all on function public.accept_proposal_at_price(text, integer) from public, anon;
grant execute on function public.accept_proposal_at_price(text, integer) to authenticated, service_role;

create or replace function public.proposal_submit_counter(p_proposal_id text, p_amount numeric, p_message text default null::text)
returns public.proposal_counters
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_proposal public.proposals%rowtype;
  v_request public.requests%rowtype;
  v_req_owner text;
  v_counter public.proposal_counters%rowtype;
  v_other text;
  v_is_requester boolean;
  v_entity_type text;
  v_entity_id text;
  v_meta jsonb;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'INVALID_AMOUNT'; end if;

  select * into v_proposal from public.proposals
  where id = p_proposal_id for update;
  if not found then raise exception 'PROPOSAL_NOT_FOUND'; end if;

  select * into v_request from public.requests
  where id = v_proposal.request_id for update;
  if not found then raise exception 'REQUEST_NOT_FOUND'; end if;

  v_req_owner := private.request_owner_id(v_request.id);

  if v_uid not in (v_req_owner, v_proposal.responder_user_id)
     and not (v_proposal.responder_type = 'business' and public.has_business_scope(v_proposal.responder_entity_id, v_uid, 'leads'))
     and not (v_proposal.responder_type = 'provider' and exists(select 1 from public.providers p where p.id = v_proposal.responder_entity_id and p.user_id = v_uid))
     and not public.is_admin(v_uid) then
    raise exception 'NOT_A_PARTY';
  end if;

  if v_request.status <> 'OPEN' or v_proposal.status <> 'SUBMITTED' then
    raise exception 'NEGOTIATION_CLOSED';
  end if;

  v_is_requester := (v_uid = v_req_owner);

  insert into public.proposal_counters (proposal_id, by_user_id, by_role, amount, message)
  values (
    p_proposal_id,
    case when v_is_requester and coalesce(v_request.is_anonymous, false) then null else v_uid end,
    case when v_is_requester then 'requester' else 'responder' end,
    p_amount,
    left(coalesce(p_message, ''), 1000)
  )
  returning * into v_counter;

  v_other := case when v_is_requester then v_proposal.responder_user_id else v_req_owner end;

  if not v_is_requester then
    v_entity_type := null;
    v_entity_id := null;
  else
    v_entity_type := case when v_proposal.responder_type in ('business', 'provider') then upper(v_proposal.responder_type) else null end;
    v_entity_id := v_proposal.responder_entity_id;
  end if;

  v_meta := jsonb_build_object(
    'requestId', v_request.id,
    'requestTitle', coalesce(v_request.title, 'Request'),
    'proposalId', p_proposal_id,
    'counterId', v_counter.id,
    'amount', p_amount,
    'counterPrice', p_amount,
    'amountLabel', 'Counter-offer',
    'message', coalesce(p_message, ''),
    'statusPill', 'Counter-offer',
    'tone', 'warning',
    'actions', jsonb_build_array('ACCEPT_COUNTER', 'DECLINE_COUNTER', 'VIEW_QUOTE')
  );

  begin
    insert into public.notifications (
      user_id, type, title, body, deep_link, metadata, entity_type, entity_id
    ) values (
      v_other,
      'PROPOSAL_COUNTER',
      'New counter-offer: ₹' || p_amount::text,
      coalesce(p_message, 'Counter-offer on "' || left(coalesce(v_request.title, 'your request'), 50) || '"'),
      '/request/' || v_request.id,
      v_meta,
      v_entity_type,
      v_entity_id
    );
  exception when others then null;
  end;

  return v_counter;
end;
$$;
revoke all on function public.proposal_submit_counter(text, numeric, text) from public, anon;
grant execute on function public.proposal_submit_counter(text, numeric, text) to authenticated, service_role;

create or replace function public.group_buy_issue_tokens(
  p_request_id text,
  p_agreement_id text,
  p_business_id text default null::text,
  p_unit_price numeric default null::numeric,
  p_valid_until timestamp with time zone default null::timestamp with time zone
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_req public.requests%rowtype;
  v_req_owner text;
  v_agr public.agreements%rowtype;
  v_issued integer := 0;
  m record;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_req from public.requests where id = p_request_id;
  if not found then raise exception 'REQUEST_NOT_FOUND'; end if;
  v_req_owner := private.request_owner_id(v_req.id);
  if v_req_owner is distinct from v_uid then raise exception 'NOT_INITIATOR'; end if;

  select * into v_agr from public.agreements where id = p_agreement_id;
  if not found then raise exception 'AGREEMENT_NOT_FOUND'; end if;

  for m in
    select user_id, quantity from public.request_me_toos where request_id = p_request_id
    union
    select v_req_owner, coalesce(
      (select quantity from public.request_me_toos
        where request_id = p_request_id and user_id = v_req_owner), 1)
  loop
    begin
      insert into public.group_buy_tokens (
        token_code, agreement_id, request_id, holder_user_id, issuer_user_id,
        business_id, quantity, unit_price, item_label, valid_until, pickup_pin
      ) values (
        'STRYT-' || upper(substring(md5(gen_random_uuid()::text) from 1 for 4))
                 || '-' || upper(substring(md5(gen_random_uuid()::text) from 1 for 4)),
        p_agreement_id, p_request_id, m.user_id, v_uid,
        p_business_id, coalesce(m.quantity, 1),
        coalesce(p_unit_price, v_agr.agreed_price), v_req.title, p_valid_until,
        case when v_req.fulfillment_type = 'CENTRAL_DROP'
             then lpad((floor(random() * 10000))::int::text, 4, '0')
             else null end
      );
      v_issued := v_issued + 1;
    exception when unique_violation then
      null;
    end;
  end loop;

  update public.requests set group_agreement_id = p_agreement_id where id = p_request_id;

  insert into public.notifications (user_id, type, title, body, deep_link)
  select mt.user_id, 'GROUP_BUY_UNLOCKED', 'Group buy confirmed',
         'Your claim pass for "' || v_req.title || '" is ready',
         '/request/' || p_request_id
    from public.request_me_toos mt
   where mt.request_id = p_request_id and mt.user_id <> v_uid;

  return v_issued;
end;
$$;
revoke all on function public.group_buy_issue_tokens(text, text, text, numeric, timestamptz) from public, anon;
grant execute on function public.group_buy_issue_tokens(text, text, text, numeric, timestamptz) to authenticated, service_role;

create or replace function public.admin_cancel_request(p_id text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_author text;
  v_label text;
begin
  if v_uid is null or not public.is_admin(v_uid) then raise exception 'NOT_ALLOWED'; end if;

  select private.request_owner_id(id), coalesce(nullif(title, ''), 'your request')
    into v_author, v_label
    from public.requests where id = p_id and status is distinct from 'CANCELLED';
  if v_author is not null then
    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (v_author, 'SYSTEM', 'Your request was closed',
            'STRYT closed "' || v_label || '" because it broke the community rules. Contact support if you think that''s wrong.',
            '/request/' || p_id, jsonb_build_object('statusPill', 'Closed', 'tone', 'danger'));
  end if;

  update public.requests set status = 'CANCELLED' where id = p_id;
end;
$$;
revoke all on function public.admin_cancel_request(text) from public, anon;
grant execute on function public.admin_cancel_request(text) to authenticated, service_role;
