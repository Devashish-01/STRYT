begin;
-- Freeze the approved existing administrator identity. Future moderators do not inherit publishing.
create table stryt_plans.publishers(user_id text primary key);
alter table stryt_plans.publishers enable row level security;
revoke all on stryt_plans.publishers from public,anon,authenticated;
do $$
begin
 if (select count(*) from public.users where 'admin'=any(roles))<>1 then raise exception 'Review publisher identity before continuing'; end if;
 insert into stryt_plans.publishers select id from public.users where 'admin'=any(roles);
end $$;
-- A named publisher can review their own draft. Authentication must still be recent.
alter table stryt_plans.versions drop constraint versions_check;
CREATE OR REPLACE FUNCTION public.seller_plan_admin(p_action text, p_data jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
 actor_id uuid:=auth.uid(); curr uuid; rev uuid; k text:=p_data->>'kind'; ref text:=p_data->>'id';
 detail jsonb; days integer;
begin
 if actor_id is null or not exists(select 1 from public.users where id=actor_id::text and ('admin'=any(roles) or 'super_admin'=any(roles)))
    or exists(select 1 from public.account_suspensions where user_id=actor_id::text) then raise exception 'Administrator required'; end if;
 if not exists(select from stryt_plans.publishers where user_id=actor_id::text) then raise exception 'Plan administrator required'; end if;
 if p_action is distinct from 'read' then
   if not exists(select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr','[]')) a
     where a->>'method' in ('password','totp') and to_timestamp((a->>'timestamp')::double precision) between now()-interval '15 minutes' and now()+interval '30 seconds')
     then raise exception 'Sign in again within 15 minutes of making changes'; end if;
   select current_id into curr from stryt_plans.control for update;
   detail:=jsonb_build_object('kind',k,'listing',ref);
   if p_action='draft' then
    if (p_data->>'base')::uuid is distinct from curr then raise exception 'Refresh before saving'; end if;
    perform stryt_plans.validate_book(p_data->'groups');
    if exists(select 1 from jsonb_each(p_data->'groups') g cross join lateral jsonb_array_elements(g.value) item
      where (item?'assignments' and jsonb_typeof(item->'assignments')<>'boolean')
       or (item?'reminders' and jsonb_typeof(item->'reminders')<>'boolean')
       or (item->>'assignments'='true' and (g.key not like 'business:%' or not (item->'features' ?& array['team','bookings'])))
       or (item->>'reminders'='true' and (g.key not like 'provider:%' or not (item->'features' ? 'leads'))))
    then raise exception 'Invalid workflow permissions'; end if;
    insert into stryt_plans.versions(author,groups,base) values(actor_id,p_data->'groups',curr) returning id into rev;
    detail:=jsonb_build_object('version',rev);
   elsif p_action='publish' then
    rev:=ref::uuid;
    update stryt_plans.versions set published=now(),approved_by=actor_id
     where id=rev and published is null and base is not distinct from curr;
    if not found then raise exception 'Refresh and review a current draft before publishing'; end if;
    update stryt_plans.control set current_id=rev;
    detail:=jsonb_build_object('version',rev,'previous',curr);
   elsif p_action='promotion' and jsonb_typeof(p_data->'enabled')='boolean' then
    days:=(p_data->>'days')::int;
    if days is null or days not between 1 and 3650 then raise exception 'Invalid duration'; end if;
    update stryt_plans.control set promotion=(p_data->>'enabled')::boolean,duration_days=days;
    detail:=jsonb_build_object('enabled',p_data->'enabled','days',days);
   elsif p_action='extend' then
    days:=(p_data->>'days')::int;
    if days is null or days not between 1 and 365 then raise exception 'Extend by 1 to 365 days'; end if;
    update stryt_plans.claims set ends=ends+make_interval(days=>days)
      where kind=k and listing=ref and ends>now() and ends=(p_data->>'previous')::timestamptz;
    if not found then raise exception 'No matching active year. Refresh and check expiry.'; end if;
    detail:=detail||jsonb_build_object('days',days);
   else raise exception 'Invalid operation'; end if;
   insert into stryt_plans.audit(actor,action,detail) values(actor_id,p_action,detail);
 end if;
 return jsonb_build_object(
 'promotion',(select promotion from stryt_plans.control),'days',(select duration_days from stryt_plans.control),
 'current',(select current_id from stryt_plans.control),
 'versions',coalesce((select jsonb_agg(to_jsonb(v) order by created desc) from
 (select * from stryt_plans.versions order by (id=(select current_id from stryt_plans.control)) desc nulls last,created desc limit 20) v),'[]'),
 'members',coalesce((select jsonb_agg(jsonb_build_object(
   'kind',m.kind,'trade',stryt_plans.trade_for(m.kind,m.id),'id',m.id,'start',m.joined,'claimed',a.info->'started','interested',m.interested,
   'mode',coalesce(a.info->>'mode','preview'),'active',case when a.info->>'mode'<>'preview' then a.info->>'tier' end,'expiry',a.info->'expires',
   'completed',stats.jobs,'week3',coalesce(stats.w3,false),'week4',coalesce(stats.w4,false),
   'firstWeek',coalesce(stats.enquiries,false) or exists(select 1 from public.leads l where
     (case when m.kind='business' then l.business_id else l.provider_id end)=m.id and
     l.created_at>=m.joined and l.created_at<m.joined+interval '7 days'
     and not exists(select 1 from public.users u where u.id=l.from_user_id and (u.phone like '%919876543210' or 'admin'=any(u.roles) or 'super_admin'=any(u.roles)))),
   'paid',payments.paid,'revenue',payments.revenue
 )) from stryt_plans.members m
 cross join lateral (select stryt_plans.access_for(m.kind,m.id) info) a
 cross join lateral (
  select count(distinct (props->>'deal_type',props->>'deal_id')) filter(where name='deal_completed' and props->>'deal_id' is not null) jobs,
    bool_or(name='deal_completed' and created_at>=m.joined+interval '14 days' and created_at<m.joined+interval '21 days') w3,
    bool_or(name='deal_completed' and created_at>=m.joined+interval '21 days') w4,
    bool_or(name in ('booking_created','deal_completed') and created_at<m.joined+interval '7 days') enquiries
  from public.events e where lower(e.seller_type)=m.kind and e.seller_id=m.id and e.source='db'
    and e.created_at>=m.joined and e.created_at<m.joined+interval '28 days'
    and not exists(select 1 from public.users u where u.id in (e.user_id::text,e.props->>'customer_id')
     and (u.phone like '%919876543210' or 'admin'=any(u.roles) or 'super_admin'=any(u.roles)))
 ) stats
 cross join lateral (select count(*) filter(where refunded<amount) paid,coalesce(sum(amount-refunded),0) revenue
   from stryt_plans.orders where kind=m.kind and listing=m.id and captured is not null) payments
 where m.owner_id=stryt_plans.listing(m.kind,m.id)->>'owner' and not exists(select from public.users u where u.id=m.owner_id and (u.phone like '%919876543210' or 'admin'=any(u.roles) or 'super_admin'=any(u.roles)))),'[]'));
end $function$
;
revoke all on function public.seller_plan_admin(text,jsonb) from public,anon,authenticated;
grant execute on function public.seller_plan_admin(text,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
