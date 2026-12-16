-- Rollback SEC-34
drop table if exists private.listing_metric_daily_log;

create or replace function public.bump_business_metric(p_business_id text, p_metric text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if p_metric = 'view' then
    update public.businesses
      set view_count = coalesce(view_count, 0) + 1
      where id = p_business_id;
    insert into public.business_view_logs(business_id) values (p_business_id);
  elsif p_metric = 'call' then
    update public.businesses
      set call_count = coalesce(call_count, 0) + 1
      where id = p_business_id;
  elsif p_metric = 'directions' then
    update public.businesses
      set directions_count = coalesce(directions_count, 0) + 1
      where id = p_business_id;
  end if;
end;
$function$;
revoke all on function public.bump_business_metric(text, text) from public, anon;
grant execute on function public.bump_business_metric(text, text) to authenticated, service_role;

create or replace function public.bump_provider_views(p_provider_id text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  update public.providers
     set view_count = coalesce(view_count, 0) + 1
   where id = p_provider_id;
  insert into public.provider_view_logs (provider_id, viewed_at)
  values (p_provider_id, now());
end;
$function$;
revoke all on function public.bump_provider_views(text) from public, anon;
grant execute on function public.bump_provider_views(text) to authenticated, service_role;
