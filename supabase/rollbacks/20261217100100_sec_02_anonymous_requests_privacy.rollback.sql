-- Rollback for 20261217100100_sec_02_anonymous_requests_privacy.sql (written as 20261216100200)
-- Puts requester ids back on anonymous rows, then restores the policies and function bodies that were live
-- before the migration (read from the database on 2026-12-16), and finally drops the new helpers.

drop trigger if exists ab_prepare_request_privacy on public.requests;
drop function if exists private.prepare_request_privacy();

update public.requests r
   set requester_user_id = o.owner_user_id
  from private.request_owners o
 where r.id = o.request_id
   and r.requester_user_id is null;

update public.proposal_counters c
   set by_user_id = o.owner_user_id
  from public.proposals p
  join private.request_owners o on o.request_id = p.request_id
 where p.id = c.proposal_id
   and c.by_user_id is null
   and c.by_role = 'requester';

-- Policies: drop every policy the migration created, then recreate the ones that existed before it.
drop policy if exists "Proposal parties can read counters" on public.proposal_counters;
drop policy if exists accept_proposals on public.proposals;
drop policy if exists del_requests on public.requests;
drop policy if exists ins_requests on public.requests;
drop policy if exists read_proposals on public.proposals;
drop policy if exists read_requests on public.requests;
drop policy if exists read_requests_anon on public.requests;
drop policy if exists upd_requests on public.requests;
create policy "Proposal parties can read counters" on public.proposal_counters
  as permissive for select to public
  using (((EXISTS ( SELECT 1
   FROM (proposals p
     JOIN requests r ON ((r.id = p.request_id)))
  WHERE ((p.id = proposal_counters.proposal_id) AND ((p.responder_user_id = (( SELECT auth.uid() AS uid))::text) OR (r.requester_user_id = (( SELECT auth.uid() AS uid))::text))))) OR (EXISTS ( SELECT 1
   FROM (proposals p
     JOIN requests r ON ((r.id = p.request_id)))
  WHERE ((p.id = proposal_counters.proposal_id) AND (((( SELECT auth.uid() AS uid))::text = r.requester_user_id) OR ((( SELECT auth.uid() AS uid))::text = p.responder_user_id)))))));
create policy accept_proposals on public.proposals
  as permissive for update to public
  using (((EXISTS ( SELECT 1
   FROM requests r
  WHERE ((r.id = proposals.request_id) AND (r.requester_user_id = (( SELECT auth.uid() AS uid))::text)))) OR (responder_user_id = (( SELECT auth.uid() AS uid))::text)))
  with check ((responder_user_id = (( SELECT auth.uid() AS uid))::text));
create policy del_requests on public.requests
  as permissive for delete to public
  using ((requester_user_id = (( SELECT auth.uid() AS uid))::text));
create policy ins_requests on public.requests
  as permissive for insert to public
  with check ((requester_user_id = (( SELECT auth.uid() AS uid))::text));
create policy read_proposals on public.proposals
  as permissive for select to authenticated
  using (((responder_user_id = (( SELECT auth.uid() AS uid))::text) OR ((responder_type = 'business'::text) AND has_business_scope(responder_entity_id, (( SELECT auth.uid() AS uid))::text, 'leads'::text)) OR (EXISTS ( SELECT 1
   FROM requests r
  WHERE ((r.id = proposals.request_id) AND (r.requester_user_id = (( SELECT auth.uid() AS uid))::text)))) OR is_admin()));
create policy read_requests on public.requests
  as permissive for select to public
  using (((hidden_at IS NULL) OR (requester_user_id = (( SELECT auth.uid() AS uid))::text) OR ( SELECT is_admin() AS is_admin)));
create policy upd_requests on public.requests
  as permissive for update to public
  using ((requester_user_id = (( SELECT auth.uid() AS uid))::text))
  with check ((requester_user_id = (( SELECT auth.uid() AS uid))::text));

-- Function bodies as they were before the migration.
CREATE OR REPLACE FUNCTION private.guard_new_blocked_interaction()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION private.limit_request_posting()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_uid text := auth.uid()::text;
begin
  -- Only a person posting for themselves; server jobs and admins are not limited.
  if v_uid is null or new.requester_user_id is distinct from v_uid or public.is_admin() then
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
end $function$;

CREATE OR REPLACE FUNCTION public._award_request_points()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  perform public._award_leaderboard_points(new.requester_user_id, 2);
  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.accept_proposal(p_proposal_id text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_proposal public.proposals%rowtype;
  v_request public.requests%rowtype;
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

  if v_request.requester_user_id is distinct from v_uid then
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
    v_request.requester_user_id, v_proposal.responder_user_id,
    v_proposal.responder_entity_id, v_proposal.responder_type,
    v_proposal.price, coalesce(v_proposal.message, ''), false, false, 'OFFLINE', 'PENDING'
  ) returning id into v_agreement_id;

  update public.requests set status = 'IN_PROGRESS'
  where id = v_request.id and status = 'OPEN';
  if not found then raise exception 'REQUEST_ALREADY_DECIDED'; end if;

  v_resp_entity_type := case when v_proposal.responder_type in ('business', 'provider') then upper(v_proposal.responder_type) else null end;

  -- Notify rejected sibling proposals with metadata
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

  -- Notify winning provider/business with full scoping and actionable CTAs
  insert into public.notifications (
    user_id,
    type,
    title,
    body,
    deep_link,
    metadata,
    entity_type,
    entity_id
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
$function$;

CREATE OR REPLACE FUNCTION public.accept_proposal_at_price(p_proposal_id text, p_final_price integer)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_original_price integer;
  v_counter_id text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select p.price into v_original_price
  from public.proposals p
  join public.requests r on r.id = p.request_id
  where p.id = p_proposal_id and r.requester_user_id = v_uid;
  if not found then raise exception 'NOT_REQUEST_OWNER'; end if;

  if p_final_price = v_original_price then
    return public.accept_proposal(p_proposal_id);
  end if;

  select c.id into v_counter_id
  from public.proposal_counters c
  join public.proposals p on p.id = c.proposal_id
  where c.proposal_id = p_proposal_id
    and c.by_user_id = p.responder_user_id
    and c.amount = p_final_price
  order by c.created_at desc, c.id desc
  limit 1;

  if v_counter_id is null then raise exception 'PRICE_NOT_NEGOTIATED'; end if;
  return public.accept_proposal_counter(p_proposal_id, v_counter_id);
end
$function$;

CREATE OR REPLACE FUNCTION public.accept_proposal_counter(p_proposal_id text, p_counter_id text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_proposal public.proposals%rowtype;
  v_request public.requests%rowtype;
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

  -- Determine party role and validate bilateral counter offer author
  if v_uid = v_request.requester_user_id then
    v_is_requester := true;
    if v_counter.by_user_id is distinct from v_proposal.responder_user_id then
      raise exception 'COUNTER_NOT_OFFERED_BY_RESPONDER';
    end if;
  elsif v_uid = v_proposal.responder_user_id
        or (v_proposal.responder_type = 'business' and public.has_business_scope(v_proposal.responder_entity_id, v_uid, 'leads'))
        or (v_proposal.responder_type = 'provider' and exists(select 1 from public.providers p where p.id = v_proposal.responder_entity_id and p.user_id = v_uid))
        or public.is_admin(v_uid) then
    v_is_responder := true;
    if v_counter.by_user_id is distinct from v_request.requester_user_id then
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
    v_request.requester_user_id, v_proposal.responder_user_id,
    v_proposal.responder_entity_id, v_proposal.responder_type,
    v_counter.amount::integer, coalesce(v_proposal.message, ''),
    -- Pre-confirm the party that called accept_proposal_counter
    v_is_requester, v_is_responder,
    'OFFLINE', 'PENDING'
  ) returning id into v_agreement_id;

  update public.requests set status = 'IN_PROGRESS'
  where id = v_request.id and status = 'OPEN';
  if not found then raise exception 'REQUEST_ALREADY_DECIDED'; end if;

  -- Notify rejected siblings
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

  v_notif_target := case when v_is_requester then v_proposal.responder_user_id else v_request.requester_user_id end;
  if v_is_requester and v_proposal.responder_type in ('business', 'provider') then
    v_target_entity_type := upper(v_proposal.responder_type);
    v_target_entity_id := v_proposal.responder_entity_id;
  end if;

  begin
    insert into public.notifications (
      user_id,
      type,
      title,
      body,
      deep_link,
      metadata,
      entity_type,
      entity_id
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
$function$;

CREATE OR REPLACE FUNCTION public.admin_cancel_request(p_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_author text;
  v_label text;
begin
  if v_uid is null or not public.is_admin(v_uid) then raise exception 'NOT_ALLOWED'; end if;

  select requester_user_id, coalesce(nullif(title, ''), 'your request')
    into v_author, v_label
    from public.requests where id = p_id and status is distinct from 'CANCELLED';
  if v_author is not null then
    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (v_author, 'SYSTEM', 'Your request was closed',
            'STRYT closed "' || v_label || '" because it broke the community rules. Contact support if you think that''s wrong.',
            '/request/' || p_id, jsonb_build_object('statusPill', 'Closed', 'tone', 'danger'));
  end if;

  update public.requests set status = 'CANCELLED' where id = p_id;
end
$function$;

CREATE OR REPLACE FUNCTION public.group_buy_issue_tokens(p_request_id text, p_agreement_id text, p_business_id text DEFAULT NULL::text, p_unit_price numeric DEFAULT NULL::numeric, p_valid_until timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_req public.requests%rowtype;
  v_agr public.agreements%rowtype;
  v_issued integer := 0;
  m record;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_req from public.requests where id = p_request_id;
  if not found then raise exception 'REQUEST_NOT_FOUND'; end if;
  if v_req.requester_user_id <> v_uid then raise exception 'NOT_INITIATOR'; end if;

  select * into v_agr from public.agreements where id = p_agreement_id;
  if not found then raise exception 'AGREEMENT_NOT_FOUND'; end if;

  for m in
    select user_id, quantity from public.request_me_toos where request_id = p_request_id
    union
    select v_req.requester_user_id, coalesce(
      (select quantity from public.request_me_toos
        where request_id = p_request_id and user_id = v_req.requester_user_id), 1)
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
end
$function$;

CREATE OR REPLACE FUNCTION public.notify_on_proposal()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  req_owner text;
  req_title text;
  v_meta jsonb;
begin
  select requester_user_id, title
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
    user_id,
    type,
    title,
    body,
    deep_link,
    metadata,
    entity_type,
    entity_id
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
$function$;

CREATE OR REPLACE FUNCTION public.notify_on_proposal_broadcast()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  req_owner text;
  req_title text;
  v_meta jsonb;
begin
  select requester_user_id, title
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
    user_id,
    type,
    title,
    body,
    deep_link,
    metadata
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
$function$;

CREATE OR REPLACE FUNCTION public.notify_on_request()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  delta double precision;
  v_meta jsonb;
  v_req_parent text;
  v_req_root text;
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
    -- Requests carry a top-level group (c-home); shops and providers pick a speciality (c-home-plumb). Match on the
    -- group, or the exact speciality when both sides are specialities (same rule as src/lib/categoryMatch.ts).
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
       and coalesce(b.owner_user_id, '') <> new.requester_user_id
       and not public._user_blocks_exists(b.owner_user_id, new.requester_user_id)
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
       and coalesce(p.user_id, '') <> new.requester_user_id
       and not public._user_blocks_exists(p.user_id, new.requester_user_id)
       and p.lat is not null and p.lng is not null
       and p.lat between new.lat - delta and new.lat + delta
       and p.lng between new.lng - delta and new.lng + delta
     limit 200;
  end if;

  -- Everyone else nearby.
  insert into public.notifications (user_id, type, title, body, deep_link, metadata)
  select u.id, 'NEARBY_REQUEST',
         'New request near you',
         coalesce(new.category_name, 'Someone') || ' needs help: "' || left(coalesce(new.title, new.description, 'a request'), 60) || '"',
         '/request/' || new.id,
         v_meta
    from public.users u
   where u.id <> new.requester_user_id
     and not public._user_blocks_exists(u.id, new.requester_user_id)
     and u.lat is not null and u.lng is not null
     -- Shops and providers already told about this request by the targeted inserts above don't get it twice.
     and not exists (
       select 1 from public.notifications n
        where n.user_id = u.id and n.type = 'NEARBY_REQUEST' and n.metadata->>'requestId' = new.id
     )
     and u.lat between new.lat - delta and new.lat + delta
     and u.lng between new.lng - delta and new.lng + delta
   limit 200;

  return new;
end $function$;

CREATE OR REPLACE FUNCTION public.proposal_submit_counter(p_proposal_id text, p_amount numeric, p_message text DEFAULT NULL::text)
 RETURNS proposal_counters
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid text := auth.uid()::text;
  v_proposal public.proposals%rowtype;
  v_request public.requests%rowtype;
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

  if v_uid not in (v_request.requester_user_id, v_proposal.responder_user_id)
     and not (v_proposal.responder_type = 'business' and public.has_business_scope(v_proposal.responder_entity_id, v_uid, 'leads'))
     and not (v_proposal.responder_type = 'provider' and exists(select 1 from public.providers p where p.id = v_proposal.responder_entity_id and p.user_id = v_uid))
     and not public.is_admin(v_uid) then
    raise exception 'NOT_A_PARTY';
  end if;

  if v_request.status <> 'OPEN' or v_proposal.status <> 'SUBMITTED' then
    raise exception 'NEGOTIATION_CLOSED';
  end if;

  insert into public.proposal_counters (proposal_id, by_user_id, amount, message)
  values (p_proposal_id, v_uid, p_amount, left(coalesce(p_message, ''), 1000))
  returning * into v_counter;


  v_is_requester := (v_uid = v_request.requester_user_id);
  v_other := case when v_is_requester then v_proposal.responder_user_id else v_request.requester_user_id end;

  -- Scoping for responder when counter is sent to them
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
      user_id,
      type,
      title,
      body,
      deep_link,
      metadata,
      entity_type,
      entity_id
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
$function$;

CREATE OR REPLACE FUNCTION public.sync_request_me_too()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  req_owner text;
  req_title text;
  req_is_group_buy boolean;
  req_group_target int;
  new_count int;
  v_joiner record;
begin
  if tg_op = 'INSERT' then
    update public.requests
       set me_too_count = coalesce(me_too_count, 0) + 1
     where id = new.request_id
    returning requester_user_id, title, is_group_buy, group_buy_target, me_too_count
      into req_owner, req_title, req_is_group_buy, req_group_target, new_count;

    if req_owner is not null and req_owner <> new.user_id
       and not public._user_blocks_exists(req_owner, new.user_id) then
      insert into public.notifications (user_id, type, title, body, deep_link, metadata)
      values (
        req_owner, 'ME_TOO', 'Someone said "me too"',
        'A neighbor needs "' || coalesce(left(req_title, 60), 'your request') || '" too.',
        '/request/' || new.request_id,
        case when req_is_group_buy and req_group_target is not null
          then jsonb_build_object(
            'dealTitle', req_title,
            'progressCurrent', new_count,
            'progressTarget', req_group_target,
            'tone', 'brand',
            'actions', jsonb_build_array('VIEW_DEAL')
          )
          else null end
      );
    end if;

    if req_is_group_buy and req_group_target is not null and new_count = req_group_target then
      if req_owner is not null then
        -- Notify request owner
        insert into public.notifications (user_id, type, title, body, deep_link, metadata)
        values (
          req_owner, 'GROUP_BUY_UNLOCKED', 'Group buy unlocked!',
          req_group_target || ' neighbors joined "' || coalesce(left(req_title, 60), 'your request') || '" — bulk price unlocked.',
          '/request/' || new.request_id,
          jsonb_build_object(
            'dealTitle', req_title,
            'progressCurrent', new_count,
            'progressTarget', req_group_target,
            'statusPill', 'Unlocked',
            'tone', 'success',
            'actions', jsonb_build_array('VIEW_DEAL', 'SHARE_DEAL')
          )
        );
      end if;

      -- Notify all me_too participants who helped unlock the group buy
      for v_joiner in
        select distinct user_id from public.request_me_toos
        where request_id = new.request_id and user_id is distinct from req_owner
      loop
        begin
          insert into public.notifications (user_id, type, title, body, deep_link, metadata)
          values (
            v_joiner.user_id, 'GROUP_BUY_UNLOCKED', 'Group buy unlocked!',
            'The group buy target of ' || req_group_target || ' was reached for "' || coalesce(left(req_title, 60), 'the request') || '" — bulk price unlocked.',
            '/request/' || new.request_id,
            jsonb_build_object(
              'dealTitle', req_title,
              'progressCurrent', new_count,
              'progressTarget', req_group_target,
              'statusPill', 'Unlocked',
              'tone', 'success',
              'actions', jsonb_build_array('VIEW_DEAL', 'SHARE_DEAL')
            )
          );
        exception when others then null;
        end;
      end loop;
    end if;
    return new;

  elsif tg_op = 'DELETE' then
    update public.requests
       set me_too_count = greatest(0, coalesce(me_too_count, 0) - 1)
     where id = old.request_id;
    return old;
  end if;
  return null;
end;
$function$;

alter table public.proposal_counters alter column by_user_id set not null;
alter table public.proposal_counters drop column if exists by_role;

drop function if exists public.my_request_ids();
drop function if exists public.is_request_owner(text);
drop function if exists private.request_owner_id(text);
drop table if exists private.request_owners;
