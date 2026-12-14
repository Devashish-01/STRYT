-- Adding staff (business access) or an emergency contact by phone or email matched the profile's phone and email,
-- which anyone can type. A stranger who typed someone else's number could be added instead: to manage a shop, or to
-- receive the live location in an emergency. Lookups now use only verified identifiers (auth.users) and the unique
-- username, and never a blocked person.

create or replace function private.user_id_by_identifier(p_identifier text)
returns text language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_ident  text := btrim(coalesce(p_identifier, ''));
  v_digits text := regexp_replace(v_ident, '\D', '', 'g');
  v_id     text;
begin
  -- A number or email counts only once the account has proved it holds it (auth.users): the profile's phone and
  -- email are typed by the user and never checked.
  if v_ident ~ '@.*\.' then
    select u.id into v_id from auth.users a join public.users u on u.id = a.id::text
     where lower(a.email) = lower(v_ident) and a.email_confirmed_at is not null and u.customer_deleted_at is null
     limit 1;
  elsif regexp_replace(v_ident, '[\s\-+]', '', 'g') ~ '^\d{6,}$' then
    if length(v_digits) >= 10 then
      select u.id into v_id from auth.users a join public.users u on u.id = a.id::text
       where a.phone_confirmed_at is not null and right(regexp_replace(coalesce(a.phone, ''), '\D', '', 'g'), 10) = right(v_digits, 10)
         and u.customer_deleted_at is null
       limit 1;
    end if;
  else
    select u.id into v_id from public.users u
     where lower(u.alias) = lower(ltrim(v_ident, '@')) and u.customer_deleted_at is null
     limit 1;
  end if;
  return v_id;
end $$;
revoke all on function private.user_id_by_identifier(text) from public, anon, authenticated;

create or replace function public.emergency_contact_add_by_identifier(p_identifier text)
returns table(contact_user_id text, contact_name text, contact_avatar text)
language plpgsql security definer set search_path = public as $$
declare
  v_uid text := auth.uid()::text;
  v_identifier text := trim(coalesce(p_identifier, ''));
  v_target text;
  v_name text;
  v_avatar text;
  v_count integer;
  v_max constant integer := 10;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if v_identifier = '' then raise exception 'IDENTIFIER_REQUIRED'; end if;

  v_target := private.user_id_by_identifier(v_identifier);
  if v_target is null or (v_target <> v_uid and public._user_blocks_exists(v_uid, v_target)) then
    raise exception 'USER_NOT_FOUND';
  end if;
  if v_target = v_uid then raise exception 'CANNOT_ADD_YOURSELF'; end if;

  select coalesce(nullif(trim(u.alias), ''), u.name, 'User'), coalesce(u.avatar, '')
    into v_name, v_avatar
    from public.users u where u.id = v_target;

  select count(*) into v_count from public.emergency_contacts where owner_user_id = v_uid;
  if v_count >= v_max then raise exception 'TOO_MANY_CONTACTS'; end if;

  insert into public.emergency_contacts (owner_user_id, contact_user_id)
  values (v_uid, v_target)
  on conflict do nothing;

  return query select v_target, v_name, v_avatar;
end $$;
revoke all on function public.emergency_contact_add_by_identifier(text) from public, anon;
grant execute on function public.emergency_contact_add_by_identifier(text) to authenticated;

create or replace function public.grant_business_access(p_business_id text, p_identifier text)
returns table(session_id uuid, grantee_name text)
language plpgsql security definer set search_path = public as $$
declare
  v_uid      text := auth.uid()::text;
  v_target   text;
  v_name     text;
  v_biz_name text;
  v_session_id uuid;
begin
  if v_uid is null then raise exception 'Sign in to your STRYT account first.'; end if;

  select b.name into v_biz_name from public.businesses b
   where b.id = p_business_id and b.owner_user_id = v_uid;
  if v_biz_name is null then raise exception 'Only the business owner can grant access.'; end if;

  v_target := private.user_id_by_identifier(p_identifier);
  if v_target is null or (v_target <> v_uid and public._user_blocks_exists(v_uid, v_target)) then
    raise exception 'No STRYT account has that verified mobile number, email or username.';
  end if;
  if v_target = v_uid then
    raise exception 'You already own this business.';
  end if;
  select name into v_name from public.users where id = v_target;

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
end $$;
revoke all on function public.grant_business_access(text, text) from public, anon;
grant execute on function public.grant_business_access(text, text) to authenticated;

create or replace function public.grant_team_member_access(p_business_id text, p_identifier text, p_scopes text[])
returns table(session_id uuid, grantee_name text)
language plpgsql security definer set search_path = public as $$
declare
  v_uid      text := auth.uid()::text;
  v_target   text;
  v_name     text;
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

  v_target := private.user_id_by_identifier(p_identifier);
  if v_target is null or (v_target <> v_uid and public._user_blocks_exists(v_uid, v_target)) then
    raise exception 'No STRYT account has that verified mobile number, email or username.';
  end if;
  if v_target = v_uid then
    raise exception 'You already own this business.';
  end if;
  select name into v_name from public.users where id = v_target;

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
end $$;
revoke all on function public.grant_team_member_access(text, text, text[]) from public, anon;
grant execute on function public.grant_team_member_access(text, text, text[]) to authenticated;

-- Older variant no app calls; same owner check, but it matched profile phone numbers.
revoke all on function public.grant_team_access(text, text, text[]) from public, anon, authenticated;
