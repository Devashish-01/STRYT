-- Function snapshot from staging after the base migration. Disable enrolment before restoring.
begin;
update stryt_plans.control set enforcement=false,checkout=false;
CREATE OR REPLACE FUNCTION public.seller_plan_admin(p_action text, p_data jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
 actor_id uuid:=auth.uid(); curr uuid; rev uuid; k text:=p_data->>'kind'; ref text:=p_data->>'id';
 t text:=p_data->>'trade'; who jsonb; detail jsonb; layout text;
begin
 if actor_id is null or not exists(select 1 from public.users where id=actor_id::text and ('admin'=any(roles) or 'super_admin'=any(roles)))
    or exists(select 1 from public.account_suspensions where user_id=actor_id::text) then raise exception 'Administrator required'; end if;
 if p_action is distinct from 'read' then
   if not exists(select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr','[]')) a
     where a->>'method' in ('password','totp') and to_timestamp((a->>'timestamp')::double precision) between now()-interval '15 minutes' and now()+interval '30 seconds')
     then raise exception 'Sign in again within 15 minutes of making changes'; end if;
   select current_id into curr from stryt_plans.control for update;
   if p_action in ('publish','enrol','pause') and not exists(select 1 from public.users where id=actor_id::text and 'super_admin'=any(roles))
   then raise exception 'Founder approval required'; end if;
   detail:=jsonb_build_object('kind',k,'listing',ref,'trade',t);
   if p_action='draft' then
    if (p_data->>'base')::uuid is distinct from curr then raise exception 'Refresh before saving'; end if;
    perform stryt_plans.validate_book(p_data->'groups');
    insert into stryt_plans.versions(author,groups,base) values(actor_id,p_data->'groups',curr) returning id into rev;
    detail:=jsonb_build_object('version',rev);
   elsif p_action='publish' then
    rev:=ref::uuid;
    update stryt_plans.versions set published=now(),approved_by=actor_id
     where id=rev and author<>actor_id and published is null and base is not distinct from curr;
    if not found then raise exception 'Requires a current draft from another administrator'; end if;
    update stryt_plans.control set current_id=rev;
    detail:=jsonb_build_object('version',rev,'previous',curr);
   elsif p_action='enrol' then
    who:=stryt_plans.listing(k,ref);
    layout:=case when t in ('grocery','fashion','electronics') then 'shop' when t in ('pro_consult','pro_services') then 'professional' else t end;
    if who->>'owner' is null or who->>'layout' is distinct from layout or
      not exists(select 1 from stryt_plans.versions v cross join lateral jsonb_array_elements(v.groups->(k||':'||t)) o
        where v.id=curr and o->>'id'='pro' and o->>'archived'='false')
    then raise exception 'Listing, trade or active Pro offer unavailable'; end if;
    insert into stryt_plans.members(kind,id,trade,owner_id,trial_version) values(k,ref,t,who->>'owner',curr);
   elsif p_action='interest' and jsonb_typeof(p_data->'value')='boolean' then
    update stryt_plans.members set interested=(p_data->>'value')::boolean where kind=k and id=ref;
    if not found then raise exception 'Unknown listing'; end if;
    detail:=detail||jsonb_build_object('interested',p_data->'value');
   elsif p_action='pause' then
    update stryt_plans.members set paused=true where kind=k and id=ref;
    if not found then raise exception 'Unknown listing'; end if;
   else raise exception 'Invalid operation'; end if;
   insert into stryt_plans.audit(actor,action,detail) values(actor_id,p_action,detail);
 end if;
 return jsonb_build_object(
 'current',(select current_id from stryt_plans.control),
 'versions',coalesce((select jsonb_agg(to_jsonb(v) order by created desc) from
 (select * from stryt_plans.versions order by (id=(select current_id from stryt_plans.control)) desc nulls last,created desc limit 20) v),'[]'),
 'members',coalesce((select jsonb_agg(jsonb_build_object(
   'kind',m.kind,'trade',m.trade,'id',m.id,'start',m.joined,'interested',m.interested,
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
   from stryt_plans.orders where kind=m.kind and listing=m.id and captured is not null) payments),'[]'));
end $function$;
notify pgrst, 'reload schema';
commit;
