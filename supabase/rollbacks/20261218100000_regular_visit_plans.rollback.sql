-- Rollback for 20261218100000_regular_visit_plans.sql
-- Removes regular visit plans, restores the three appointment notification triggers and the previous
-- enforce_slot_capacity (which compared blocked dates with date_label). Visits already created stay as
-- ordinary bookings: only their visit_plan_id link is dropped with the column.

begin;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname in ('visit-plans-daily', 'visit-plans-reminders');
  end if;
  if exists (select 1 from pg_publication_tables
              where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'visit_plans') then
    alter publication supabase_realtime drop table public.visit_plans;
  end if;
end $$;

drop trigger if exists trg_notify_appointment_created on public.appointments;
create trigger trg_notify_appointment_created after insert on public.appointments
  for each row execute function public.notify_on_appointment_created();

drop trigger if exists trg_notify_appointment_receipts on public.appointments;
create trigger trg_notify_appointment_receipts after insert or update of status on public.appointments
  for each row execute function private.notify_appointment_receipts();

drop trigger if exists trg_notify_appointment_status on public.appointments;
create trigger trg_notify_appointment_status after update on public.appointments
  for each row when (new.id is distinct from current_setting('stryt.reschedule_source', true))
  execute function public.notify_on_appointment_status();

drop function if exists public.visit_plan_update(text, integer[], text, date, text);
drop function if exists public.visit_plan_set_status(text, text, text);
drop function if exists public.visit_plan_respond(text, boolean, numeric, text);
drop function if exists public.visit_plan_request(text, text, integer[], text, date, date, text, text);
drop function if exists public.visit_plan_settings_save(text, text, boolean, text);
drop function if exists private.visit_plan_daily();
drop function if exists private.visit_plan_morning_summary();
drop function if exists private.visit_plan_send_reminders();
drop function if exists private.visit_plan_generate(text, integer);
drop function if exists private.visit_plan_cancel_future(text, text, text);
drop function if exists private.visit_plan_notify(text, public.visit_plans, text, text, boolean, text, text);
drop function if exists private.visit_plan_time_label(time);
drop function if exists private.visit_plan_days_label(smallint[]);
drop function if exists private.visit_plan_is_manager(text, text, text, text);

drop index if exists public.appointments_visit_plan_idx;
alter table public.appointments drop column if exists visit_reminded_at;
alter table public.appointments drop column if exists visit_plan_id;
drop table if exists public.visit_plans;
drop table if exists public.visit_plan_settings;

create or replace function public.enforce_slot_capacity()
returns trigger
language plpgsql
set search_path = public
as $function$
declare
  v_capacity int;
  v_used int;
  v_ceiling int;
  v_total int;
  v_max_party int;
  v_is_blocked boolean := false;
  v_appt_date text;
  v_appt_dow int;
begin
  if new.status in ('CANCELLED', 'REJECTED', 'NO_SHOW') then
    return new;
  end if;

  if new.status = 'PENDING' and coalesce(new.is_out_of_range, false) = true then
    return new;
  end if;

  if TG_OP = 'UPDATE'
     and new.scheduled_for is not distinct from old.scheduled_for
     and new.time_label    is not distinct from old.time_label
     and new.date_label    is not distinct from old.date_label
     and new.package_id    is not distinct from old.package_id
     and new.party_size    is not distinct from old.party_size
     and new.target_id     is not distinct from old.target_id
     and old.status not in ('CANCELLED', 'REJECTED', 'NO_SHOW')
     and not (old.status = 'PENDING' and coalesce(old.is_out_of_range, false) = true and new.status = 'ACCEPTED') then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtext(new.target_id || '|' || new.scheduled_for::text));

  v_appt_date := coalesce(new.date_label, (new.scheduled_for at time zone 'Asia/Kolkata')::date::text);
  v_appt_dow  := extract(dow from (new.scheduled_for at time zone 'Asia/Kolkata'))::int;

  select exists (
    select 1 from public.blocked_slots bs
     where bs.target_type = new.target_type
       and bs.target_id = new.target_id
       and (
         (
           bs.recurring = false
           and bs.date::text = v_appt_date
           and (bs.time_label is null or bs.time_label = new.time_label)
         )
         or
         (
           bs.recurring = true
           and bs.weekday = v_appt_dow
           and (bs.time_label is null or bs.time_label = new.time_label)
         )
       )
  ) into v_is_blocked;

  if v_is_blocked then
    raise exception 'SLOT_BLOCKED';
  end if;

  v_capacity := public.resolve_slot_capacity(new.target_type, new.target_id, new.package_id);

  if new.target_type = 'BUSINESS' and new.package_id is not null then
    select ci.max_party_size into v_max_party from public.catalog_items ci
     where ci.id = new.package_id and ci.business_id = new.target_id;
    if v_max_party is not null and new.party_size > v_max_party then
      raise exception 'PARTY_SIZE_TOO_LARGE';
    end if;
  end if;
  if new.party_size > v_capacity then
    raise exception 'PARTY_SIZE_TOO_LARGE';
  end if;

  select coalesce(sum(a.party_size), 0) into v_used
    from public.appointments a
   where a.target_type = new.target_type
     and a.target_id = new.target_id
     and a.scheduled_for = new.scheduled_for
     and a.package_id is not distinct from new.package_id
     and (
       a.status = 'ACCEPTED'
       or (a.status = 'PENDING' and coalesce(a.is_out_of_range, false) = false)
     )
     and a.id is distinct from new.id;

  if v_used + new.party_size > v_capacity then
    raise exception 'SLOT_FULL';
  end if;

  if new.target_type = 'BUSINESS' then
    select b.max_concurrent_bookings into v_ceiling
      from public.businesses b where b.id = new.target_id;
    if v_ceiling is not null then
      select coalesce(sum(a.party_size), 0) into v_total
        from public.appointments a
       where a.target_type = 'BUSINESS' and a.target_id = new.target_id
         and a.scheduled_for = new.scheduled_for
         and (
           a.status = 'ACCEPTED'
           or (a.status = 'PENDING' and coalesce(a.is_out_of_range, false) = false)
         )
         and a.id is distinct from new.id;
      if v_total + new.party_size > v_ceiling then
        raise exception 'SLOT_FULL_OVERALL';
      end if;
    end if;
  end if;

  return new;
end $function$;

notify pgrst, 'reload schema';
commit;
