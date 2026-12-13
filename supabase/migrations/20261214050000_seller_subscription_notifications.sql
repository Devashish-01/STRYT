begin;
create table stryt_plans.reminders(
 kind text not null, listing text not null, owner_id text not null, ends timestamptz not null,
 milestone int not null, primary key(kind,listing,owner_id,ends,milestone)
);
alter table stryt_plans.reminders enable row level security;
revoke all on stryt_plans.reminders from public,anon,authenticated;
create index seller_due_followups on stryt_plans.followups(due) where not done and notified is null;
create index seller_expiration on stryt_plans.claims(ends);

create function stryt_plans.send_reminders() returns void language plpgsql security definer
set search_path = public,pg_temp as $$
begin
 if not (select enforcement from stryt_plans.control) then return; end if;
 -- Only send the nearest milestone on catch-up. Never send the same one twice.
 with due as (
  select c.*,case when c.ends<=now() then 0 when c.ends<=now()+interval '1 day' then 1
    when c.ends<=now()+interval '7 days' then 7 when c.ends<=now()+interval '15 days' then 15 else 30 end as threshold
  from stryt_plans.claims c join stryt_plans.members m on m.kind=c.kind and m.id=c.listing and m.owner_id=c.owner_id
  where c.ends<=now()+interval '30 days' and c.ends>now()-interval '7 days' and not m.paused and m.selected<>'free'
    and c.owner_id=stryt_plans.listing(c.kind,c.listing)->>'owner'
 ), sent as (
  insert into stryt_plans.reminders select kind,listing,owner_id,ends,threshold from due
   where ends-started>make_interval(days=>threshold)
   on conflict do nothing returning *
 )
 insert into public.notifications(user_id,type,title,body,deep_link,entity_type,entity_id)
 select owner_id,'SYSTEM',case when milestone=0 then 'Your plan has returned to Free' else 'Your free offer is ending' end,
   case when milestone=0 then 'Your existing records are safe. No payment was taken.'
    else 'Free access ends on '||to_char(ends at time zone 'Asia/Kolkata','DD Mon YYYY HH24:MI')||' IST. Your plan will return to Free without a charge.' end,
   '/'||kind||'/'||listing||'/manage/features#plans','CUSTOMER',owner_id from sent;
 with pending as (
  update stryt_plans.followups f set notified=now()
   where due<=now() and notified is null and not done and exists(
    select from public.providers p where p.id=f.provider and p.user_id=f.owner_id and p.deleted_at is null
     and (not p.features_configured or 'leads'=any(p.enabled_features))
     and stryt_plans.access_for('provider',f.provider)->'current'->>'reminders'='true'
     and 'leads'=any(public.seller_plan_tools('provider',f.provider))
   ) returning *
 )
 insert into public.notifications(user_id,type,title,body,deep_link,entity_type,entity_id)
 select owner_id,'SYSTEM','Quote follow-up','Review your scheduled quote follow-up.',
  '/provider/'||provider||'/manage/features#plans','CUSTOMER',owner_id from pending;
end $$;
revoke all on function stryt_plans.send_reminders() from public,anon,authenticated;
select cron.schedule('seller-plan-reminders','*/10 * * * *','select stryt_plans.send_reminders()');
update stryt_plans.control set enforcement=true,checkout=false;
notify pgrst, 'reload schema';
commit;
