-- ISSUE-005: a follow request notification never said who asked, and two different requests read exactly the same, so
-- the second live banner was dropped as a duplicate of the first.
-- set_personal_follow is otherwise unchanged from 20261204032200.

-- The same rule as aliasName() in the app: the real name only with the owner's opt-in, else the alias, else the first
-- name. A phone number, an email address or the sign-up placeholder is never shown as a name.
create or replace function private.person_label(p_user_id text)
returns text language sql stable set search_path = public, pg_temp as $$
  select coalesce((
    select case when coalesce(u.show_name_publicly, false) then n.usable
                else coalesce(nullif(btrim(u.alias), ''), (regexp_split_to_array(n.usable, '\s+'))[1])
           end
      from public.users u
      cross join lateral (
        select case when btrim(coalesce(u.name, '')) in ('', 'New user')
                      or btrim(u.name) ~ '^[+]?[0-9[:space:]-]{7,}$'
                      or btrim(u.name) ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
                    then null else btrim(u.name) end as usable
      ) n
     where u.id = p_user_id
  ), 'STRYT Neighbor');
$$;
revoke all on function private.person_label(text) from public, anon, authenticated;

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
    values (p_target_user_id, 'SYSTEM', 'New follow request',
      private.person_label(v_uid) || ' wants to follow you.',
      '/followers', 'CUSTOMER', p_target_user_id, jsonb_build_object('followRequesterId', v_uid));
  end if;
  return 'REQUESTED';
end;
$$;
revoke all on function public.set_personal_follow(text, boolean) from public, anon;
grant execute on function public.set_personal_follow(text, boolean) to authenticated;
