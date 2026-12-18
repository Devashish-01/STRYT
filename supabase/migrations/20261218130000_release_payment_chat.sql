-- Only an eligible payer may resolve a payment destination. Never persist coordinates in chat alerts.
create or replace function public.get_payment_upi_destination(
  p_target_type text,
  p_target_id text,
  p_context_type text default null::text,
  p_context_id text default null::text
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_type text := upper(trim(coalesce(p_target_type, '')));
  v_ctx text := upper(trim(coalesce(p_context_type, '')));
  v_upi text;
  v_allowed boolean := false;
  v_target_key text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if v_type not in ('BUSINESS', 'PROVIDER') or nullif(trim(coalesce(p_target_id, '')), '') is null then
    raise exception 'INVALID_TARGET';
  end if;

  if v_type = 'BUSINESS' then
    select coalesce(nullif(btrim(lpc.upi_id), ''), nullif(btrim(b.upi_id), ''))
      into v_upi
      from public.businesses b
      left join public.listing_private_contacts lpc
        on lpc.target_type = 'BUSINESS' and lpc.target_id = b.id
     where b.id = p_target_id;
  else
    select coalesce(nullif(btrim(lpc.upi_id), ''), nullif(btrim(p.upi_id), ''))
      into v_upi
      from public.providers p
      left join public.listing_private_contacts lpc
        on lpc.target_type = 'PROVIDER' and lpc.target_id = p.id
     where p.id = p_target_id;
  end if;

  -- Owners and payment staff can always inspect their own UPI ID.
  if (v_type = 'BUSINESS' and public.has_business_scope(p_target_id, v_uid, 'money'))
     or (v_type = 'PROVIDER' and exists (select 1 from public.providers p where p.id = p_target_id and p.user_id = v_uid))
     or public.is_admin(v_uid) then
    return v_upi;
  end if;

  if v_ctx = 'APPOINTMENT' and p_context_id is not null then
    v_allowed := exists (
      select 1 from public.appointments a
       where a.id = p_context_id
         and a.customer_user_id = v_uid
         and a.target_type = v_type
         and a.target_id = p_target_id
         and a.status in ('PENDING', 'ACCEPTED', 'COMPLETED')
         and a.payment_status in ('UNPAID', 'REJECTED', 'PENDING_CONFIRM')
    );
  elsif v_ctx = 'QUEUE_TOKEN' and p_context_id is not null then
    v_allowed := v_type = 'BUSINESS' and exists (
      select 1 from public.queue_tokens q
       where q.id::text = p_context_id
         and q.customer_user_id = v_uid
         and q.business_id = p_target_id
         and q.status in ('WAITING', 'CALLED', 'SERVED')
    );
  elsif v_ctx = 'AGREEMENT' and p_context_id is not null then
    v_allowed := exists (
      select 1 from public.agreements a
       where a.id = p_context_id
         and a.requester_user_id = v_uid
         and a.status = 'ACTIVE'
         and coalesce(a.payment_status, 'UNPAID') in ('UNPAID', 'REJECTED', 'PENDING_CONFIRM')
         and (
           -- Entity proposals pay only the named entity. Never fall through to a staff member's personal listing.
           (a.responder_entity_id = p_target_id and upper(a.responder_type) = v_type
            and ((v_type = 'PROVIDER' and exists (
                    select 1 from public.providers p where p.id = p_target_id and p.user_id = a.responder_user_id))
              or (v_type = 'BUSINESS' and public.has_business_scope(p_target_id, a.responder_user_id, 'leads'))))
           -- A personal proposal may use the responder's own listing, never a delegated business.
           or (a.responder_entity_id is null and lower(coalesce(a.responder_type, 'user')) = 'user'
               and ((v_type = 'PROVIDER' and exists (
                       select 1 from public.providers p where p.id = p_target_id and p.user_id = a.responder_user_id))
                 or (v_type = 'BUSINESS' and exists (
                       select 1 from public.businesses b where b.id = p_target_id and b.owner_user_id = a.responder_user_id))))
         )
    );
  elsif v_ctx = 'BULK_DEAL' and p_context_id is not null then
    v_allowed := v_type = 'BUSINESS' and exists (
      select 1
        from public.bulk_deal_pledges bp
        join public.bulk_deals bd on bd.id = bp.deal_id
       where bp.deal_id = p_context_id
         and bp.user_id = v_uid
         and bd.business_id = p_target_id
         and bp.deposit_status in ('UNPAID', 'REJECTED', 'PENDING_CONFIRM')
    );
  elsif v_ctx = 'PG_RESIDENT' and p_context_id is not null then
    v_allowed := v_type = 'BUSINESS' and exists (
      select 1 from public.pg_residents r
       where r.id::text = p_context_id
         and r.user_id = v_uid
         and r.business_id = p_target_id
         and r.status in ('ACTIVE', 'NOTICE')
         and r.link_status = 'LINKED'
    );
  elsif v_ctx in ('WALK_IN', 'CUSTOM') then
    -- Pre-claim sheets open before a payment row exists; require active listing with payments enabled
    -- plus a strict per-user anti-harvesting rate limit across distinct targets.
    if (v_type = 'BUSINESS' and exists (
      select 1 from public.businesses b
       where b.id = p_target_id and b.status = 'ACTIVE' and coalesce(b.owner_enabled, true) and b.deleted_at is null
    )) or (v_type = 'PROVIDER' and v_ctx = 'CUSTOM' and exists (
      select 1 from public.providers p
       where p.id = p_target_id and p.status = 'ACTIVE' and coalesce(p.owner_enabled, true) and p.deleted_at is null
    )) then
      if public.seller_feature_enabled_for_write(lower(v_type), p_target_id, 'payments') then
        v_target_key := v_type || ':' || p_target_id;
        perform pg_advisory_xact_lock(hashtextextended('upi_lookup:' || v_uid, 0));
        if not exists (
          select 1 from private.upi_lookup_log l
           where l.user_id = v_uid and l.target_key = v_target_key and l.created_at > now() - interval '12 hours'
        ) then
          if (select count(distinct l.target_key) from private.upi_lookup_log l
               where l.user_id = v_uid and l.created_at > now() - interval '1 hour') >= 5
             or (select count(distinct l.target_key) from private.upi_lookup_log l
               where l.user_id = v_uid and l.created_at > now() - interval '24 hours') >= 12 then
            raise exception 'RATE_LIMIT_EXCEEDED';
          end if;
          insert into private.upi_lookup_log (user_id, target_key) values (v_uid, v_target_key);
          delete from private.upi_lookup_log where user_id = v_uid and created_at < now() - interval '2 days';
        end if;
        v_allowed := true;
      end if;
    end if;
  end if;

  if not v_allowed then
    raise exception 'PAYMENT_CONTEXT_REQUIRED' using errcode = '42501';
  end if;

  return v_upi;
end;
$$;
revoke all on function public.get_payment_upi_destination(text, text, text, text) from public, anon;
grant execute on function public.get_payment_upi_destination(text, text, text, text) to authenticated, service_role;

create or replace function public.notify_on_chat_message()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  v_recipient text;
  v_conversation public.conversations%rowtype;
  v_entity_type text := 'CUSTOMER';
  v_entity_id text;
  v_business_id text;
  v_sender_name text;
  v_sender_avatar text;
begin
  select * into v_conversation from public.conversations c where c.id = new.conversation_id;
  v_recipient := case when v_conversation.participant_a = new.sender_id then v_conversation.participant_b
                      when v_conversation.participant_b = new.sender_id then v_conversation.participant_a end;
  if v_recipient is null or public._user_blocks_exists(new.sender_id, v_recipient) then return new; end if;

  v_entity_id := v_recipient;
  v_business_id := private.chat_recipient_business(v_conversation, v_recipient);
  if v_business_id is not null then
    if not public.has_business_scope(v_business_id, v_recipient, 'leads') then return new; end if;
    v_entity_type := 'BUSINESS';
    v_entity_id := v_business_id;
  elsif lower(v_conversation.subject_type) = 'provider' and exists (
    select 1 from public.providers p where p.id = v_conversation.subject_id and p.user_id = v_recipient
  ) then
    v_entity_type := 'PROVIDER';
    v_entity_id := v_conversation.subject_id;
  end if;

  select coalesce(name, alias, 'Someone'), avatar into v_sender_name, v_sender_avatar
    from public.users where id = new.sender_id;

  begin
    insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
    values (
      v_recipient, 'CHAT', coalesce(v_sender_name, 'New message'),
      case when new.kind = 'LOCATION' then 'Shared a location'
           when new.image_url is not null and (new.body is null or new.body = '')
        then '📷 Sent a photo' else substring(new.body from 1 for 100) end,
      '/chat/' || new.conversation_id,
      jsonb_build_object(
        'conversationId', new.conversation_id, 'senderId', new.sender_id,
        'senderName', v_sender_name, 'avatarUrl', v_sender_avatar, 'statusPill', 'New Message',
        'tone', 'brand', 'actions', jsonb_build_array('REPLY_CHAT', 'OPEN_CHAT')
      ),
      v_entity_type, v_entity_id
    );
  exception when others then null; end;
  return new;
end;
$$;
revoke all on function public.notify_on_chat_message() from public, anon, authenticated;

notify pgrst, 'reload schema';
