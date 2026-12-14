-- Restores the functions replaced by 20261214180000 (the definitions live on 2026-12-14).

create or replace function public.emergency_contact_add_by_identifier(p_identifier text)
 returns table (contact_user_id text, contact_name text, contact_avatar text)
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid text := auth.uid()::text;
  v_identifier text := trim(coalesce(p_identifier, ''));
  v_digits text := regexp_replace(v_identifier, '\D', '', 'g');
  v_target text;
  v_name text;
  v_avatar text;
  v_count integer;
  v_max constant integer := 10;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if v_identifier = '' then raise exception 'IDENTIFIER_REQUIRED'; end if;

  -- Same three shapes grant_business_access accepts: an email, a phone number, or a username.
  if v_identifier ~ '@.*\.' then
    select u.id, coalesce(nullif(trim(u.alias), ''), u.name, 'User'), coalesce(u.avatar, '')
      into v_target, v_name, v_avatar
      from public.users u
     where lower(u.email) = lower(v_identifier)
     order by u.id limit 1;
  elsif regexp_replace(v_identifier, '[\s\-+]', '', 'g') ~ '^\d{6,}$' then
    select u.id, coalesce(nullif(trim(u.alias), ''), u.name, 'User'), coalesce(u.avatar, '')
      into v_target, v_name, v_avatar
      from public.users u
     where right(regexp_replace(coalesce(u.phone, ''), '\D', '', 'g'), 10) = right(v_digits, 10)
     order by u.id limit 1;
  else
    select u.id, coalesce(nullif(trim(u.alias), ''), u.name, 'User'), coalesce(u.avatar, '')
      into v_target, v_name, v_avatar
      from public.users u
     where lower(u.alias) = lower(ltrim(v_identifier, '@'))
     order by u.id limit 1;
  end if;

  if v_target is null then raise exception 'USER_NOT_FOUND'; end if;
  if v_target = v_uid then raise exception 'CANNOT_ADD_YOURSELF'; end if;

  select count(*) into v_count from public.emergency_contacts where owner_user_id = v_uid;
  if v_count >= v_max then raise exception 'TOO_MANY_CONTACTS'; end if;

  insert into public.emergency_contacts (owner_user_id, contact_user_id)
  values (v_uid, v_target)
  on conflict do nothing;

  return query select v_target, v_name, v_avatar;
end $function$;

revoke all on function public.emergency_contact_add_by_identifier(text) from public, anon;
grant execute on function public.emergency_contact_add_by_identifier(text) to authenticated;

create or replace function public.grant_business_access(p_business_id text, p_identifier text)
 returns table(session_id uuid, grantee_name text)
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid      text := auth.uid()::text;
  v_target   text;
  v_name     text;
  v_ident    text := trim(p_identifier);
  v_digits   text := regexp_replace(v_ident, '\D', '', 'g');
  v_biz_name text;
  v_session_id uuid;
begin
  if v_uid is null then raise exception 'Sign in to your STRYT account first.'; end if;

  select b.name into v_biz_name from public.businesses b
   where b.id = p_business_id and b.owner_user_id = v_uid;
  if v_biz_name is null then raise exception 'Only the business owner can grant access.'; end if;

  if v_ident ~ '@.*\.' then
    select id, name into v_target, v_name from public.users where lower(email) = lower(v_ident) limit 1;
  elsif regexp_replace(v_ident, '[\s\-+]', '', 'g') ~ '^\d{6,}$' then
    select id, name into v_target, v_name from public.users
     where regexp_replace(coalesce(phone, ''), '\D', '', 'g') like '%' || right(v_digits, 10)
     limit 1;
  else
    select id, name into v_target, v_name from public.users
     where lower(alias) = lower(ltrim(v_ident, '@'))
     limit 1;
  end if;

  if v_target is null then
    raise exception 'No STRYT account found for that mobile number, email, or username.';
  end if;
  if v_target = v_uid then
    raise exception 'You already own this business.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_business_id || ':' || v_target, 0));

  insert into public.business_access_sessions
    (business_id, grantee_user_id, status, decided_at, expires_at, access_level, scopes, source)
  values (p_business_id, v_target, 'ACTIVE', now(), null, 'FULL', '{}', 'GRANT')
  on conflict (business_id, grantee_user_id) where source = 'GRANT' and status in ('PENDING', 'ACTIVE')
  do update set status = 'ACTIVE', decided_at = now(), expires_at = null,
    access_level = excluded.access_level, scopes = excluded.scopes
  returning id into v_session_id;

  begin
    insert into public.notifications (user_id, type, title, body, deep_link, entity_type, entity_id)
    values (v_target, 'BUSINESS_ACCESS', 'Business access granted',
            'You can now manage ' || coalesce(v_biz_name, 'a business') || ' from Switch account.',
            '/account/business-access', 'BUSINESS', p_business_id);
  exception when others then null; end;

  session_id := v_session_id;
  grantee_name := coalesce(v_name, 'User');
  return next;
end $function$;

revoke all on function public.grant_business_access(text, text) from public, anon;
grant execute on function public.grant_business_access(text, text) to authenticated;

create or replace function public.grant_team_member_access(p_business_id text, p_identifier text, p_scopes text[])
 returns table(session_id uuid, grantee_name text)
 language plpgsql
 security definer
 set search_path = public
as $function$
declare
  v_uid      text := auth.uid()::text;
  v_target   text;
  v_name     text;
  v_ident    text := trim(p_identifier);
  v_digits   text := regexp_replace(v_ident, '\D', '', 'g');
  v_biz_name text;
  v_session_id uuid;
  v_scopes   text[] := coalesce((select array_agg(distinct s) from unnest(p_scopes) as s
                                   where s in ('appointments','queue','catalog','leads','delivery','money','residents')), '{}');
begin
  if v_uid is null then raise exception 'Sign in to your STRYT account first.'; end if;
  if array_length(v_scopes, 1) is null then raise exception 'Pick at least one section to grant access to.'; end if;

  select b.name into v_biz_name from public.businesses b
   where b.id = p_business_id and b.owner_user_id = v_uid;
  if v_biz_name is null then raise exception 'Only the business owner can add team members.'; end if;

  if v_ident ~ '@.*\.' then
    select id, name into v_target, v_name from public.users where lower(email) = lower(v_ident) limit 1;
  elsif regexp_replace(v_ident, '[\s\-+]', '', 'g') ~ '^\d{6,}$' then
    select id, name into v_target, v_name from public.users
     where regexp_replace(coalesce(phone, ''), '\D', '', 'g') like '%' || right(v_digits, 10)
     limit 1;
  else
    select id, name into v_target, v_name from public.users
     where lower(alias) = lower(ltrim(v_ident, '@'))
     limit 1;
  end if;

  if v_target is null then
    raise exception 'No STRYT account found for that mobile number, email, or username.';
  end if;
  if v_target = v_uid then
    raise exception 'You already own this business.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_business_id || ':' || v_target, 0));

  insert into public.business_access_sessions
    (business_id, grantee_user_id, status, decided_at, expires_at, access_level, scopes, source)
  values (p_business_id, v_target, 'ACTIVE', now(), null, 'SCOPED', v_scopes, 'GRANT')
  on conflict (business_id, grantee_user_id) where source = 'GRANT' and status in ('PENDING', 'ACTIVE')
  do update set status = 'ACTIVE', decided_at = now(), expires_at = null,
    access_level = excluded.access_level, scopes = excluded.scopes
  returning id into v_session_id;

  begin
    insert into public.notifications (user_id, type, title, body, deep_link, entity_type, entity_id)
    values (v_target, 'BUSINESS_ACCESS', 'Team access granted',
            'You can now help manage ' || coalesce(v_biz_name, 'a business') || ' from Switch account.',
            '/account/business-access', 'BUSINESS', p_business_id);
  exception when others then null; end;

  session_id := v_session_id;
  grantee_name := coalesce(v_name, 'User');
  return next;
end $function$;

revoke all on function public.grant_team_member_access(text, text, text[]) from public, anon;
grant execute on function public.grant_team_member_access(text, text, text[]) to authenticated;

grant execute on function public.grant_team_access(text, text, text[]) to authenticated;

drop function if exists private.user_id_by_identifier(text);
