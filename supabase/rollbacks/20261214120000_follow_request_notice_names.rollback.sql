-- Rollback for 20261214120000_follow_request_notice_names.sql: restore the notification text of 20261204032200.
-- Notifications already written keep their name.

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
    values (p_target_user_id, 'SYSTEM', 'New follow request', 'Review this request in Followers.',
      '/followers', 'CUSTOMER', p_target_user_id, jsonb_build_object('followRequesterId', v_uid));
  end if;
  return 'REQUESTED';
end;
$$;
revoke all on function public.set_personal_follow(text, boolean) from public, anon;
grant execute on function public.set_personal_follow(text, boolean) to authenticated;

drop function if exists private.person_label(text);
