-- SEC-09: Server-side sender identity stamping and image URL host validation for chat messages.
-- Stops clients from forging entity_name (e.g. "STRYT Support"), entity_id, sender_role, or staff_alias,
-- and restricts message image URLs to STRYT's own Supabase Storage uploads bucket.

create or replace function private.is_trusted_stryt_upload_url(p_url text)
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  select p_url ~ '^https://(gnswxlfmcwyhmzlfipql|laswruzdyqehziyupmdm)\.supabase\.co/storage/v1/object/public/uploads/[A-Za-z0-9_./%-]+$'
     and position('..' in p_url) = 0;
$$;
revoke all on function private.is_trusted_stryt_upload_url(text) from public, anon, authenticated;

create or replace function private.guard_and_stamp_chat_message()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_conv public.conversations%rowtype;
  v_role text;
  v_ename text;
  v_eavatar text;
  v_owner text;
  v_story_img text;
begin
  if (v_uid is not null or coalesce(auth.role(), '') in ('authenticated', 'anon'))
     and coalesce(auth.role(), '') is distinct from 'service_role'
     and not public.is_admin() then
    if v_uid is null or new.sender_id is distinct from v_uid then
      raise exception 'FORBIDDEN_SENDER_IDENTITY' using errcode = '42501';
    end if;

    if new.image_url is not null and not private.is_trusted_stryt_upload_url(new.image_url) then
      raise exception 'INVALID_MESSAGE_IMAGE_URL' using errcode = '42501';
    end if;

    if new.meta is not null and (new.meta ? 'imageUrl') and nullif(trim(coalesce(new.meta->>'imageUrl', '')), '') is not null then
      if not private.is_trusted_stryt_upload_url(new.meta->>'imageUrl') then
        -- Allow exact archived story image only if tied to an existing public story row
        select s.image_url into v_story_img
          from public.stories s
         where s.id = new.meta->>'storyId';
        if v_story_img is null or v_story_img is distinct from (new.meta->>'imageUrl') then
          raise exception 'INVALID_MESSAGE_IMAGE_URL' using errcode = '42501';
        end if;
      end if;
    end if;

    v_role := lower(nullif(trim(coalesce(new.sender_role, '')), ''));
    if v_role is not null and v_role not in ('customer', 'business', 'business_agent', 'provider') then
      raise exception 'FORBIDDEN_SENDER_IDENTITY' using errcode = '42501';
    end if;

    if new.entity_id is not null
       or nullif(trim(coalesce(new.entity_name, '')), '') is not null
       or nullif(trim(coalesce(new.entity_avatar, '')), '') is not null
       or nullif(trim(coalesce(new.staff_alias, '')), '') is not null
       or v_role in ('business', 'business_agent', 'provider') then
      if new.entity_id is null or v_role is null or v_role = 'customer' then
        raise exception 'FORBIDDEN_SENDER_IDENTITY' using errcode = '42501';
      end if;

      select * into v_conv from public.conversations where id = new.conversation_id;
      if not found then
        raise exception 'FORBIDDEN_SENDER_IDENTITY' using errcode = '42501';
      end if;

      if v_role in ('business', 'business_agent') then
        select b.name, b.cover_image, b.owner_user_id
          into v_ename, v_eavatar, v_owner
          from public.businesses b
         where b.id = new.entity_id;
        if v_ename is null
           or (v_owner is distinct from v_uid and not public.has_business_scope(new.entity_id, v_uid, 'leads'))
           or (v_conv.subject_id is not null and (lower(coalesce(v_conv.subject_type, '')) <> 'business' or v_conv.subject_id is distinct from new.entity_id)) then
          raise exception 'FORBIDDEN_SENDER_IDENTITY' using errcode = '42501';
        end if;
        new.sender_role := v_role;
        new.entity_name := v_ename;
        new.entity_avatar := coalesce(v_eavatar, '');
        if new.staff_alias is not null then
          new.staff_alias := private.person_label(v_uid);
        end if;
      elsif v_role = 'provider' then
        select p.display_name, p.avatar
          into v_ename, v_eavatar
          from public.providers p
         where p.id = new.entity_id and p.user_id = v_uid;
        if v_ename is null
           or (v_conv.subject_id is not null and (lower(coalesce(v_conv.subject_type, '')) <> 'provider' or v_conv.subject_id is distinct from new.entity_id)) then
          raise exception 'FORBIDDEN_SENDER_IDENTITY' using errcode = '42501';
        end if;
        new.sender_role := 'provider';
        new.entity_name := v_ename;
        new.entity_avatar := coalesce(v_eavatar, '');
        if new.staff_alias is not null then
          new.staff_alias := private.person_label(v_uid);
        end if;
      end if;
    else
      new.sender_role := coalesce(v_role, 'customer');
      new.entity_id := null;
      new.entity_name := null;
      new.entity_avatar := null;
      new.staff_alias := null;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.guard_and_stamp_chat_message() from public, anon, authenticated;

drop trigger if exists aa_guard_and_stamp_chat_message on public.messages;
create trigger aa_guard_and_stamp_chat_message
  before insert or update on public.messages
  for each row execute function private.guard_and_stamp_chat_message();
