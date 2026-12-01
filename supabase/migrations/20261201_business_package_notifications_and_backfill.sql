-- ============================================================
-- Business Terminology — Trigger Notifications & Retail Backfill
-- ============================================================
-- Phase 0 verification query (run manually before committing in SQL editor):
--   select b.category_id, b.category_name, b.sub_category, b.package_key, count(*)
--   from public.businesses b
--   where b.deleted_at is null
--   group by 1, 2, 3, 4
--   order by 1, 2, 3, 4;

-- 1. Ensure category defaults exist (idempotent)
update public.categories c
set package_key = v.package_key
from (values
  ('c-retail', 'shop'), ('c-retail-kirana', 'shop'), ('c-retail-cloth', 'shop'),
  ('c-retail-mobile', 'shop'), ('c-retail-foot', 'shop'), ('c-retail-books', 'shop'),
  ('c-pets-shop', 'shop'), ('c-health-chem', 'pharmacy')
) as v(id, package_key)
where c.id = v.id
  and c.package_key is distinct from v.package_key;

-- 2. Backfill retail / pharmacy rows that were left null OR wrongly stamped with a
--    service package key ('salon','clinic','homeservice','professional','vet').
update public.businesses b
set package_key = c.package_key
from public.categories c
where b.category_id = c.id
  and c.package_key in ('shop', 'pharmacy', 'dining', 'takeaway')
  and (
    b.package_key is null
    or b.package_key in ('salon', 'clinic', 'homeservice', 'professional', 'vet')
  );

-- 3. Make appointment/order triggers package- & fulfillment-aware so retail and food
--    orders do not emit "New booking request" or "confirmed your appointment".
create or replace function public.notify_on_appointment_created()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_link text;
  v_orig_time text;
  v_is_order boolean;
  v_is_consult boolean;
  v_is_test boolean;
  v_is_dining boolean;
  v_service_fallback text;
  v_resched_title text;
  v_new_title text;
  v_resched_verb text;
begin
  v_link := case when new.target_type = 'PROVIDER'
                 then '/provider/' || new.target_id || '/manage/jobs'
                 else '/business/' || new.target_id || '/manage/appointments' end;

  v_is_order := (new.fulfillment_type = 'DELIVERY')
    or (coalesce(new.target_package_key, '') in ('shop', 'pharmacy', 'takeaway'));
  v_is_test := (not v_is_order) and coalesce(new.target_package_key, '') = 'diagnostics';
  v_is_consult := (not v_is_order) and coalesce(new.target_package_key, '') in ('clinic', 'vet', 'professional');
  v_is_dining := (not v_is_order) and coalesce(new.target_package_key, '') = 'dining';

  v_service_fallback := case
    when v_is_order then 'Order'
    when v_is_test then 'Test'
    when v_is_consult then 'Consultation'
    when v_is_dining then 'Reservation'
    else 'Appointment'
  end;

  v_resched_title := case
    when v_is_order then 'Order rescheduled'
    when v_is_test then 'Test rescheduled'
    when v_is_consult then 'Consultation rescheduled'
    when v_is_dining then 'Reservation rescheduled'
    else 'Booking rescheduled'
  end;

  v_new_title := case
    when v_is_order then 'New order received'
    when v_is_test then 'New test booking'
    when v_is_consult then 'New consultation request'
    when v_is_dining then 'New table reservation'
    else 'New booking request'
  end;

  v_resched_verb := case
    when v_is_order then 'moved their order to '
    when v_is_dining then 'moved their reservation to '
    else 'moved their booking to '
  end;

  if new.rescheduled_from is not null then
    select time_label into v_orig_time from public.appointments where id = new.rescheduled_from;

    if new.target_owner_user_id is not null then
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        new.target_owner_user_id,
        'APPOINTMENT',
        v_resched_title,
        coalesce(new.customer_name, 'A customer') || ' ' || v_resched_verb || coalesce(new.time_label, 'a new slot')
          || coalesce(' — ' || new.package_name, ''),
        v_link,
        jsonb_build_object(
          'appointmentId', new.id,
          'avatarUrl', new.customer_avatar,
          'actorName', new.customer_name,
          'scheduledFor', new.scheduled_for,
          'dateLabel', new.date_label,
          'timeLabel', new.time_label,
          'originalTimeLabel', v_orig_time,
          'serviceName', coalesce(new.package_name, v_service_fallback),
          'amount', new.package_price,
          'amountLabel', case when v_is_order then 'Total' else 'Fee' end,
          'partySize', new.party_size,
          'fulfillmentType', new.fulfillment_type,
          'statusPill', 'Rescheduled',
          'tone', 'info',
          'actions', jsonb_build_array('VIEW'),
          'targetType', new.target_type,
          'targetId', new.target_id,
          'targetPackageKey', new.target_package_key
        ),
        case when new.target_type = 'PROVIDER' then 'PROVIDER' else 'BUSINESS' end,
        new.target_id
      );
    end if;
    return new;
  end if;

  if new.is_walk_in then
    return new;
  end if;

  if new.target_owner_user_id is not null then
    insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
    values (
      new.target_owner_user_id,
      'APPOINTMENT',
      v_new_title,
      coalesce(new.customer_name, 'A customer') || ' requested ' || coalesce(new.time_label, 'a slot')
        || coalesce(' — ' || new.package_name, ''),
      v_link,
      jsonb_build_object(
        'appointmentId', new.id,
        'avatarUrl', new.customer_avatar,
        'actorName', new.customer_name,
        'scheduledFor', new.scheduled_for,
        'dateLabel', new.date_label,
        'timeLabel', new.time_label,
        'serviceName', coalesce(new.package_name, v_service_fallback),
        'amount', new.package_price,
        'amountLabel', case when v_is_order then 'Total' else 'Fee' end,
        'partySize', new.party_size,
        'fulfillmentType', new.fulfillment_type,
        'statusPill', 'Pending',
        'tone', 'info',
        'actions', jsonb_build_array('ACCEPT', 'DECLINE'),
        'targetType', new.target_type,
        'targetId', new.target_id,
        'targetPackageKey', new.target_package_key
      ),
      case when new.target_type = 'PROVIDER' then 'PROVIDER' else 'BUSINESS' end,
      new.target_id
    );
  end if;

  return new;
end
$function$;

create or replace function public.notify_on_appointment_status()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_is_order boolean;
  v_is_consult boolean;
  v_is_test boolean;
  v_is_dining boolean;
  v_confirmed_title text;
  v_service_fallback text;
  v_slot_fallback text;
begin
  v_is_order := (new.fulfillment_type = 'DELIVERY')
    or (coalesce(new.target_package_key, '') in ('shop', 'pharmacy', 'takeaway'));
  v_is_test := (not v_is_order) and coalesce(new.target_package_key, '') = 'diagnostics';
  v_is_consult := (not v_is_order) and coalesce(new.target_package_key, '') in ('clinic', 'vet', 'professional');
  v_is_dining := (not v_is_order) and coalesce(new.target_package_key, '') = 'dining';

  v_confirmed_title := case
    when v_is_order then 'Order confirmed ✓'
    when v_is_test then 'Test confirmed ✓'
    when v_is_consult then 'Consultation confirmed ✓'
    when v_is_dining then 'Table reservation confirmed ✓'
    else 'Booking confirmed ✓'
  end;

  v_service_fallback := case
    when v_is_order then 'Order'
    when v_is_test then 'Test'
    when v_is_consult then 'Consultation'
    when v_is_dining then 'Reservation'
    else 'Appointment'
  end;

  v_slot_fallback := case
    when v_is_order then 'order'
    when v_is_test then 'test'
    when v_is_consult then 'consultation'
    when v_is_dining then 'reservation'
    else 'appointment'
  end;

  if new.status is distinct from old.status then
    if new.status = 'ACCEPTED' then
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        new.customer_user_id,
        'APPOINTMENT',
        v_confirmed_title,
        coalesce(new.target_name, 'The shop') || ' confirmed your ' || coalesce(new.time_label, v_slot_fallback)
          || case when new.fulfillment_type = 'DELIVERY' and nullif(trim(coalesce(new.delivery_eta_text, '')), '') is not null
                  then ' — arriving in ' || new.delivery_eta_text
                  else '' end
          || '.',
        '/appointments',
        jsonb_build_object(
          'appointmentId', new.id,
          'avatarUrl', new.target_avatar,
          'actorName', new.target_name,
          'scheduledFor', new.scheduled_for,
          'dateLabel', new.date_label,
          'timeLabel', new.time_label,
          'serviceName', coalesce(new.package_name, v_service_fallback),
          'amount', new.package_price,
          'amountLabel', case when v_is_order then 'Total' else 'Fee' end,
          'partySize', new.party_size,
          'fulfillmentType', new.fulfillment_type,
          'statusPill', 'Confirmed',
          'tone', 'success',
          'actions', jsonb_build_array('CALENDAR', 'RESCHEDULE'),
          'targetType', new.target_type,
          'targetId', new.target_id,
          'targetPackageKey', new.target_package_key
        ),
        'USER',
        new.customer_user_id
      );
    end if;
  end if;
  return new;
end
$function$;

revoke all on function public.notify_on_appointment_status() from public, anon;
revoke all on function public.notify_on_appointment_created() from public, anon;
