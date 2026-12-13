-- One claim per account per kind and one per listing. Tier changes never restart it.
begin;
alter table stryt_plans.control add column promotion boolean not null default true,
 add column duration_days integer not null default 365 check(duration_days between 1 and 3650);
alter table stryt_plans.members add column selected text not null default 'free';
create table stryt_plans.claims(
 kind text not null check(kind in ('business','provider')), owner_id text not null, listing text not null,
 started timestamptz not null default now(), ends timestamptz not null check(ends>started),
 primary key(kind,owner_id),unique(kind,listing)
);
alter table stryt_plans.claims enable row level security;
revoke all on stryt_plans.claims from public,anon,authenticated;
create function stryt_plans.trade_for(k text,ref text) returns text
 language sql stable set search_path = public,pg_temp as $$
 with l as (select stryt_plans.listing(k,ref) row_data)
 select case row_data->>'layout'
 when 'shop' then case when row_data->>'category' in ('c-retail','c-retail-kirana') then 'grocery'
   when row_data->>'category' in ('c-retail-cloth','c-retail-foot') then 'fashion'
   when row_data->>'category'='c-retail-mobile' then 'electronics' else 'shop' end
 when 'professional' then case when row_data->>'category'='c-pro-design' then 'pro_services'
   when row_data->>'category' in ('c-pro','c-pro-law','c-pro-ca') then 'pro_consult' else 'professional' end
 else coalesce(row_data->>'layout','generic') end from l
$$;
create or replace function stryt_plans.access_for(k text,ref text) returns jsonb
 language plpgsql stable set search_path = public,pg_temp as $$
declare
 m stryt_plans.members; c stryt_plans.control; claim stryt_plans.claims; who jsonb; t text;
 tier text:='free'; version_id uuid; chosen jsonb; offers jsonb; can_start boolean; active boolean; enrolled boolean;
begin
 who:=stryt_plans.listing(k,ref);
 if who->>'owner' is null then return null; end if;
 select * into c from stryt_plans.control;
 if c.current_id is null then return null; end if;
 select * into m from stryt_plans.members where kind=k and id=ref and owner_id=who->>'owner';
 enrolled:=found;
 select * into claim from stryt_plans.claims where kind=k and owner_id=who->>'owner' and listing=ref;
 active:=coalesce(claim.ends>now(),false);
 can_start:=c.promotion and not exists(select from stryt_plans.claims where kind=k and (owner_id=who->>'owner' or listing=ref));
 t:=stryt_plans.trade_for(k,ref);
 version_id:=c.current_id;
 if active and enrolled and m.selected<>'free' then
   tier:=m.selected; version_id:=m.trial_version;
 end if;
 select value into chosen from stryt_plans.versions v cross join lateral jsonb_array_elements(v.groups->(k||':'||t)) where v.id=version_id and value->>'id'=tier;
 if chosen is null then
   tier:='free';
   select value into strict chosen from stryt_plans.versions v cross join lateral jsonb_array_elements(v.groups->(k||':'||t)) where v.id=c.current_id and value->>'id'='free';
 end if;
 select jsonb_agg(value order by ord) into offers from stryt_plans.versions v
 cross join lateral jsonb_array_elements(v.groups->(k||':'||t)) with ordinality o(value,ord)
 where v.id=c.current_id and value->>'archived'='false';
 return jsonb_build_object('mode',case when c.enforcement and enrolled and not m.paused then 'enforce' else 'preview' end,
  'tier',tier,'trade',t,'current',chosen,'allowed',chosen->'features','offers',offers,
  'expires',claim.ends,'started',claim.started,'eligible',can_start or active,'days',c.duration_days,
  'checkout',false,'version',c.current_id,'enrolled',enrolled,'promotion',c.promotion);
end $$;
create function public.seller_select_plan(p_kind text,p_id text,p_tier text,p_version uuid,p_days integer)
 returns jsonb language plpgsql security definer set search_path = public,pg_temp as $$
declare
 uid text:=auth.uid()::text; info jsonb; ctl stryt_plans.control; current_owner text;
begin
 if uid is null or p_kind is null or p_kind not in ('business','provider')
   or exists(select from public.account_suspensions where user_id=uid) then raise exception 'Owner required'; end if;
 if p_kind='business' then
   select owner_user_id into current_owner from public.businesses where id=p_id and deleted_at is null for update;
 else
   select user_id into current_owner from public.providers where id=p_id and deleted_at is null for update;
 end if;
 if current_owner is distinct from uid then raise exception 'Owner required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_kind||':'||uid,0));
 select * into ctl from stryt_plans.control for share;
 if not ctl.enforcement or ctl.current_id is null then raise exception 'Enrolment unavailable'; end if;
 if ctl.current_id is distinct from p_version or ctl.duration_days is distinct from p_days then raise exception 'Offer changed. Refresh the plans.'; end if;
 info:=stryt_plans.access_for(p_kind,p_id);
 if not exists(select from jsonb_array_elements(info->'offers') o where o->>'id'=p_tier) then raise exception 'Invalid plan'; end if;
 if (info->>'enrolled')::boolean and info->>'tier'=p_tier then return info; end if;
 if p_tier<>'free' then
   if (info->>'eligible')::boolean is not true then raise exception 'No active promotion for this listing'; end if;
   insert into stryt_plans.claims(kind,owner_id,listing,ends) values(p_kind,uid,p_id,now()+make_interval(days=>ctl.duration_days))
    on conflict do nothing;
   if not exists(select from stryt_plans.claims where kind=p_kind and owner_id=uid and listing=p_id and ends>now())
    then raise exception 'Promotion already used'; end if;
 end if;
 insert into stryt_plans.members(kind,id,owner_id,trade,trial_version,selected)
 values(p_kind,p_id,uid,info->>'trade',ctl.current_id,p_tier)
 on conflict(kind,id) do update set trade=excluded.trade,trial_version=excluded.trial_version,selected=excluded.selected,
 owner_id=excluded.owner_id,paused=false;
 insert into stryt_plans.audit(actor,action,detail) values(auth.uid(),'select_plan',
   jsonb_build_object('kind',p_kind,'listing',p_id,'tier',p_tier,'version',p_version,'amount',0));
 return stryt_plans.access_for(p_kind,p_id);
end $$;
revoke all on function public.seller_select_plan(text,text,text,uuid,integer) from public,anon,authenticated;
grant execute on function public.seller_select_plan(text,text,text,uuid,integer) to authenticated;
revoke all on all functions in schema stryt_plans from public,anon,authenticated;
-- System seed. Leave enforcement disabled until all six migrations have passed.
do $seed$
declare book jsonb:=$book$
{
"business:dining":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","queue","delivery","leads","qna","payments","portfolio","posts"],"items":25,"photos":4,"staff":0},{"id":"pro","name":"Pro","price":49900,"archived":false,"features":["catalog","inventory","bookings","queue","delivery","bulk_deals","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":3,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":149900,"archived":false,"features":["catalog","inventory","bookings","queue","delivery","bulk_deals","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":10,"assignments":true,"reminders":false}],
"business:takeaway":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","queue","delivery","leads","qna","payments","portfolio","posts"],"items":25,"photos":4,"staff":0},{"id":"pro","name":"Pro","price":49900,"archived":false,"features":["catalog","inventory","queue","delivery","bulk_deals","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":3,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":149900,"archived":false,"features":["catalog","inventory","queue","delivery","bulk_deals","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":10,"assignments":false,"reminders":false}],
"business:salon":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","queue","leads","qna","payments","portfolio","posts"],"items":25,"photos":4,"staff":0},{"id":"pro","name":"Pro","price":49900,"archived":false,"features":["catalog","bookings","queue","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":3,"assignments":true,"reminders":false},{"id":"premium","name":"Premium","price":149900,"archived":false,"features":["catalog","bookings","queue","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":10,"assignments":true,"reminders":false}],
"business:shop":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","queue","delivery","leads","qna","payments","portfolio","posts"],"items":25,"photos":4,"staff":0},{"id":"pro","name":"Pro","price":49900,"archived":false,"features":["catalog","inventory","bookings","queue","delivery","bulk_deals","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":3,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":149900,"archived":false,"features":["catalog","inventory","bookings","queue","delivery","bulk_deals","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":10,"assignments":true,"reminders":false}],
"business:grocery":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","queue","delivery","leads","qna","payments","portfolio","posts"],"items":25,"photos":4,"staff":0},{"id":"pro","name":"Pro","price":49900,"archived":false,"features":["catalog","inventory","bookings","queue","delivery","bulk_deals","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":3,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":149900,"archived":false,"features":["catalog","inventory","bookings","queue","delivery","bulk_deals","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":10,"assignments":true,"reminders":false}],
"business:fashion":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","queue","delivery","leads","qna","payments","portfolio","posts"],"items":25,"photos":4,"staff":0},{"id":"pro","name":"Pro","price":49900,"archived":false,"features":["catalog","inventory","bookings","queue","delivery","bulk_deals","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":3,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":149900,"archived":false,"features":["catalog","inventory","bookings","queue","delivery","bulk_deals","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":10,"assignments":true,"reminders":false}],
"business:electronics":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","queue","delivery","leads","qna","payments","portfolio","posts"],"items":25,"photos":4,"staff":0},{"id":"pro","name":"Pro","price":49900,"archived":false,"features":["catalog","inventory","bookings","queue","delivery","bulk_deals","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":3,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":149900,"archived":false,"features":["catalog","inventory","bookings","queue","delivery","bulk_deals","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":10,"assignments":true,"reminders":false}],
"business:homeservice":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","leads","qna","payments","portfolio","posts"],"items":25,"photos":4,"staff":0},{"id":"pro","name":"Pro","price":49900,"archived":false,"features":["catalog","bookings","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":3,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":149900,"archived":false,"features":["catalog","bookings","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":10,"assignments":true,"reminders":false}],
"business:learning":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","queue","leads","qna","payments","portfolio","posts"],"items":25,"photos":4,"staff":0},{"id":"pro","name":"Pro","price":49900,"archived":false,"features":["catalog","bookings","queue","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":3,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":149900,"archived":false,"features":["catalog","bookings","queue","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":10,"assignments":true,"reminders":false}],
"business:fitness":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","queue","leads","qna","payments","portfolio","posts"],"items":25,"photos":4,"staff":0},{"id":"pro","name":"Pro","price":49900,"archived":false,"features":["catalog","bookings","queue","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":3,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":149900,"archived":false,"features":["catalog","bookings","queue","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":10,"assignments":true,"reminders":false}],
"business:professional":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","leads","qna","payments","portfolio","posts"],"items":25,"photos":4,"staff":0},{"id":"pro","name":"Pro","price":49900,"archived":false,"features":["catalog","bookings","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":3,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":149900,"archived":false,"features":["catalog","bookings","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":10,"assignments":true,"reminders":false}],
"business:pro_consult":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","leads","qna","payments","portfolio","posts"],"items":25,"photos":4,"staff":0},{"id":"pro","name":"Pro","price":49900,"archived":false,"features":["catalog","bookings","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":3,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":149900,"archived":false,"features":["catalog","bookings","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":10,"assignments":true,"reminders":false}],
"business:pro_services":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","leads","qna","payments","portfolio","posts"],"items":25,"photos":4,"staff":0},{"id":"pro","name":"Pro","price":49900,"archived":false,"features":["catalog","bookings","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":3,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":149900,"archived":false,"features":["catalog","bookings","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":10,"assignments":true,"reminders":false}],
"business:events":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","leads","qna","payments","portfolio","posts"],"items":25,"photos":4,"staff":0},{"id":"pro","name":"Pro","price":49900,"archived":false,"features":["catalog","bookings","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":3,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":149900,"archived":false,"features":["catalog","bookings","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":10,"assignments":true,"reminders":false}],
"business:stay":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","leads","qna","payments","portfolio","posts"],"items":25,"photos":4,"staff":0},{"id":"pro","name":"Pro","price":49900,"archived":false,"features":["catalog","bookings","leads","qna","payments","portfolio","posts","team","residents"],"items":null,"photos":8,"staff":3,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":149900,"archived":false,"features":["catalog","bookings","leads","qna","payments","portfolio","posts","team","residents"],"items":null,"photos":8,"staff":10,"assignments":true,"reminders":false}],
"business:generic":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","leads","qna","payments","portfolio","posts"],"items":25,"photos":4,"staff":0},{"id":"pro","name":"Pro","price":49900,"archived":false,"features":["catalog","bookings","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":3,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":149900,"archived":false,"features":["catalog","bookings","leads","qna","payments","portfolio","posts","team"],"items":null,"photos":8,"staff":10,"assignments":true,"reminders":false}],
"provider:dining":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":25,"photos":null,"staff":0},{"id":"pro","name":"Pro","price":19900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":100,"photos":null,"staff":0,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":49900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":null,"photos":null,"staff":0,"assignments":false,"reminders":true}],
"provider:takeaway":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":25,"photos":null,"staff":0},{"id":"pro","name":"Pro","price":19900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":100,"photos":null,"staff":0,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":49900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":null,"photos":null,"staff":0,"assignments":false,"reminders":true}],
"provider:salon":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":25,"photos":null,"staff":0},{"id":"pro","name":"Pro","price":19900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":100,"photos":null,"staff":0,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":49900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":null,"photos":null,"staff":0,"assignments":false,"reminders":true}],
"provider:shop":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":25,"photos":null,"staff":0},{"id":"pro","name":"Pro","price":19900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":100,"photos":null,"staff":0,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":49900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":null,"photos":null,"staff":0,"assignments":false,"reminders":true}],
"provider:grocery":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":25,"photos":null,"staff":0},{"id":"pro","name":"Pro","price":19900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":100,"photos":null,"staff":0,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":49900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":null,"photos":null,"staff":0,"assignments":false,"reminders":true}],
"provider:fashion":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":25,"photos":null,"staff":0},{"id":"pro","name":"Pro","price":19900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":100,"photos":null,"staff":0,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":49900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":null,"photos":null,"staff":0,"assignments":false,"reminders":true}],
"provider:electronics":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":25,"photos":null,"staff":0},{"id":"pro","name":"Pro","price":19900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":100,"photos":null,"staff":0,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":49900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":null,"photos":null,"staff":0,"assignments":false,"reminders":true}],
"provider:homeservice":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":25,"photos":null,"staff":0},{"id":"pro","name":"Pro","price":19900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":100,"photos":null,"staff":0,"assignments":false,"reminders":true},{"id":"premium","name":"Premium","price":49900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":null,"photos":null,"staff":0,"assignments":false,"reminders":true}],
"provider:learning":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":25,"photos":null,"staff":0},{"id":"pro","name":"Pro","price":19900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":100,"photos":null,"staff":0,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":49900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":null,"photos":null,"staff":0,"assignments":false,"reminders":true}],
"provider:fitness":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":25,"photos":null,"staff":0},{"id":"pro","name":"Pro","price":19900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":100,"photos":null,"staff":0,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":49900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":null,"photos":null,"staff":0,"assignments":false,"reminders":true}],
"provider:professional":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":25,"photos":null,"staff":0},{"id":"pro","name":"Pro","price":19900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":100,"photos":null,"staff":0,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":49900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":null,"photos":null,"staff":0,"assignments":false,"reminders":true}],
"provider:pro_consult":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":25,"photos":null,"staff":0},{"id":"pro","name":"Pro","price":19900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":100,"photos":null,"staff":0,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":49900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":null,"photos":null,"staff":0,"assignments":false,"reminders":true}],
"provider:pro_services":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":25,"photos":null,"staff":0},{"id":"pro","name":"Pro","price":19900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":100,"photos":null,"staff":0,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":49900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":null,"photos":null,"staff":0,"assignments":false,"reminders":true}],
"provider:events":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":25,"photos":null,"staff":0},{"id":"pro","name":"Pro","price":19900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":100,"photos":null,"staff":0,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":49900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":null,"photos":null,"staff":0,"assignments":false,"reminders":true}],
"provider:stay":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":25,"photos":null,"staff":0},{"id":"pro","name":"Pro","price":19900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":100,"photos":null,"staff":0,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":49900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":null,"photos":null,"staff":0,"assignments":false,"reminders":true}],
"provider:generic":[{"id":"free","name":"Free","price":0,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":25,"photos":null,"staff":0},{"id":"pro","name":"Pro","price":19900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":100,"photos":null,"staff":0,"assignments":false,"reminders":false},{"id":"premium","name":"Premium","price":49900,"archived":false,"features":["catalog","bookings","leads","payments","portfolio","posts"],"items":null,"photos":null,"staff":0,"assignments":false,"reminders":true}]
}
$book$::jsonb; v uuid;
begin
 perform stryt_plans.validate_book(book);
 insert into stryt_plans.versions(author,groups,published) values('00000000-0000-0000-0000-000000000000',book,now()) returning id into v;
 update stryt_plans.control set current_id=v;
end $seed$;
notify pgrst, 'reload schema';
commit;
