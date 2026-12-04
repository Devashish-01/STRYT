alter table public.conversations
  add column if not exists notification_team_business_id text,
  add column if not exists notification_team_participant_id text;

-- Recover the seller when only one participant is the owner or has a recorded
-- grant. Keep the business binding even when the old participant is ambiguous.
with legacy as (
  select c.id, c.team_entity_id,
    case when history.has_a and not history.has_b then c.participant_a
         when history.has_b and not history.has_a then c.participant_b end as seller_id
  from public.conversations c
  left join public.businesses b on b.id = c.team_entity_id
  cross join lateral (
    select
      (b.owner_user_id is not distinct from c.participant_a or exists (
        select 1 from public.business_access_sessions s
        where s.business_id = c.team_entity_id and s.grantee_user_id = c.participant_a
      )) as has_a,
      (b.owner_user_id is not distinct from c.participant_b or exists (
        select 1 from public.business_access_sessions s
        where s.business_id = c.team_entity_id and s.grantee_user_id = c.participant_b
      )) as has_b
  ) history
  where c.team_entity_id is not null and lower(c.subject_type) is distinct from 'provider'
    and c.notification_team_business_id is null
)
update public.conversations c
set notification_team_business_id = legacy.team_entity_id,
    notification_team_participant_id = legacy.seller_id
from legacy where c.id = legacy.id;

-- A delegated seller starts a conversation as a participant distinct from
-- the listing owner. Record that identity before it can expire or be revoked.
create or replace function private.record_team_chat_participant()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  v_actor text := auth.uid()::text;
begin
  if tg_op = 'UPDATE' then
    new.notification_team_business_id := old.notification_team_business_id;
    new.notification_team_participant_id := old.notification_team_participant_id;
    if old.notification_team_business_id is not null or old.team_entity_id is not null then
      return new;
    end if;
  else
    new.notification_team_business_id := null;
    new.notification_team_participant_id := null;
  end if;

  if new.team_entity_id is not null and lower(new.subject_type) is distinct from 'provider' then
    new.notification_team_business_id := new.team_entity_id;
    if lower(new.subject_type) = 'business' and new.subject_id = new.team_entity_id
      and v_actor in (new.participant_a, new.participant_b)
      and public.has_business_scope(new.team_entity_id, v_actor, 'leads')
    then
      new.notification_team_participant_id := v_actor;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.record_team_chat_participant() from public, anon, authenticated;

drop trigger if exists record_team_chat_participant on public.conversations;
create trigger record_team_chat_participant before insert or update on public.conversations
for each row execute function private.record_team_chat_participant();

create or replace function private.chat_recipient_business(p_conversation public.conversations, p_recipient text)
returns text language plpgsql stable set search_path = public
as $$
begin
  if p_conversation.notification_team_business_id is not null then
    -- Ambiguous legacy team participants must never fall through to personal.
    return case when p_conversation.notification_team_participant_id is null
        or p_recipient = p_conversation.notification_team_participant_id
      then p_conversation.notification_team_business_id
    end;
  end if;

  if p_conversation.team_entity_id is not null and lower(p_conversation.subject_type) is distinct from 'provider' then
    return p_conversation.team_entity_id;
  end if;

  if lower(p_conversation.subject_type) = 'business' and exists (
    select 1 from public.businesses b
    where b.id = p_conversation.subject_id and b.owner_user_id = p_recipient
  ) then
    return p_conversation.subject_id;
  end if;
  return null;
end;
$$;
revoke all on function private.chat_recipient_business(public.conversations, text) from public, anon, authenticated;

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
      case when new.image_url is not null and (new.body is null or new.body = '')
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

-- Existing misclassified rows should use the same business access policy.
with classified as (
  select n.id, private.chat_recipient_business(c, n.user_id) as business_id
  from public.notifications n
  join public.conversations c on c.id = coalesce(n.metadata->>'conversationId', split_part(n.deep_link, '/', 3))
  where n.type = 'CHAT' and (n.entity_type is null or n.entity_type = 'CUSTOMER')
    and n.deep_link = '/chat/' || c.id
)
update public.notifications n
set entity_type = 'BUSINESS', entity_id = classified.business_id
from classified
where n.id = classified.id and classified.business_id is not null;
