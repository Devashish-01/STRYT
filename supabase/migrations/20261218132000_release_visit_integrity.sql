-- A cancelled visit with no disposition is a deliberate exception (skip or rescheduled source).
-- A plan pause can restore only the specific unpaid rows it suspended. A change replaces them.
alter table public.appointments add column if not exists visit_disposition text
  check (visit_disposition in ('PAUSED_PENDING', 'PAUSED_ACCEPTED', 'REPLACED'));
comment on column public.appointments.visit_disposition is
  'Server-only reason for a bulk cancellation. A NULL cancellation is never regenerated.';

create or replace function public.enforce_slot_capacity()
returns trigger
language plpgsql
set search_path = public, pg_temp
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
  perform pg_advisory_xact_lock(hashtextextended(new.target_id || '|' || extract(epoch from new.scheduled_for)::text, 0));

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
     -- A person cannot serve two packages at the same time, including an unspecified service.
     and (new.target_type = 'PROVIDER' or a.package_id is not distinct from new.package_id)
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

CREATE OR REPLACE FUNCTION public.guard_appointment_state_columns()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if new.visit_plan_id           is distinct from old.visit_plan_id
  or new.visit_reminded_at       is distinct from old.visit_reminded_at
  or new.visit_disposition       is distinct from old.visit_disposition
  or new.rescheduled_from        is distinct from old.rescheduled_from
  or (old.visit_plan_id is not null and (
        new.scheduled_for is distinct from old.scheduled_for
        or new.package_id is distinct from old.package_id
        or new.party_size is distinct from old.party_size
      ))
  or new.status                  is distinct from old.status
  or new.payment_status          is distinct from old.payment_status
  or new.payment_amount          is distinct from old.payment_amount
  or new.payment_method          is distinct from old.payment_method
  or new.payment_reference       is distinct from old.payment_reference
  or new.package_price           is distinct from old.package_price
  or new.delivery_fee            is distinct from old.delivery_fee
  or new.cancelled_by            is distinct from old.cancelled_by
  or new.cash_collected_at       is distinct from old.cash_collected_at
  or new.cash_settled_at         is distinct from old.cash_settled_at
  or new.cash_collected_amount   is distinct from old.cash_collected_amount
  or new.cash_outstanding_amount is distinct from old.cash_outstanding_amount
  or new.target_type             is distinct from old.target_type
  or new.target_id               is distinct from old.target_id
  or new.target_owner_user_id    is distinct from old.target_owner_user_id
  or new.customer_user_id        is distinct from old.customer_user_id
  or new.client_claim_id         is distinct from old.client_claim_id
  or new.created_at              is distinct from old.created_at
  then
    raise exception 'APPOINTMENT_CHANGE_NEEDS_FUNCTION' using errcode = '42501',
      hint = 'Status and payment changes go through appointment_transition and the payment functions.';
  end if;
  return new;
end;
$function$;
revoke all on function public.guard_appointment_state_columns() from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.reschedule_appointment(p_original_id text, p_scheduled_for timestamp with time zone, p_date_label text, p_time_label text, p_notes text DEFAULT NULL::text, p_photo_url text DEFAULT NULL::text, p_package_id text DEFAULT NULL::text, p_package_name text DEFAULT NULL::text, p_package_price numeric DEFAULT NULL::numeric)
 RETURNS appointments
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_prior_reschedule text := current_setting('stryt.reschedule_source', true);
  v_uid text := auth.uid()::text;
  v_original public.appointments%rowtype;
  v_new public.appointments%rowtype;
  v_changed integer;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_scheduled_for is null or p_scheduled_for <= now() then raise exception 'INVALID_APPOINTMENT_TIME'; end if;

  -- Serialize moves against pause/end (same plan-before-appointment lock order).
  perform 1 from public.visit_plans vp
   where vp.id = (select a.visit_plan_id from public.appointments a
                   where a.id = p_original_id and a.customer_user_id = v_uid)
   for update;

  select * into v_original from public.appointments
  where id = p_original_id for update;
  if not found then raise exception 'APPOINTMENT_NOT_FOUND'; end if;

  if v_original.customer_user_id is distinct from v_uid or v_original.is_walk_in then
    raise exception 'NOT_YOUR_BOOKING';
  end if;
  if v_original.status not in ('PENDING', 'ACCEPTED') then
    raise exception 'INVALID_TRANSITION';
  end if;
  if v_original.is_asap then raise exception 'ASAP_CANNOT_RESCHEDULE'; end if;
  if exists (select 1 from public.appointment_deliveries d
              where d.appointment_id = p_original_id
                and (d.status in ('EN_ROUTE', 'ARRIVED') or (d.status = 'ASSIGNED' and d.picked_up_at is not null))) then
    raise exception 'DELIVERY_IN_PROGRESS';
  end if;

  perform set_config('stryt.reschedule_source', p_original_id, true);
  update public.appointments
  set status = 'CANCELLED', cancelled_by = 'CUSTOMER',
      response_note = coalesce(response_note, 'Rescheduled')
  where id = p_original_id and status = v_original.status;
  get diagnostics v_changed = row_count;
  perform set_config('stryt.reschedule_source', coalesce(v_prior_reschedule, ''), true);
  if v_changed <> 1 then raise exception 'INVALID_TRANSITION'; end if;

  insert into public.appointments (
    target_type, target_id, target_owner_user_id, target_name, target_avatar,
    customer_user_id, customer_name, customer_avatar,
    scheduled_for, date_label, time_label, notes, photo_url,
    package_id, package_name, package_price,
    fulfillment_type, delivery_address_line, delivery_lat, delivery_lng,
    requested_delivery_window, party_size, rescheduled_from, target_package_key,
    payment_status, payment_method, payment_amount, payment_reference,
    delivery_fee, is_out_of_range, visit_plan_id
  ) values (
    v_original.target_type, v_original.target_id, v_original.target_owner_user_id,
    v_original.target_name, v_original.target_avatar,
    v_uid, v_original.customer_name, v_original.customer_avatar,
    p_scheduled_for, p_date_label, p_time_label,
    v_original.notes, v_original.photo_url,
    v_original.package_id, v_original.package_name, v_original.package_price,
    v_original.fulfillment_type, v_original.delivery_address_line,
    v_original.delivery_lat, v_original.delivery_lng,
    v_original.requested_delivery_window,
    coalesce(v_original.party_size, 1),
    p_original_id,
    v_original.target_package_key,
    v_original.payment_status,
    v_original.payment_method,
    v_original.payment_amount,
    v_original.payment_reference,
    v_original.delivery_fee,
    coalesce(v_original.is_out_of_range, false), v_original.visit_plan_id
  ) returning * into v_new;

  insert into public.appointment_items (appointment_id, catalog_item_id, item_name, unit_price, quantity)
  select v_new.id, catalog_item_id, item_name, unit_price, quantity
  from public.appointment_items
  where appointment_id = p_original_id;

  perform public.reserve_catalog_items(
    (select jsonb_agg(jsonb_build_object('catalog_item_id', i.catalog_item_id, 'quantity', i.quantity))
       from public.appointment_items i where i.appointment_id = v_new.id),
    v_original.target_type,
    v_original.target_id
  );

  update public.appointment_payment_quotes set appointment_id = v_new.id
    where appointment_id = p_original_id;

  return v_new;
end;
$function$;
revoke all on function public.reschedule_appointment(text, timestamptz, text, text, text, text, text, text, numeric) from public, anon;
grant execute on function public.reschedule_appointment(text, timestamptz, text, text, text, text, text, text, numeric) to authenticated, service_role;

create or replace function private.visit_plan_cancel_future(p_plan_id text, p_by text, p_note text)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
  v_pausing boolean;
begin
  select status = 'PAUSED' into v_pausing from public.visit_plans where id = p_plan_id;
  if not v_pausing then
    update public.appointments set visit_disposition = 'REPLACED'
     where visit_plan_id = p_plan_id and visit_disposition in ('PAUSED_PENDING', 'PAUSED_ACCEPTED')
       and status = 'CANCELLED' and scheduled_for > now();
  end if;
  perform set_config('stryt.visit_plan_bulk', 'on', true);
  update public.appointments
     set status = 'CANCELLED', cancelled_by = p_by,
         visit_disposition = case when v_pausing then 'PAUSED_' || status else 'REPLACED' end,
         response_note = case when v_pausing then response_note
                              else coalesce(nullif(left(trim(coalesce(p_note, '')), 1000), ''), response_note) end
   where visit_plan_id = p_plan_id and status in ('PENDING', 'ACCEPTED') and scheduled_for > now()
     and coalesce(payment_status, 'UNPAID') in ('UNPAID', 'REJECTED');
  get diagnostics v_count = row_count;
  perform set_config('stryt.visit_plan_bulk', 'off', true);
  return v_count;
end $$;
revoke all on function private.visit_plan_cancel_future(text, text, text) from public, anon, authenticated;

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
  v_suspended record;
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

    -- Reuse the original IDs, dates, price, move history and payment references.
    -- Restoring a cancelled row re-runs capacity, blocked-date and daily-limit checks.
    perform set_config('stryt.visit_plan_bulk', 'on', true);
    for v_suspended in
      select id, scheduled_for from public.appointments
       where visit_plan_id = v_plan.id and status = 'CANCELLED' and scheduled_for > now()
         and visit_disposition in ('PAUSED_ACCEPTED', 'PAUSED_PENDING')
       order by scheduled_for, id for update
    loop
      begin
        update public.appointments
           set status = case when visit_disposition = 'PAUSED_PENDING' then 'PENDING' else 'ACCEPTED' end,
               visit_disposition = null, cancelled_by = null
         where id = v_suspended.id;
      exception when raise_exception then
        if sqlerrm not like 'SLOT_BLOCKED%' and sqlerrm not like 'SLOT_FULL%'
           and sqlerrm not like 'You''ve reached the limit%' then raise; end if;
        update public.appointments set visit_disposition = null where id = v_suspended.id;
        v_reason := 'The visit on ' || to_char(v_suspended.scheduled_for at time zone 'Asia/Kolkata',
          'Dy, Mon FMDD "at" FMHH12:MI AM') || ' could not resume because the slot is unavailable.';
        perform private.visit_plan_notify(v_plan.customer_user_id, v_plan, 'Visit not booked',
          v_reason, false, 'Skipped', 'warning');
        perform private.visit_plan_notify(v_plan.target_owner_user_id, v_plan, 'Visit not booked',
          v_reason, true, 'Skipped', 'warning');
      end;
    end loop;
    perform set_config('stryt.visit_plan_bulk', 'off', true);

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
            where a.visit_plan_id = v_plan.id
              and a.visit_disposition is distinct from 'REPLACED'
              and (
                -- A manual skip or a reschedule source remains an exception for this occurrence.
                a.scheduled_for = v_at
                or (a.status in ('PENDING', 'ACCEPTED', 'COMPLETED')
                    and a.payment_status not in ('UNPAID', 'REJECTED')
                    and (a.scheduled_for at time zone 'Asia/Kolkata')::date = v_day)
              )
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
revoke all on function private.visit_plan_generate(text, integer) from public, anon, authenticated;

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

  update public.visit_plans
     set weekdays = v_days, visit_time = v_time, start_date = v_start, end_date = p_end_date,
         notes = nullif(left(trim(coalesce(p_notes, '')), 1000), ''),
         status = 'PENDING', paused_by = null, generated_through = null, responded_at = null, updated_at = now()
   where id = p_plan_id returning * into v_plan;

  perform private.visit_plan_cancel_future(p_plan_id, 'CUSTOMER', 'Plan changed');
  perform private.visit_plan_notify(v_plan.target_owner_user_id, v_plan, 'Regular visit change',
    coalesce(v_plan.customer_name, 'A customer') || ' now wants ' || lower(private.visit_plan_days_label(v_days))
      || ' at ' || private.visit_plan_time_label(v_time) || '. Accept or decline the change.',
    true, 'Pending', 'info');
  return v_plan;
end $$;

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
          || coalesce(' — ₹' || trim_scale(round(v_plan.price_per_visit, 2))::text || ' per visit', '') || '.',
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

revoke all on function public.visit_plan_respond(text, boolean, numeric, text) from public, anon;
revoke all on function public.visit_plan_update(text, integer[], text, date, text) from public, anon;
grant execute on function public.visit_plan_respond(text, boolean, numeric, text) to authenticated;
grant execute on function public.visit_plan_update(text, integer[], text, date, text) to authenticated;

-- Notify the seller on a customer move, while keeping automatic plan generation quiet.
drop trigger if exists trg_notify_appointment_created on public.appointments;
create trigger trg_notify_appointment_created after insert on public.appointments
  for each row when (new.visit_plan_id is null or new.rescheduled_from is not null)
  execute function public.notify_on_appointment_created();

notify pgrst, 'reload schema';
