begin;
create table private.ai_usage (
  id uuid primary key default gen_random_uuid(),
  account uuid not null,
  used_at timestamptz not null default now(),
  reserved_paise int not null check (reserved_paise > 0),
  input_tokens int, output_tokens int
);
create index ai_usage_recent on private.ai_usage(used_at,account);
alter table private.ai_usage enable row level security;
revoke all on private.ai_usage from public, anon, authenticated;
create table private.ai_settings (
  singleton boolean primary key default true check(singleton),
  enabled boolean not null default false,
  monthly_paise integer not null default 250000 check(monthly_paise between 0 and 250000),
  daily_requests integer not null default 5 check(daily_requests between 0 and 50)
);
alter table private.ai_settings enable row level security;
revoke all on private.ai_settings from public, anon, authenticated;
insert into private.ai_settings default values;

-- Service only. Serialize reservations across workers before issuing a paid request.
create function public.ai_reserve(p_account uuid) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  cfg private.ai_settings%rowtype;
  today timestamp := date_trunc('day',now() at time zone 'Asia/Kolkata');
  month_start timestamptz := date_trunc('month',today) at time zone 'Asia/Kolkata';
  ticket uuid;
begin
  select * into strict cfg from private.ai_settings for update;
  if not cfg.enabled or p_account is null then return null; end if;
  if (select count(*) from private.ai_usage where account=p_account and used_at >= (today at time zone 'Asia/Kolkata')) >= cfg.daily_requests
    or (select coalesce(sum(reserved_paise),0) from private.ai_usage where used_at >= month_start) + 200 > cfg.monthly_paise
    or exists(select from private.ai_usage where account=p_account and used_at > now()-interval '4 seconds')
  then return null; end if;
  insert into private.ai_usage(account,reserved_paise) values(p_account,200) returning id into ticket;
  return ticket;
end $$;
revoke all on function public.ai_reserve(uuid) from public,anon,authenticated;
grant execute on function public.ai_reserve(uuid) to service_role;

-- INR 100/USD planning rate, 25/150 INR per million tokens. Keep the full
-- reservation on failed calls, missing metering or ambiguous timeouts.
create function public.ai_meter(p_ticket uuid,p_input integer,p_output integer) returns void
language sql security definer set search_path = public, pg_temp as $$
  update private.ai_usage set input_tokens=p_input,output_tokens=p_output,
    reserved_paise=greatest(1,ceil((25.0*p_input+150.0*p_output)/10000)::int)
  where id=p_ticket and input_tokens is null and p_input>0 and p_output>=0;
$$;
revoke all on function public.ai_meter(uuid,integer,integer) from public,anon,authenticated;
grant execute on function public.ai_meter(uuid,integer,integer) to service_role;
notify pgrst,'reload schema';
commit;
