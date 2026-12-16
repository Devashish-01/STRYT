-- SEC-34: Deduplicate business/provider metric increments (view, call, directions)
-- per signed-in user per IST day so view_count and log tables cannot be inflated unboundedly.

create table if not exists private.listing_metric_daily_log (
  user_id text not null references public.users(id) on delete cascade,
  target_key text not null,
  metric text not null,
  metric_date date not null,
  primary key (user_id, target_key, metric, metric_date)
);
revoke all on table private.listing_metric_daily_log from public, anon, authenticated;

create or replace function public.bump_business_metric(p_business_id text, p_metric text)
returns void
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_recorded date;
begin
  if v_uid is null or p_metric not in ('view', 'call', 'directions') then
    return;
  end if;

  insert into private.listing_metric_daily_log (user_id, target_key, metric, metric_date)
  values (v_uid, 'B:' || p_business_id, p_metric, v_today)
  on conflict (user_id, target_key, metric, metric_date) do nothing
  returning metric_date into v_recorded;

  if v_recorded is null then
    return;
  end if;

  if p_metric = 'view' then
    update public.businesses
       set view_count = coalesce(view_count, 0) + 1
     where id = p_business_id;
    insert into public.business_view_logs(business_id)
    values (p_business_id);
  elsif p_metric = 'call' then
    update public.businesses
       set call_count = coalesce(call_count, 0) + 1
     where id = p_business_id;
  elsif p_metric = 'directions' then
    update public.businesses
       set directions_count = coalesce(directions_count, 0) + 1
     where id = p_business_id;
  end if;

  delete from private.listing_metric_daily_log where metric_date < v_today - 7;
end;
$$;
revoke all on function public.bump_business_metric(text, text) from public, anon;
grant execute on function public.bump_business_metric(text, text) to authenticated, service_role;

create or replace function public.bump_provider_views(p_provider_id text)
returns void
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_recorded date;
begin
  if v_uid is null then
    return;
  end if;

  insert into private.listing_metric_daily_log (user_id, target_key, metric, metric_date)
  values (v_uid, 'P:' || p_provider_id, 'view', v_today)
  on conflict (user_id, target_key, metric, metric_date) do nothing
  returning metric_date into v_recorded;

  if v_recorded is null then
    return;
  end if;

  update public.providers
     set view_count = coalesce(view_count, 0) + 1
   where id = p_provider_id;

  insert into public.provider_view_logs (provider_id, viewed_at)
  values (p_provider_id, now());

  delete from private.listing_metric_daily_log where metric_date < v_today - 7;
end;
$$;
revoke all on function public.bump_provider_views(text) from public, anon;
grant execute on function public.bump_provider_views(text) to authenticated, service_role;
