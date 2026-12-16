-- SEC-16: Require business authorization or a single-use short-lived shop stamp code
-- for increment_stamp(), and enforce a once-per-day per-card cap per customer.

create table if not exists private.loyalty_stamp_tokens (
  code text primary key,
  card_id text not null references public.loyalty_cards(id) on delete cascade,
  issued_by text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  redeemed_by text,
  redeemed_at timestamptz
);
create index if not exists loyalty_stamp_tokens_card_idx on private.loyalty_stamp_tokens (card_id, expires_at);
revoke all on table private.loyalty_stamp_tokens from public, anon, authenticated;

create table if not exists private.loyalty_stamp_log (
  user_id text not null references public.users(id) on delete cascade,
  card_id text not null references public.loyalty_cards(id) on delete cascade,
  stamp_date date not null default ((now() at time zone 'Asia/Kolkata')::date),
  created_at timestamptz not null default now(),
  primary key (user_id, card_id, stamp_date)
);
revoke all on table private.loyalty_stamp_log from public, anon, authenticated;

create or replace function public.issue_loyalty_stamp_code(p_card_id text)
returns text
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_biz text;
  v_code text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select c.business_id into v_biz
    from public.loyalty_cards c
   where c.id = p_card_id and c.is_active = true;
  if v_biz is null then raise exception 'CARD_NOT_FOUND'; end if;

  if not (
    public.has_business_scope(v_biz, v_uid, 'appointments')
    or public.has_business_scope(v_biz, v_uid, 'catalog')
    or public.is_admin()
  ) then
    raise exception 'NOT_AUTHORIZED';
  end if;

  v_code := encode(gen_random_bytes(16), 'hex');
  insert into private.loyalty_stamp_tokens (code, card_id, issued_by, expires_at)
  values (v_code, p_card_id, v_uid, now() + interval '5 minutes');

  delete from private.loyalty_stamp_tokens
   where card_id = p_card_id and expires_at < now() - interval '1 hour';

  return v_code;
end;
$$;
revoke all on function public.issue_loyalty_stamp_code(text) from public, anon;
grant execute on function public.issue_loyalty_stamp_code(text) to authenticated, service_role;

drop function if exists public.increment_stamp(text, text);

create or replace function public.increment_stamp(p_card_id text, p_user_id text, p_code text default null::text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_biz text;
  v_target int := 10;
  v_reward text := '';
  v_stamps int := 0;
  v_earned bool := false;
  v_is_staff boolean := false;
  v_redeemed_code text;
  v_logged_date date;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select c.business_id, c.target, coalesce(c.reward, '')
    into v_biz, v_target, v_reward
    from public.loyalty_cards c
   where c.id = p_card_id and c.is_active = true
   limit 1;

  if not found then
    raise exception 'CARD_NOT_FOUND';
  end if;

  v_is_staff := public.has_business_scope(v_biz, v_uid, 'appointments')
             or public.has_business_scope(v_biz, v_uid, 'catalog')
             or public.is_admin();

  if not v_is_staff then
    if v_uid is distinct from p_user_id then
      raise exception 'NOT_ALLOWED';
    end if;
    if nullif(trim(coalesce(p_code, '')), '') is null then
      raise exception 'STAMP_CODE_REQUIRED';
    end if;

    update private.loyalty_stamp_tokens
       set redeemed_by = v_uid,
           redeemed_at = now()
     where code = trim(p_code)
       and card_id = p_card_id
       and redeemed_at is null
       and expires_at > now()
    returning code into v_redeemed_code;

    if v_redeemed_code is null then
      raise exception 'INVALID_OR_EXPIRED_STAMP_CODE';
    end if;
  end if;

  insert into private.loyalty_stamp_log (user_id, card_id, stamp_date)
  values (p_user_id, p_card_id, (now() at time zone 'Asia/Kolkata')::date)
  on conflict (user_id, card_id, stamp_date) do nothing
  returning stamp_date into v_logged_date;

  if v_logged_date is null then
    raise exception 'STAMP_DAILY_LIMIT';
  end if;

  insert into public.user_stamps (user_id, card_id, stamps, updated_at)
  values (p_user_id, p_card_id, 1, now())
  on conflict (user_id, card_id)
  do update set stamps = user_stamps.stamps + 1, updated_at = now()
  returning stamps into v_stamps;

  if v_stamps >= v_target then
    v_earned := true;
    update public.user_stamps
       set stamps = v_stamps % v_target, updated_at = now()
     where user_id = p_user_id and card_id = p_card_id;
    v_stamps := v_stamps % v_target;
  end if;

  return jsonb_build_object(
    'stamps',      v_stamps,
    'needed',      v_target,
    'rewardEarned', v_earned,
    'reward',      v_reward
  );
end;
$$;
revoke all on function public.increment_stamp(text, text, text) from public, anon;
grant execute on function public.increment_stamp(text, text, text) to authenticated, service_role;
