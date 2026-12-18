-- ISSUE-050: regular visits at a fixed hour (a cook who comes every day at 8 am).
--
-- A customer asks a provider or business for a plan: chosen weekdays, a fixed time, a start date and an
-- optional end date. The seller accepts it once (setting the price per visit) or declines it. Each visit then
-- becomes its own ACCEPTED appointment, created up to 7 days ahead by a daily job, so attendance, skipping a
-- single day (the normal booking cancel) and payment work per visit exactly as for any other booking. The
-- existing booking triggers still apply to every visit: slot capacity, blocked slots, the customer's daily
-- limit, the seller's bookings switch and the seller-plan allowance. Payment stays direct (UPI or cash).
--
-- Also fixes a bug found on the way: enforce_slot_capacity compared a blocked date (2026-12-25) with the
-- appointment's display label ("Fri, Dec 25"), so a seller's blocked *date* was never enforced on the server.
-- It now compares with the visit's own date in India time.
--
-- Rollback: supabase/rollbacks/20261218100000_regular_visit_plans.rollback.sql
-- Test:     supabase/tests/regular_visit_plans.test.sql

begin;

-- ── 1. Tables ───────────────────────────────────────────────────────────────
create table if not exists public.visit_plan_settings (
  target_type text not null check (target_type in ('BUSINESS', 'PROVIDER')),
  target_id text not null,
  enabled boolean not null default false,
  note text check (note is null or char_length(note) <= 300),
  updated_at timestamptz not null default now(),
  primary key (target_type, target_id)
);

create table if not exists public.visit_plans (
  id text primary key default ('vp_' || replace(gen_random_uuid()::text, '-', '')),
  target_type text not null check (target_type in ('BUSINESS', 'PROVIDER')),
  target_id text not null,
  target_owner_user_id text not null,
  target_name text,
  target_avatar text,
  customer_user_id text not null references public.users(id) on delete cascade,
  customer_name text,
  customer_avatar text,
  service_id text,
  service_name text,
  weekdays smallint[] not null,
  visit_time time not null,
  start_date date not null,
  end_date date,
  price_per_visit numeric check (price_per_visit is null or (price_per_visit >= 0 and price_per_visit <= 1000000)),
  notes text check (notes is null or char_length(notes) <= 1000),
  status text not null default 'PENDING'
    check (status in ('PENDING', 'ACTIVE', 'PAUSED', 'DECLINED', 'CANCELLED', 'ENDED')),
  response_note text check (response_note is null or char_length(response_note) <= 1000),
  paused_by text check (paused_by in ('CUSTOMER', 'OWNER', 'SYSTEM')),
  cancelled_by text check (cancelled_by in ('CUSTOMER', 'OWNER', 'SYSTEM')),
  generated_through date,
  responded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint visit_plans_weekdays_valid check (
    cardinality(weekdays) between 1 and 7 and weekdays <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]
  ),
  constraint visit_plans_dates_valid check (end_date is null or end_date >= start_date)
);

-- One open plan per customer per seller; the customer changes it rather than stacking a second one.
create unique index if not exists visit_plans_one_open_per_target
  on public.visit_plans (customer_user_id, target_type, target_id)
  where status in ('PENDING', 'ACTIVE', 'PAUSED');
create index if not exists visit_plans_target_idx on public.visit_plans (target_type, target_id, status);
create index if not exists visit_plans_active_idx on public.visit_plans (status) where status = 'ACTIVE';

alter table public.appointments add column if not exists visit_plan_id text references public.visit_plans(id) on delete set null;
alter table public.appointments add column if not exists visit_reminded_at timestamptz;
create index if not exists appointments_visit_plan_idx on public.appointments (visit_plan_id, scheduled_for)
  where visit_plan_id is not null;

alter table public.visit_plan_settings enable row level security;
alter table public.visit_plans enable row level security;

revoke all on table public.visit_plan_settings from public, anon, authenticated;
revoke all on table public.visit_plans from public, anon, authenticated;
grant select on table public.visit_plan_settings to authenticated;
grant select on table public.visit_plans to authenticated;

-- Whether a seller offers regular visits is part of its public listing (no personal data).
drop policy if exists visit_plan_settings_read on public.visit_plan_settings;
create policy visit_plan_settings_read on public.visit_plan_settings for select to authenticated using (true);

drop policy if exists visit_plans_read on public.visit_plans;
create policy visit_plans_read on public.visit_plans for select to authenticated using (
  (select auth.uid())::text = customer_user_id
  or (select auth.uid())::text = target_owner_user_id
  or (target_type = 'BUSINESS' and public.has_business_scope(target_id, (select auth.uid())::text, 'appointments'))
);

-- ── 2. Notifications: one message per plan, not one per generated visit ─────
-- A generated visit is created already ACCEPTED, so the "new booking request" and "booking confirmed"
-- messages would arrive for every day. Pausing or cancelling a plan cancels its future visits in bulk under
-- stryt.visit_plan_bulk, which sends one plan message instead of one per visit. Skipping a single visit
-- (the normal cancel) still notifies the other side as before.
drop trigger if exists trg_notify_appointment_created on public.appointments;
create trigger trg_notify_appointment_created after insert on public.appointments
  for each row when (new.visit_plan_id is null)
  execute function public.notify_on_appointment_created();

drop trigger if exists trg_notify_appointment_receipts on public.appointments;
create trigger trg_notify_appointment_receipts after insert or update of status on public.appointments
  for each row when (
    (new.visit_plan_id is null or new.status = 'CANCELLED')
    and current_setting('stryt.visit_plan_bulk', true) is distinct from 'on'
  )
  execute function private.notify_appointment_receipts();

drop trigger if exists trg_notify_appointment_status on public.appointments;
create trigger trg_notify_appointment_status after update on public.appointments
  for each row when (
    new.id is distinct from current_setting('stryt.reschedule_source', true)
    and current_setting('stryt.visit_plan_bulk', true) is distinct from 'on'
  )
  execute function public.notify_on_appointment_status();

-- ── 3. Blocked dates are enforced on the server (bug fix) ───────────────────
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
  v_appt_date date;
  v_appt_dow int;
begin
  if new.status in ('CANCELLED', 'REJECTED', 'NO_SHOW') then
    return new;
  end if;

  -- An out-of-range request in PENDING state does NOT block the calendar.
  -- It can be inserted without locking capacity. Capacity is only enforced
  -- when the business owner/provider accepts it (transition to ACCEPTED).
  if new.status = 'PENDING' and coalesce(new.is_out_of_range, false) = true then
    return new;
  end if;

  -- Only re-check when something capacity- or schedule-relevant changed, so an unrelated
  -- UPDATE (payment status, notes) never re-validates or takes the lock.
  -- If transitioning from an out-of-range PENDING request to ACCEPTED, capacity was NOT
  -- checked at insert, so it must run now.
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

  -- Serialise concurrent bookings for the same target+timestamp so racing
  -- inserts cannot bypass blocked slots or capacity limits.
  perform pg_advisory_xact_lock(hashtext(new.target_id || '|' || new.scheduled_for::text));

  -- 1) Blocked slots. The date comes from scheduled_for in India time: date_label is a display
  --    string ("Fri, Dec 25") and never equalled blocked_slots.date, so date blocks were skipped.
  v_appt_date := (new.scheduled_for at time zone 'Asia/Kolkata')::date;
  v_appt_dow  := extract(dow from (new.scheduled_for at time zone 'Asia/Kolkata'))::int;

  select exists (
    select 1 from public.blocked_slots bs
     where bs.target_type = new.target_type
       and bs.target_id = new.target_id
       and (
         (bs.recurring = false and bs.date = v_appt_date
           and (bs.time_label is null or bs.time_label = new.time_label))
         or
         (bs.recurring = true and bs.weekday = v_appt_dow
           and (bs.time_label is null or bs.time_label = new.time_label))
       )
  ) into v_is_blocked;

  if v_is_blocked then
    raise exception 'SLOT_BLOCKED';
  end if;

  -- 2) Party size & package capacity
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

  -- 3) Slot capacity usage (out-of-range PENDING bookings excluded)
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

  -- 4) Business-wide concurrent bookings ceiling (out-of-range PENDING bookings excluded)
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
-- A trigger function: nothing calls it directly.
revoke all on function public.enforce_slot_capacity() from public, anon, authenticated;

-- ── 4. Internal helpers (schema private: no client access) ──────────────────
create or replace function private.visit_plan_is_manager(p_type text, p_target text, p_owner text, p_uid text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p_uid is not null and (
    p_uid = p_owner
    or (p_type = 'BUSINESS' and public.has_business_scope(p_target, p_uid, 'appointments'))
  );
$$;

create or replace function private.visit_plan_days_label(p_days smallint[])
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  select case
    when cardinality(p_days) = 7 then 'Every day'
    when p_days @> array[1, 2, 3, 4, 5]::smallint[] and cardinality(p_days) = 5 then 'Mon–Fri'
    when p_days @> array[1, 2, 3, 4, 5, 6]::smallint[] and cardinality(p_days) = 6 then 'Mon–Sat'
    else (select string_agg((array['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])[d + 1], ', ' order by (d + 6) % 7)
            from unnest(p_days) as d)
  end;
$$;

create or replace function private.visit_plan_time_label(p_time time)
returns text
language sql
immutable
set search_path = public, pg_temp
as $$
  -- Same shape as the booking screen's slot labels: "8:00 AM".
  select trim(to_char(p_time, 'FMHH12:MI AM'));
$$;

create or replace function private.visit_plan_notify(
  p_user_id text, p_plan public.visit_plans, p_title text, p_body text, p_for_seller boolean, p_pill text, p_tone text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_user_id is null then return; end if;
  insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
  values (
    p_user_id, 'APPOINTMENT', p_title, p_body,
    case when not p_for_seller then '/visits'
         when p_plan.target_type = 'PROVIDER' then '/provider/' || p_plan.target_id || '/manage/visits'
         else '/business/' || p_plan.target_id || '/manage/visits' end,
    jsonb_build_object(
      'visitPlanId', p_plan.id,
      'avatarUrl', case when p_for_seller then p_plan.customer_avatar else p_plan.target_avatar end,
      'actorName', case when p_for_seller then p_plan.customer_name else p_plan.target_name end,
      'serviceName', coalesce(p_plan.service_name, 'Regular visits'),
      'timeLabel', private.visit_plan_time_label(p_plan.visit_time),
      'dateLabel', private.visit_plan_days_label(p_plan.weekdays),
      'amount', p_plan.price_per_visit,
      'amountLabel', 'Per visit',
      'statusPill', p_pill,
      'tone', p_tone,
      'actions', jsonb_build_array('VIEW'),
      'targetType', p_plan.target_type,
      'targetId', p_plan.target_id
    ),
    case when p_for_seller then p_plan.target_type else 'CUSTOMER' end,
    case when p_for_seller then p_plan.target_id else p_plan.customer_user_id end
  );
end $$;

-- Cancels a plan's future visits without one message per visit.
create or replace function private.visit_plan_cancel_future(p_plan_id text, p_by text, p_note text)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  perform set_config('stryt.visit_plan_bulk', 'on', true);
  update public.appointments
     set status = 'CANCELLED', cancelled_by = p_by,
         response_note = coalesce(nullif(left(trim(coalesce(p_note, '')), 1000), ''), response_note)
   where visit_plan_id = p_plan_id and status in ('PENDING', 'ACCEPTED') and scheduled_for > now();
  get diagnostics v_count = row_count;
  perform set_config('stryt.visit_plan_bulk', 'off', true);
  return v_count;
end $$;

-- Creates the next p_days of visits for active plans (one plan, or all of them for the daily job).
create or replace function private.visit_plan_generate(p_plan_id text default null, p_days integer default 7)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_plan public.visit_plans%rowtype;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_from date;
  v_to date;
  v_day date;
  v_at timestamptz;
  v_created integer := 0;
  v_package_key text;
  v_ok boolean;
  v_reason text;
  v_pause boolean;
begin
  for v_plan in
    select * from public.visit_plans
     where status = 'ACTIVE' and (p_plan_id is null or id = p_plan_id)
     order by id
     for update skip locked
  loop
    if v_plan.end_date is not null and v_plan.end_date < v_today then
      update public.visit_plans set status = 'ENDED', updated_at = now() where id = v_plan.id;
      continue;
    end if;

    -- A customer who deleted their account gets no more visits.
    if exists (select 1 from public.users u where u.id = v_plan.customer_user_id and u.customer_deleted_at is not null) then
      update public.visit_plans set status = 'CANCELLED', cancelled_by = 'SYSTEM', updated_at = now()
       where id = v_plan.id returning * into v_plan;
      perform private.visit_plan_cancel_future(v_plan.id, 'SYSTEM', 'The customer closed their account');
      perform private.visit_plan_notify(v_plan.target_owner_user_id, v_plan, 'Regular visits cancelled',
        'The customer closed their account, so these regular visits are cancelled.', true, 'Cancelled', 'neutral');
      continue;
    end if;

    -- The seller must still be listed and taking bookings; otherwise pause the plan once.
    if v_plan.target_type = 'BUSINESS' then
      select b.package_key, (b.status::text = 'ACTIVE' and coalesce(b.owner_enabled, true) and b.deleted_at is null)
        into v_package_key, v_ok from public.businesses b where b.id = v_plan.target_id;
    else
      select p.package_key, (p.status::text = 'ACTIVE' and coalesce(p.owner_enabled, true) and p.deleted_at is null)
        into v_package_key, v_ok from public.providers p where p.id = v_plan.target_id;
    end if;
    if not coalesce(v_ok, false)
       or not public.seller_feature_enabled_for_write(lower(v_plan.target_type), v_plan.target_id, 'bookings') then
      update public.visit_plans set status = 'PAUSED', paused_by = 'SYSTEM', updated_at = now()
       where id = v_plan.id returning * into v_plan;
      perform private.visit_plan_cancel_future(v_plan.id, 'SYSTEM', 'The seller is not taking bookings right now');
      perform private.visit_plan_notify(v_plan.customer_user_id, v_plan, 'Regular visits paused',
        coalesce(v_plan.target_name, 'The seller') || ' is not taking bookings right now, so your regular visits are paused.',
        false, 'Paused', 'neutral');
      perform private.visit_plan_notify(v_plan.target_owner_user_id, v_plan, 'Regular visits paused',
        'Bookings are off, so ' || coalesce(v_plan.customer_name, 'a customer') || '''s regular visits are paused. Turn bookings on and resume the plan.',
        true, 'Paused', 'neutral');
      continue;
    end if;
    if v_package_key is not null and v_package_key not in ('clinic', 'diagnostics', 'vet', 'pharmacy', 'dining', 'takeaway',
        'salon', 'shop', 'homeservice', 'learning', 'fitness', 'professional', 'events', 'generic') then
      v_package_key := null;
    end if;

    v_from := greatest(v_plan.start_date, v_today, coalesce(v_plan.generated_through + 1, v_plan.start_date));
    v_to := v_today + (greatest(p_days, 1) - 1);
    if v_plan.end_date is not null then v_to := least(v_to, v_plan.end_date); end if;

    v_day := v_from;
    v_pause := false;
    while v_day <= v_to and not v_pause loop
      v_at := (v_day + v_plan.visit_time) at time zone 'Asia/Kolkata';
      if extract(dow from v_day)::int = any(v_plan.weekdays)
         and v_at > now()
         and not exists (
           select 1 from public.appointments a
            where a.visit_plan_id = v_plan.id and a.scheduled_for = v_at
              and a.status in ('PENDING', 'ACCEPTED', 'COMPLETED')
         ) then
        begin
          insert into public.appointments (
            target_type, target_id, target_owner_user_id, target_name, target_avatar,
            customer_user_id, customer_name, customer_avatar,
            scheduled_for, date_label, time_label, notes,
            package_id, package_name, package_price, status,
            fulfillment_type, party_size, target_package_key, is_out_of_range, visit_plan_id
          ) values (
            v_plan.target_type, v_plan.target_id, v_plan.target_owner_user_id, v_plan.target_name, v_plan.target_avatar,
            v_plan.customer_user_id, v_plan.customer_name, v_plan.customer_avatar,
            v_at, to_char(v_day, 'Dy, Mon FMDD'), private.visit_plan_time_label(v_plan.visit_time), v_plan.notes,
            v_plan.service_id, coalesce(v_plan.service_name, 'Regular visit'), v_plan.price_per_visit, 'ACCEPTED',
            'IN_STORE', 1, v_package_key, false, v_plan.id
          );
          v_created := v_created + 1;
        exception when others then
          v_reason := case
            when sqlerrm like 'SLOT_BLOCKED%' then 'the seller has blocked that time'
            when sqlerrm like 'SLOT_FULL%' then 'that time is fully booked'
            when sqlerrm like 'You''ve reached the limit%' then 'there are already 5 bookings that day'
            else null
          end;
          if v_reason is null then
            -- Not a one-day problem (the seller's plan allowance, a block between the two people…): pause.
            v_pause := true;
          else
            perform private.visit_plan_notify(v_plan.customer_user_id, v_plan, 'Visit not booked',
              'Your regular visit on ' || to_char(v_day, 'Dy, Mon FMDD') || ' at ' || private.visit_plan_time_label(v_plan.visit_time)
                || ' could not be booked: ' || v_reason || '.', false, 'Skipped', 'warning');
            perform private.visit_plan_notify(v_plan.target_owner_user_id, v_plan, 'Visit not booked',
              coalesce(v_plan.customer_name, 'A customer') || '''s regular visit on ' || to_char(v_day, 'Dy, Mon FMDD')
                || ' could not be booked: ' || v_reason || '.', true, 'Skipped', 'warning');
          end if;
        end;
      end if;
      v_day := v_day + 1;
    end loop;

    if v_pause then
      update public.visit_plans set status = 'PAUSED', paused_by = 'SYSTEM', updated_at = now()
       where id = v_plan.id returning * into v_plan;
      perform private.visit_plan_cancel_future(v_plan.id, 'SYSTEM', 'Regular visits paused');
      perform private.visit_plan_notify(v_plan.customer_user_id, v_plan, 'Regular visits paused',
        'Your regular visits with ' || coalesce(v_plan.target_name, 'the seller') || ' could not be booked and are paused.',
        false, 'Paused', 'neutral');
      perform private.visit_plan_notify(v_plan.target_owner_user_id, v_plan, 'Regular visits paused',
        coalesce(v_plan.customer_name, 'A customer') || '''s regular visits could not be booked and are paused. Check your plan and bookings settings.',
        true, 'Paused', 'neutral');
    elsif v_to >= v_from then
      update public.visit_plans
         set generated_through = greatest(coalesce(generated_through, v_to), v_to)
       where id = v_plan.id;
    end if;
  end loop;
  return v_created;
end $$;

-- A reminder to the customer about an hour before each visit.
create or replace function private.visit_plan_send_reminders()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  with due as (
    update public.appointments a
       set visit_reminded_at = now()
     where a.visit_plan_id is not null and a.status = 'ACCEPTED' and a.visit_reminded_at is null
       and a.scheduled_for > now() and a.scheduled_for <= now() + interval '75 minutes'
    returning a.*
  )
  insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
  select d.customer_user_id, 'APPOINTMENT', 'Visit today at ' || d.time_label,
         coalesce(d.target_name, 'Your regular visit') || ' is due at ' || d.time_label || '.',
         '/appointments',
         jsonb_build_object('appointmentId', d.id, 'visitPlanId', d.visit_plan_id, 'avatarUrl', d.target_avatar,
           'actorName', d.target_name, 'serviceName', coalesce(d.package_name, 'Regular visit'),
           'scheduledFor', d.scheduled_for, 'dateLabel', d.date_label, 'timeLabel', d.time_label,
           'statusPill', 'Today', 'tone', 'info', 'targetType', d.target_type, 'targetId', d.target_id),
         'CUSTOMER', d.customer_user_id
    from due d;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

-- Each morning: one message per seller listing today's regular visits.
create or replace function private.visit_plan_morning_summary()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_count integer;
begin
  insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
  select s.target_owner_user_id, 'APPOINTMENT',
         'Today: ' || s.visits || case when s.visits = 1 then ' regular visit' else ' regular visits' end,
         'First at ' || s.first_label || ' with ' || coalesce(s.first_name, 'a customer') || '.',
         case when s.target_type = 'PROVIDER' then '/provider/' || s.target_id || '/manage/jobs'
              else '/business/' || s.target_id || '/manage/appointments' end,
         jsonb_build_object('statusPill', 'Today', 'tone', 'info', 'targetType', s.target_type, 'targetId', s.target_id),
         s.target_type, s.target_id
    from (
      select a.target_type, a.target_id, a.target_owner_user_id, count(*)::int as visits,
             (array_agg(a.time_label order by a.scheduled_for))[1] as first_label,
             (array_agg(a.customer_name order by a.scheduled_for))[1] as first_name
        from public.appointments a
       where a.visit_plan_id is not null and a.status = 'ACCEPTED'
         and a.scheduled_for > now()
         and (a.scheduled_for at time zone 'Asia/Kolkata')::date = v_today
       group by a.target_type, a.target_id, a.target_owner_user_id
    ) s
   where s.target_owner_user_id is not null;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

create or replace function private.visit_plan_daily()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform private.visit_plan_generate(null, 7);
  perform private.visit_plan_morning_summary();
end $$;

revoke all on function private.visit_plan_is_manager(text, text, text, text) from public, anon, authenticated;
revoke all on function private.visit_plan_days_label(smallint[]) from public, anon, authenticated;
revoke all on function private.visit_plan_time_label(time) from public, anon, authenticated;
revoke all on function private.visit_plan_notify(text, public.visit_plans, text, text, boolean, text, text) from public, anon, authenticated;
revoke all on function private.visit_plan_cancel_future(text, text, text) from public, anon, authenticated;
revoke all on function private.visit_plan_generate(text, integer) from public, anon, authenticated;
revoke all on function private.visit_plan_send_reminders() from public, anon, authenticated;
revoke all on function private.visit_plan_morning_summary() from public, anon, authenticated;
revoke all on function private.visit_plan_daily() from public, anon, authenticated;

-- ── 5. Client functions ─────────────────────────────────────────────────────
-- Seller: offer (or stop offering) regular visits. Existing plans carry on either way.
create or replace function public.visit_plan_settings_save(p_target_type text, p_target_id text, p_enabled boolean, p_note text default null)
returns public.visit_plan_settings
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_owner text;
  v_row public.visit_plan_settings%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_target_type = 'BUSINESS' then
    select owner_user_id into v_owner from public.businesses where id = p_target_id;
  elsif p_target_type = 'PROVIDER' then
    select user_id into v_owner from public.providers where id = p_target_id;
  else
    raise exception 'INVALID_TARGET_TYPE';
  end if;
  if v_owner is null then raise exception 'TARGET_NOT_FOUND'; end if;
  if not private.visit_plan_is_manager(p_target_type, p_target_id, v_owner, v_uid) then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  insert into public.visit_plan_settings (target_type, target_id, enabled, note, updated_at)
  values (p_target_type, p_target_id, coalesce(p_enabled, false), nullif(left(trim(coalesce(p_note, '')), 300), ''), now())
  on conflict (target_type, target_id) do update
    set enabled = excluded.enabled, note = excluded.note, updated_at = now()
  returning * into v_row;
  return v_row;
end $$;

-- Customer: ask a seller for regular visits.
create or replace function public.visit_plan_request(
  p_target_type text,
  p_target_id text,
  p_weekdays integer[],
  p_visit_time text,
  p_start_date date,
  p_end_date date default null,
  p_service_id text default null,
  p_notes text default null
)
returns public.visit_plans
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_owner text; v_name text; v_avatar text; v_ok boolean;
  v_days smallint[];
  v_time time;
  v_service_name text;
  v_price numeric;
  v_customer_name text; v_customer_avatar text;
  v_plan public.visit_plans%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_target_type = 'BUSINESS' then
    select b.owner_user_id, b.name, b.cover_image, (b.status::text = 'ACTIVE' and coalesce(b.owner_enabled, true) and b.deleted_at is null)
      into v_owner, v_name, v_avatar, v_ok from public.businesses b where b.id = p_target_id;
  elsif p_target_type = 'PROVIDER' then
    select p.user_id, p.display_name, p.avatar, (p.status::text = 'ACTIVE' and coalesce(p.owner_enabled, true) and p.deleted_at is null)
      into v_owner, v_name, v_avatar, v_ok from public.providers p where p.id = p_target_id;
  else
    raise exception 'INVALID_TARGET_TYPE';
  end if;
  if v_owner is null then raise exception 'TARGET_NOT_FOUND'; end if;
  if not coalesce(v_ok, false) then raise exception 'TARGET_UNAVAILABLE'; end if;
  if v_owner = v_uid then raise exception 'OWN_LISTING'; end if;
  if not exists (select 1 from public.visit_plan_settings s
                  where s.target_type = p_target_type and s.target_id = p_target_id and s.enabled)
     or not public.seller_feature_enabled_for_write(lower(p_target_type), p_target_id, 'bookings') then
    raise exception 'REGULAR_VISITS_OFF';
  end if;
  if public.is_blocked_between(v_owner) then raise exception 'NOT_ALLOWED' using errcode = '42501'; end if;

  select array_agg(distinct d::smallint order by d::smallint) into v_days from unnest(p_weekdays) as d;
  if v_days is null or cardinality(v_days) < 1 or not v_days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[] then
    raise exception 'INVALID_DAYS';
  end if;
  begin
    v_time := date_trunc('minute', p_visit_time::time)::time;
  exception when others then
    raise exception 'INVALID_TIME';
  end;
  if p_start_date is null or p_start_date < v_today or p_start_date > v_today + 60 then
    raise exception 'INVALID_START_DATE';
  end if;
  if p_end_date is not null and (p_end_date < p_start_date or p_end_date > p_start_date + 366) then
    raise exception 'INVALID_END_DATE';
  end if;

  if nullif(trim(coalesce(p_service_id, '')), '') is not null then
    select ci.name, coalesce(ci.sale_price, ci.price) into v_service_name, v_price
      from public.catalog_items ci
     where ci.id = p_service_id
       and ((p_target_type = 'BUSINESS' and ci.business_id = p_target_id and ci.provider_id is null)
         or (p_target_type = 'PROVIDER' and ci.provider_id = p_target_id and ci.business_id is null));
    if not found then raise exception 'ITEM_NOT_FOUND'; end if;
  end if;

  if (select count(*) from public.visit_plans
       where customer_user_id = v_uid and status in ('PENDING', 'ACTIVE', 'PAUSED')) >= 10 then
    raise exception 'TOO_MANY_PLANS';
  end if;
  if exists (select 1 from public.visit_plans
              where customer_user_id = v_uid and target_type = p_target_type and target_id = p_target_id
                and status in ('PENDING', 'ACTIVE', 'PAUSED')) then
    raise exception 'PLAN_EXISTS';
  end if;

  select coalesce(nullif(trim(u.name), ''), 'Customer'), u.avatar into v_customer_name, v_customer_avatar
    from public.users u where u.id = v_uid;
  if not found then raise exception 'PROFILE_NOT_FOUND'; end if;

  insert into public.visit_plans (
    target_type, target_id, target_owner_user_id, target_name, target_avatar,
    customer_user_id, customer_name, customer_avatar,
    service_id, service_name, weekdays, visit_time, start_date, end_date, price_per_visit, notes
  ) values (
    p_target_type, p_target_id, v_owner, v_name, v_avatar,
    v_uid, v_customer_name, v_customer_avatar,
    nullif(trim(coalesce(p_service_id, '')), ''), v_service_name, v_days, v_time, p_start_date, p_end_date, v_price,
    nullif(left(trim(coalesce(p_notes, '')), 1000), '')
  ) returning * into v_plan;

  perform private.visit_plan_notify(v_owner, v_plan, 'New regular visit request',
    v_customer_name || ' wants ' || lower(private.visit_plan_days_label(v_days)) || ' at '
      || private.visit_plan_time_label(v_time) || ', from ' || to_char(p_start_date, 'Dy, Mon FMDD') || '.',
    true, 'Pending', 'info');
  return v_plan;
end $$;

-- Seller: accept (with the price per visit) or decline a requested plan.
create or replace function public.visit_plan_respond(
  p_plan_id text, p_accept boolean, p_price_per_visit numeric default null, p_note text default null
)
returns public.visit_plans
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_plan public.visit_plans%rowtype;
  v_note text := nullif(left(trim(coalesce(p_note, '')), 1000), '');
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_plan from public.visit_plans where id = p_plan_id for update;
  if not found then raise exception 'PLAN_NOT_FOUND'; end if;
  if not private.visit_plan_is_manager(v_plan.target_type, v_plan.target_id, v_plan.target_owner_user_id, v_uid) then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if v_plan.status <> 'PENDING' then raise exception 'INVALID_TRANSITION'; end if;

  if coalesce(p_accept, false) then
    if p_price_per_visit is not null and (p_price_per_visit < 0 or p_price_per_visit > 1000000) then
      raise exception 'INVALID_PRICE';
    end if;
    if v_plan.end_date is not null and v_plan.end_date < (now() at time zone 'Asia/Kolkata')::date then
      raise exception 'PLAN_ENDED';
    end if;
    update public.visit_plans
       set status = 'ACTIVE', price_per_visit = coalesce(p_price_per_visit, price_per_visit),
           response_note = v_note, responded_at = now(), updated_at = now(),
           paused_by = null, generated_through = null
     where id = p_plan_id returning * into v_plan;
    perform private.visit_plan_generate(p_plan_id, 7);
    select * into v_plan from public.visit_plans where id = p_plan_id;
    if v_plan.status = 'ACTIVE' then
      perform private.visit_plan_notify(v_plan.customer_user_id, v_plan, 'Regular visits confirmed',
        coalesce(v_plan.target_name, 'The seller') || ' confirmed ' || lower(private.visit_plan_days_label(v_plan.weekdays))
          || ' at ' || private.visit_plan_time_label(v_plan.visit_time)
          || coalesce(' — ₹' || trim(to_char(v_plan.price_per_visit, 'FM999999990.##')) || ' per visit', '') || '.',
        false, 'Confirmed', 'success');
    end if;
  else
    update public.visit_plans
       set status = 'DECLINED', response_note = v_note, responded_at = now(), updated_at = now()
     where id = p_plan_id returning * into v_plan;
    perform private.visit_plan_notify(v_plan.customer_user_id, v_plan, 'Regular visits declined',
      coalesce(v_plan.target_name, 'The seller') || ' cannot take this plan' || coalesce(': ' || v_note, '.'),
      false, 'Declined', 'neutral');
  end if;
  return v_plan;
end $$;

-- Either side: pause, resume or cancel a plan. Skipping one visit is the normal booking cancel.
create or replace function public.visit_plan_set_status(p_plan_id text, p_action text, p_note text default null)
returns public.visit_plans
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_plan public.visit_plans%rowtype;
  v_is_customer boolean;
  v_is_manager boolean;
  v_by text;
  v_note text := nullif(left(trim(coalesce(p_note, '')), 1000), '');
  v_title text;
  v_pill text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_plan from public.visit_plans where id = p_plan_id for update;
  if not found then raise exception 'PLAN_NOT_FOUND'; end if;
  v_is_customer := v_plan.customer_user_id = v_uid;
  v_is_manager := private.visit_plan_is_manager(v_plan.target_type, v_plan.target_id, v_plan.target_owner_user_id, v_uid);
  if not (v_is_customer or v_is_manager) then raise exception 'NOT_ALLOWED' using errcode = '42501'; end if;
  v_by := case when v_is_customer then 'CUSTOMER' else 'OWNER' end;

  if p_action = 'PAUSE' and v_plan.status = 'ACTIVE' then
    update public.visit_plans set status = 'PAUSED', paused_by = v_by, updated_at = now()
     where id = p_plan_id returning * into v_plan;
    perform private.visit_plan_cancel_future(p_plan_id, v_by, coalesce(v_note, 'Regular visits paused'));
    v_title := 'Regular visits paused'; v_pill := 'Paused';
  elsif p_action = 'RESUME' and v_plan.status = 'PAUSED'
        and (v_plan.paused_by = v_by or (v_plan.paused_by = 'SYSTEM' and v_is_manager)) then
    if v_plan.end_date is not null and v_plan.end_date < (now() at time zone 'Asia/Kolkata')::date then
      raise exception 'PLAN_ENDED';
    end if;
    update public.visit_plans set status = 'ACTIVE', paused_by = null, generated_through = null, updated_at = now()
     where id = p_plan_id returning * into v_plan;
    perform private.visit_plan_generate(p_plan_id, 7);
    select * into v_plan from public.visit_plans where id = p_plan_id;
    if v_plan.status <> 'ACTIVE' then return v_plan; end if;
    v_title := 'Regular visits resumed'; v_pill := 'Active';
  elsif p_action = 'CANCEL' and v_plan.status in ('PENDING', 'ACTIVE', 'PAUSED') then
    update public.visit_plans set status = 'CANCELLED', cancelled_by = v_by, response_note = coalesce(v_note, response_note),
           updated_at = now()
     where id = p_plan_id returning * into v_plan;
    perform private.visit_plan_cancel_future(p_plan_id, v_by, coalesce(v_note, 'Regular visits cancelled'));
    v_title := 'Regular visits cancelled'; v_pill := 'Cancelled';
  else
    raise exception 'INVALID_TRANSITION';
  end if;

  if v_is_customer then
    perform private.visit_plan_notify(v_plan.target_owner_user_id, v_plan, v_title,
      coalesce(v_plan.customer_name, 'A customer') || ': ' || lower(v_title) || coalesce(' — ' || v_note, '.'),
      true, v_pill, 'neutral');
  else
    perform private.visit_plan_notify(v_plan.customer_user_id, v_plan, v_title,
      coalesce(v_plan.target_name, 'The seller') || ': ' || lower(v_title) || coalesce(' — ' || v_note, '.'),
      false, v_pill, 'neutral');
  end if;
  return v_plan;
end $$;

-- Customer: change the days, time, end date or notes. The plan goes back to the seller to accept again.
create or replace function public.visit_plan_update(
  p_plan_id text, p_weekdays integer[], p_visit_time text, p_end_date date default null, p_notes text default null
)
returns public.visit_plans
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_plan public.visit_plans%rowtype;
  v_days smallint[];
  v_time time;
  v_start date;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_plan from public.visit_plans where id = p_plan_id for update;
  if not found then raise exception 'PLAN_NOT_FOUND'; end if;
  if v_plan.customer_user_id <> v_uid then raise exception 'NOT_ALLOWED' using errcode = '42501'; end if;
  if v_plan.status not in ('PENDING', 'ACTIVE', 'PAUSED') then raise exception 'INVALID_TRANSITION'; end if;

  select array_agg(distinct d::smallint order by d::smallint) into v_days from unnest(p_weekdays) as d;
  if v_days is null or cardinality(v_days) < 1 or not v_days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[] then
    raise exception 'INVALID_DAYS';
  end if;
  begin
    v_time := date_trunc('minute', p_visit_time::time)::time;
  exception when others then
    raise exception 'INVALID_TIME';
  end;
  v_start := greatest(v_plan.start_date, v_today);
  if p_end_date is not null and (p_end_date < v_start or p_end_date > v_start + 366) then
    raise exception 'INVALID_END_DATE';
  end if;

  perform private.visit_plan_cancel_future(p_plan_id, 'CUSTOMER', 'Plan changed');
  update public.visit_plans
     set weekdays = v_days, visit_time = v_time, start_date = v_start, end_date = p_end_date,
         notes = nullif(left(trim(coalesce(p_notes, '')), 1000), ''),
         status = 'PENDING', paused_by = null, generated_through = null, responded_at = null, updated_at = now()
   where id = p_plan_id returning * into v_plan;

  perform private.visit_plan_notify(v_plan.target_owner_user_id, v_plan, 'Regular visit change',
    coalesce(v_plan.customer_name, 'A customer') || ' now wants ' || lower(private.visit_plan_days_label(v_days))
      || ' at ' || private.visit_plan_time_label(v_time) || '. Accept or decline the change.',
    true, 'Pending', 'info');
  return v_plan;
end $$;

revoke all on function public.visit_plan_settings_save(text, text, boolean, text) from public, anon;
revoke all on function public.visit_plan_request(text, text, integer[], text, date, date, text, text) from public, anon;
revoke all on function public.visit_plan_respond(text, boolean, numeric, text) from public, anon;
revoke all on function public.visit_plan_set_status(text, text, text) from public, anon;
revoke all on function public.visit_plan_update(text, integer[], text, date, text) from public, anon;
grant execute on function public.visit_plan_settings_save(text, text, boolean, text) to authenticated;
grant execute on function public.visit_plan_request(text, text, integer[], text, date, date, text, text) to authenticated;
grant execute on function public.visit_plan_respond(text, boolean, numeric, text) to authenticated;
grant execute on function public.visit_plan_set_status(text, text, text) to authenticated;
grant execute on function public.visit_plan_update(text, integer[], text, date, text) to authenticated;

-- ── 6. Jobs ─────────────────────────────────────────────────────────────────
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname in ('visit-plans-daily', 'visit-plans-reminders');
    -- 06:00 India time: book the next 7 days, then tell each seller about today's visits.
    perform cron.schedule('visit-plans-daily', '30 0 * * *', 'select private.visit_plan_daily()');
    perform cron.schedule('visit-plans-reminders', '*/15 * * * *', 'select private.visit_plan_send_reminders()');
  end if;
end $$;

-- Realtime: the seller console and the customer's list refresh when a plan changes.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'visit_plans') then
    alter publication supabase_realtime add table public.visit_plans;
  end if;
end $$;

notify pgrst, 'reload schema';
commit;
