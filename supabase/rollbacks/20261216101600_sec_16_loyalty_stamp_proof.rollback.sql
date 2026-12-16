-- Rollback for 20261216101600_sec_16_loyalty_stamp_proof.sql

drop function if exists public.issue_loyalty_stamp_code(text);
drop function if exists public.increment_stamp(text, text, text);

create or replace function public.increment_stamp(p_card_id text, p_user_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_target int := 10;
  v_reward text := '';
  v_stamps int := 0;
  v_earned bool := false;
begin
  if auth.uid() is null then raise exception 'UNAUTHENTICATED'; end if;
  if auth.uid()::text <> p_user_id then raise exception 'NOT_ALLOWED'; end if;
  select target, coalesce(reward, '') into v_target, v_reward from public.loyalty_cards where id = p_card_id and is_active = true limit 1;
  if not found then return jsonb_build_object('stamps', 0, 'needed', 10, 'rewardEarned', false, 'reward', ''); end if;
  insert into public.user_stamps (user_id, card_id, stamps, updated_at)
  values (p_user_id, p_card_id, 1, now())
  on conflict (user_id, card_id)
  do update set stamps = user_stamps.stamps + 1, updated_at = now()
  returning stamps into v_stamps;
  if v_stamps >= v_target then
    v_earned := true;
    update public.user_stamps set stamps = v_stamps % v_target, updated_at = now() where user_id = p_user_id and card_id = p_card_id;
    v_stamps := v_stamps % v_target;
  end if;
  return jsonb_build_object('stamps', v_stamps, 'needed', v_target, 'rewardEarned', v_earned, 'reward', v_reward);
end;
$function$;
revoke all on function public.increment_stamp(text, text) from public, anon;
grant execute on function public.increment_stamp(text, text) to authenticated, service_role;

drop table if exists private.loyalty_stamp_log;
drop table if exists private.loyalty_stamp_tokens;
