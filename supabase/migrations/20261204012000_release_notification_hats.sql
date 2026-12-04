-- A console-path notification belongs to that console even when a legacy writer
-- omitted its entity columns. Storefront links do not identify a seller hat.
create or replace function private.tag_notification_console()
returns trigger language plpgsql set search_path = public
as $$
declare
  v_path text[];
begin
  if new.entity_type is null then
    v_path := regexp_match(new.deep_link, '^/(business|provider)/([^/?#]+)/manage([/?#]|$)');
    if v_path is not null then
      new.entity_type := upper(v_path[1]);
      new.entity_id := v_path[2];
    elsif new.deep_link ~ '^/delivery([/?#]|$)' then
      new.entity_type := 'DELIVERY';
      new.entity_id := new.user_id;
    else
      new.entity_type := 'CUSTOMER';
      new.entity_id := new.user_id;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.tag_notification_console() from public, anon, authenticated;

drop trigger if exists tag_notification_console on public.notifications;
create trigger tag_notification_console before insert on public.notifications
for each row execute function private.tag_notification_console();

update public.notifications
set entity_type = upper(split_part(deep_link, '/', 2)),
    entity_id = split_part(deep_link, '/', 3)
where entity_type is null
  and deep_link ~ '^/(business|provider)/[^/?#]+/manage([/?#]|$)';

create or replace function private.notification_business_scope(p_type text, p_link text, p_metadata jsonb)
returns text language sql immutable set search_path = public
as $$
  select case
    when p_type in ('PAYMENT_CLAIM', 'CUSTOM_PAYMENT_RECEIVED', 'BULK_DEAL_DEPOSIT_CLAIMED')
      or p_metadata->'actions' ?| array['CONFIRM_PAYMENT', 'CONFIRM_CUSTOM_PAYMENT'] then 'money'
    when p_type = 'QUEUE_UPDATE' or p_link ~ '/manage/queue([/?#]|$)' then 'queue'
    when p_type in ('APPOINTMENT', 'DELIVERY') then 'appointments'
    when p_type in ('BULK_DEAL', 'BULK_DEAL_PLEDGE') then 'catalog'
    when p_type in ('QNA', 'REQUEST', 'NEARBY_REQUEST', 'CHAT', 'MESSAGE') then 'leads'
    else null
  end;
$$;
revoke all on function private.notification_business_scope(text, text, jsonb) from public, anon, authenticated;
grant execute on function private.notification_business_scope(text, text, jsonb) to service_role;

-- Invoker privileges are intentional. Clients who directly insert their own
-- notification must never be able to invoke distribution to the business.
create or replace function private.distribute_business_notification()
returns trigger language plpgsql set search_path = public
as $$
declare
  v_scope text;
begin
  if current_user not in ('postgres', 'supabase_admin', 'service_role') or new.entity_type is distinct from 'BUSINESS'
     or new.type in ('CHAT', 'MESSAGE') then
    return new;
  end if;
  v_scope := private.notification_business_scope(new.type, new.deep_link, new.metadata);
  if v_scope is null or not exists (
    select 1 from public.businesses b where b.id = new.entity_id and b.owner_user_id = new.user_id
  ) then
    return new;
  end if;

  insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
  select distinct s.grantee_user_id, new.type, new.title, new.body, new.deep_link, new.metadata, new.entity_type, new.entity_id
  from public.business_access_sessions s
  where s.business_id = new.entity_id and s.status = 'ACTIVE'
    and (s.expires_at is null or s.expires_at > now())
    and (s.access_level = 'FULL' or v_scope = any(s.scopes))
    and private.business_session_available(s.source, s.terminal_auth_session_id, s.grantee_user_id)
    and s.grantee_user_id <> new.user_id
    and s.grantee_user_id is distinct from (select auth.uid())::text;
  return new;
end;
$$;
revoke all on function private.distribute_business_notification() from public, anon, authenticated;

drop trigger if exists distribute_business_notification on public.notifications;
create trigger distribute_business_notification after insert on public.notifications
for each row execute function private.distribute_business_notification();

-- Access lifecycle alerts can still reach a former delegate and contain no
-- customer details. Operational alerts require the recipient's current scope.
create or replace function public.can_read_business_notification(p_business_id text, p_type text, p_link text, p_metadata jsonb)
returns boolean language sql stable security definer set search_path = public
as $$
  select p_type in ('BUSINESS_ACCESS', 'NEW_BUSINESS', 'NEW_PROVIDER', 'OFFER')
    or case when private.notification_business_scope(p_type, p_link, p_metadata) is null
      then public.has_business_access(p_business_id, (select auth.uid())::text)
      else public.has_business_scope(p_business_id, (select auth.uid())::text,
                                    private.notification_business_scope(p_type, p_link, p_metadata))
    end;
$$;
revoke all on function public.can_read_business_notification(text, text, text, jsonb) from public, anon;
grant execute on function public.can_read_business_notification(text, text, text, jsonb) to authenticated;

drop policy if exists read_own_notifications on public.notifications;
drop policy if exists read_notif on public.notifications;
create policy read_own_notifications on public.notifications for select to authenticated
using (
  user_id = (select auth.uid())::text and
  (entity_type is distinct from 'BUSINESS' or public.can_read_business_notification(entity_id, type, deep_link, metadata))
);

-- Marking read must not permit the recipient to retag a row.
revoke update on public.notifications from public, anon, authenticated;
grant update (is_read) on public.notifications to authenticated;

-- Some deployed databases used this earlier name for the permissive policy
-- that allowed any terminal on the same account to list the shop session.
drop policy if exists bas_visible_select on public.business_access_sessions;

-- Preserve chat participant authorization and tag the seller recipient only.
create or replace function public.notify_on_chat_message()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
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
  v_recipient := case when v_conversation.participant_a = new.sender_id
    then v_conversation.participant_b else v_conversation.participant_a end;
  v_entity_id := v_recipient;
  v_business_id := coalesce(v_conversation.team_entity_id,
    case when lower(v_conversation.subject_type) = 'business' then v_conversation.subject_id end);
  if v_business_id is not null and (
    exists (select 1 from public.businesses b where b.id = v_business_id and b.owner_user_id = v_recipient)
    or (v_conversation.team_entity_id is not null
      and public.has_business_scope(v_business_id, v_recipient, 'leads'))
  ) then
    v_entity_type := 'BUSINESS';
    v_entity_id := v_business_id;
  elsif lower(v_conversation.subject_type) = 'provider' and exists (
    select 1 from public.providers p where p.id = v_conversation.subject_id and p.user_id = v_recipient
  ) then
    v_entity_type := 'PROVIDER';
    v_entity_id := v_conversation.subject_id;
  end if;

  if v_recipient is null then return NEW; end if;

  if public._user_blocks_exists(NEW.sender_id, v_recipient) then return NEW; end if;

  select coalesce(name, alias, 'Someone'), avatar
    into v_sender_name, v_sender_avatar
    from public.users
   where id = NEW.sender_id;

  begin
    insert into public.notifications (
      user_id,
      type,
      title,
      body,
      deep_link,
      metadata, entity_type, entity_id
    ) values (
      v_recipient,
      'CHAT',
      coalesce(v_sender_name, 'New message'),
      case when NEW.image_url is not null and (NEW.body is null or NEW.body = '') then '📷 Sent a photo' else substring(NEW.body from 1 for 100) end,
      '/chat/' || NEW.conversation_id,
      jsonb_build_object(
        'conversationId', NEW.conversation_id,
        'senderId', NEW.sender_id,
        'senderName', v_sender_name,
        'avatarUrl', v_sender_avatar,
        'statusPill', 'New Message',
        'tone', 'brand',
        'actions', jsonb_build_array('REPLY_CHAT', 'OPEN_CHAT')
      ), v_entity_type, v_entity_id
    );
  exception when others then null; end;

  return NEW;
end;
$function$;

revoke all on function public.notify_on_chat_message() from public, anon, authenticated;

-- Device tokens are account-wide. Seller previews carry no operational details.
CREATE OR REPLACE FUNCTION public.push_on_notification_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_url text;
  v_key text;
  v_seller boolean := new.entity_type in ('BUSINESS', 'PROVIDER');
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'functions_url';
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'service_role_key';

  if v_url is null or v_url = '' or v_key is null or v_key = '' then
    return new;
  end if;

  perform net.http_post(
    url     := v_url || '/send-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', v_key
    ),
    body    := jsonb_build_object(
      'userId', new.user_id,
      'title', case when v_seller then 'STRYT activity' else new.title end,
      'body', case when v_seller then 'Open STRYT to view this update.' else new.body end,
      'deepLink', coalesce(new.deep_link, '/'),
      'type', new.type,
      'notificationId', new.id,
      'entityType', new.entity_type,
      'entityId', new.entity_id,
      'imageUrl', case when not coalesce(v_seller, false) then coalesce(new.metadata->>'imageUrl', new.metadata->>'avatarUrl') end
    )
  );

  return new;
exception
  when others then
    return new;
end
$function$
;

revoke all on function public.push_on_notification_insert() from public, anon, authenticated;
