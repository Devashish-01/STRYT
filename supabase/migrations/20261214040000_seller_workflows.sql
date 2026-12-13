begin;
-- Owner-managed shifts in local India time. A missing shift uses 09:00 to 18:00.
create table stryt_plans.shifts(
 business text not null, staff text not null, work_day date not null,
 starts time not null, finishes time not null, on_leave boolean not null default false,
 primary key(business,staff,work_day), check(starts<finishes)
);
create table stryt_plans.assignments(
 appointment text primary key references public.appointments(id) on delete cascade,
 business text not null, staff text not null, starts timestamptz not null,
 minutes int not null check(minutes between 5 and 480)
);
create index seller_staff_appointments on stryt_plans.assignments(business,staff,starts);
create table stryt_plans.followups(
 provider text not null, owner_id text not null, proposal text not null references public.proposals(id) on delete cascade,
 due timestamptz not null, done boolean not null default false, notified timestamptz,
 primary key(provider,owner_id,proposal)
);
alter table stryt_plans.shifts enable row level security;
alter table stryt_plans.assignments enable row level security;
alter table stryt_plans.followups enable row level security;
revoke all on all tables in schema stryt_plans from public,anon,authenticated;

-- A reschedule clears the assignment. Managers must explicitly select an available employee again.
create function stryt_plans.clear_assignment() returns trigger language plpgsql security definer set search_path = public,pg_temp as $$
begin
 if new.status not in ('ACCEPTED','PENDING') or new.scheduled_for is distinct from old.scheduled_for
    or new.target_id is distinct from old.target_id then
   delete from stryt_plans.assignments where appointment=new.id;
 end if;
 return new;
end $$;
create trigger zz_assignment_changed after update of status,scheduled_for,target_id on public.appointments
 for each row execute function stryt_plans.clear_assignment();
revoke all on function stryt_plans.clear_assignment() from public,anon,authenticated;

create function public.seller_workflow(p_kind text,p_id text,p_action text,p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = public,pg_temp as $$
declare
 uid text:=auth.uid()::text; access_info jsonb; staff_id text:=p_data->>'staff'; item text:=p_data->>'item';
 appt public.appointments; local_start timestamp; day_key date; start_at time; finish_at time; absent boolean;
 duration int; due_at timestamptz; shift stryt_plans.shifts;
begin
 if uid is null or uid is distinct from (stryt_plans.listing(p_kind,p_id)->>'owner')
   or exists(select from public.account_suspensions where user_id=uid) then raise exception 'Owner required'; end if;
 access_info:=stryt_plans.access_for(p_kind,p_id);
 if access_info->>'mode' is distinct from 'enforce' or
   (access_info->'current'->>(case when p_kind='business' then 'assignments' else 'reminders' end)) is distinct from 'true'
 then raise exception 'Workflow unavailable on this plan'; end if;
 if p_kind='provider' then
   if not exists(select from public.providers where id=p_id and (not features_configured or 'leads'=any(enabled_features))) then raise exception 'Enable requests first'; end if;
   if p_action='remind' then
     due_at:=(p_data->>'due')::timestamptz;
     if due_at is null or due_at<=now() or due_at>now()+interval '365 days' then raise exception 'Select a future time in the next year'; end if;
     if not exists(select from public.proposals where id=item and responder_type='provider' and responder_entity_id=p_id and responder_user_id=uid)
       then raise exception 'Select your own quote'; end if;
     insert into stryt_plans.followups(provider,owner_id,proposal,due) values(p_id,uid,item,due_at)
       on conflict(provider,owner_id,proposal) do update set due=excluded.due,done=false,notified=null;
   elsif p_action in ('complete','dismiss') then
     if p_action='dismiss' then delete from stryt_plans.followups where provider=p_id and owner_id=uid and proposal=item;
     else update stryt_plans.followups set done=true where provider=p_id and owner_id=uid and proposal=item; end if;
   elsif p_action is distinct from 'read' then raise exception 'Invalid action'; end if;
   return jsonb_build_object('quotes',coalesce((select jsonb_agg(q) from (
     select p.id,r.title,f.due,f.done from public.proposals p join public.requests r on p.request_id=r.id
     left join stryt_plans.followups f on f.proposal=p.id and f.provider=p_id and f.owner_id=uid
     where p.responder_entity_id=p_id and p.responder_type='provider' and p.responder_user_id=uid
     order by f.done asc nulls last,f.due,p.created_at desc limit 150) q),'[]'));
 end if;
 if not exists(select from public.businesses where id=p_id and (not features_configured or enabled_features @> array['team','bookings']))
 then raise exception 'Enable staff and bookings first'; end if;
 if p_action in ('assign','shift') then
   if not exists(select from public.business_access_sessions s where business_id=p_id and grantee_user_id=staff_id
     and source='GRANT' and status='ACTIVE' and (expires_at is null or expires_at>now())
     and (access_level='FULL' or 'appointments'=any(scopes))
     and not exists(select from public.account_suspensions where user_id=staff_id)) then raise exception 'Choose active appointment staff'; end if;
   perform pg_advisory_xact_lock(hashtextextended(p_id||':'||staff_id,1));
 end if;
 if p_action='assign' then
   select * into appt from public.appointments where id=item and target_id=p_id and target_type='BUSINESS'
    and status in ('PENDING','ACCEPTED') and scheduled_for>=now() for update;
   if not found then raise exception 'Choose an upcoming appointment'; end if;
   duration:=(p_data->>'minutes')::int;
   local_start:=appt.scheduled_for at time zone 'Asia/Kolkata';
   select * into shift from stryt_plans.shifts where business=p_id and staff=staff_id and work_day=local_start::date;
   if shift.on_leave or local_start::time<coalesce(shift.starts,'09:00'::time) or
      local_start+make_interval(mins=>duration)>local_start::date+coalesce(shift.finishes,'18:00'::time)
      or exists(select from stryt_plans.assignments where business=p_id and staff=staff_id and appointment<>item
       and starts<appt.scheduled_for+make_interval(mins=>duration) and starts+make_interval(mins=>minutes)>appt.scheduled_for)
   then raise exception 'Employee is busy, off duty or on leave'; end if;
   insert into stryt_plans.assignments values(item,p_id,staff_id,appt.scheduled_for,duration)
    on conflict(appointment) do update set staff=excluded.staff,starts=excluded.starts,minutes=excluded.minutes;
 elsif p_action='unassign' then
   delete from stryt_plans.assignments where appointment=item and business=p_id;
 elsif p_action='shift' then
   day_key:=(p_data->>'day')::date; start_at:=(p_data->>'start')::time; finish_at:=(p_data->>'finish')::time; absent:=(p_data->>'leave')::boolean;
   if day_key<(now() at time zone 'Asia/Kolkata')::date or exists(select from stryt_plans.assignments where
     business=p_id and staff=staff_id and (starts at time zone 'Asia/Kolkata')::date=day_key and
     (absent or (starts at time zone 'Asia/Kolkata')<day_key+start_at or
       (starts at time zone 'Asia/Kolkata')+make_interval(mins=>minutes)>day_key+finish_at))
   then raise exception 'Select an upcoming day and reassign affected appointments first'; end if;
   insert into stryt_plans.shifts values(p_id,staff_id,day_key,start_at,finish_at,absent)
    on conflict(business,staff,work_day) do update set starts=excluded.starts,finishes=excluded.finishes,on_leave=excluded.on_leave;
 elsif p_action is distinct from 'read' then raise exception 'Invalid action'; end if;
 return jsonb_build_object(
  'staff',coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'name',u.name)) from public.business_access_sessions s
   join public.users u on u.id=s.grantee_user_id where s.business_id=p_id and s.source='GRANT' and s.status='ACTIVE'
   and (s.access_level='FULL' or 'appointments'=any(s.scopes)) and (s.expires_at is null or s.expires_at>now())
   and not exists(select from public.account_suspensions where user_id=u.id)),'[]'),
  'shifts',coalesce((select jsonb_agg(s order by work_day) from stryt_plans.shifts s where business=p_id and work_day>=(now() at time zone 'Asia/Kolkata')::date),'[]'),
  'visits',coalesce((select jsonb_agg(v) from (select a.id,a.scheduled_for as starts,a.package_name as title,a.customer_name as customer,x.staff,x.minutes
   from public.appointments a left join stryt_plans.assignments x on x.appointment=a.id and x.business=p_id
   where a.target_id=p_id and a.target_type='BUSINESS' and a.status in ('ACCEPTED','PENDING') and a.scheduled_for>=now()
   order by a.scheduled_for limit 150) v),'[]'));
end $$;
revoke all on function public.seller_workflow(text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.seller_workflow(text,text,text,jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
