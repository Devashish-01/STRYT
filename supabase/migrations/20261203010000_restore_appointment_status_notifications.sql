-- ============================================================
-- 20261203010000 — Restore appointment decline/cancel/no-show/payment
-- notifications in notify_on_appointment_status()
--
-- 20261201_business_package_notifications_and_backfill.sql replaced
-- public.notify_on_appointment_status() with only the ACCEPTED branch,
-- dropping REJECTED, NO_SHOW, CANCELLED, and payment_status branches
-- and tagging the customer notification as entity_type='USER' instead
-- of 'CUSTOMER'. This restores the full 20261005 trigger logic while
-- preserving 20261201 package-aware ACCEPTED wording and metadata.
-- ============================================================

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
        'CUSTOMER',
        new.customer_user_id
      );
    elsif new.status = 'REJECTED' then
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        new.customer_user_id,
        'APPOINTMENT',
        case when v_is_order then 'Order declined' else 'Booking declined' end,
        coalesce(new.target_name, 'The shop') || ' couldn''t take your ' || coalesce(new.time_label, v_slot_fallback)
          || case when nullif(trim(coalesce(new.response_note, '')), '') is not null then ': ' || new.response_note else '. Try another slot.' end,
        '/appointments',
        jsonb_build_object(
          'appointmentId', new.id,
          'avatarUrl', new.target_avatar,
          'actorName', new.target_name,
          'scheduledFor', new.scheduled_for,
          'dateLabel', new.date_label,
          'timeLabel', new.time_label,
          'serviceName', coalesce(new.package_name, v_service_fallback),
          'statusPill', 'Declined',
          'tone', 'danger',
          'reason', new.response_note,
          'targetType', new.target_type,
          'targetId', new.target_id,
          'targetPackageKey', new.target_package_key
        ),
        'CUSTOMER',
        new.customer_user_id
      );
    elsif new.status = 'NO_SHOW' then
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        new.customer_user_id,
        'APPOINTMENT',
        'Marked as no-show',
        coalesce(new.target_name, 'The shop') || ' marked you as a no-show for your ' || coalesce(new.time_label, v_slot_fallback) || '.',
        '/appointments',
        jsonb_build_object(
          'appointmentId', new.id,
          'avatarUrl', new.target_avatar,
          'actorName', new.target_name,
          'scheduledFor', new.scheduled_for,
          'dateLabel', new.date_label,
          'timeLabel', new.time_label,
          'serviceName', coalesce(new.package_name, v_service_fallback),
          'statusPill', 'No-show',
          'tone', 'warning',
          'targetType', new.target_type,
          'targetId', new.target_id,
          'targetPackageKey', new.target_package_key
        ),
        'CUSTOMER',
        new.customer_user_id
      );
    elsif new.status = 'CANCELLED' and new.cancelled_by = 'SYSTEM' then
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        new.customer_user_id,
        'APPOINTMENT',
        'Booking auto-cancelled',
        coalesce(new.target_name, 'The shop')
          || case when nullif(trim(coalesce(new.response_note, '')), '') is not null and new.response_note !~* 'respond'
                  then ' couldn''t complete your ' || coalesce(new.time_label, v_slot_fallback) || ': ' || new.response_note
                  else ' didn''t respond in time, so your ' || coalesce(new.time_label, v_slot_fallback) || ' was auto-cancelled.' end,
        '/appointments',
        jsonb_build_object(
          'appointmentId', new.id,
          'avatarUrl', new.target_avatar,
          'actorName', new.target_name,
          'scheduledFor', new.scheduled_for,
          'dateLabel', new.date_label,
          'timeLabel', new.time_label,
          'serviceName', coalesce(new.package_name, v_service_fallback),
          'statusPill', 'Cancelled',
          'tone', 'danger',
          'targetType', new.target_type,
          'targetId', new.target_id,
          'targetPackageKey', new.target_package_key
        ),
        'CUSTOMER',
        new.customer_user_id
      );
    elsif new.status = 'CANCELLED' and coalesce(new.cancelled_by, '') <> 'CUSTOMER' then
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        new.customer_user_id,
        'APPOINTMENT',
        'Booking cancelled',
        coalesce(new.target_name, 'The shop') || ' cancelled your ' || coalesce(new.time_label, v_slot_fallback)
          || case when nullif(trim(coalesce(new.response_note, '')), '') is not null then ': ' || new.response_note else '.' end,
        '/appointments',
        jsonb_build_object(
          'appointmentId', new.id,
          'avatarUrl', new.target_avatar,
          'actorName', new.target_name,
          'scheduledFor', new.scheduled_for,
          'dateLabel', new.date_label,
          'timeLabel', new.time_label,
          'serviceName', coalesce(new.package_name, v_service_fallback),
          'statusPill', 'Cancelled',
          'tone', 'danger',
          'reason', new.response_note,
          'targetType', new.target_type,
          'targetId', new.target_id,
          'targetPackageKey', new.target_package_key
        ),
        'CUSTOMER',
        new.customer_user_id
      );
    elsif new.status = 'CANCELLED' and new.cancelled_by = 'CUSTOMER' and new.target_owner_user_id is not null then
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        new.target_owner_user_id,
        'APPOINTMENT',
        'Booking cancelled by customer',
        coalesce(new.customer_name, 'A customer') || ' cancelled their ' || coalesce(new.time_label, v_slot_fallback) || '.',
        case when new.target_type = 'PROVIDER'
             then '/provider/' || new.target_id || '/manage/jobs'
             else '/business/' || new.target_id || '/manage/appointments' end,
        jsonb_build_object(
          'appointmentId', new.id,
          'avatarUrl', new.customer_avatar,
          'actorName', new.customer_name,
          'scheduledFor', new.scheduled_for,
          'dateLabel', new.date_label,
          'timeLabel', new.time_label,
          'serviceName', coalesce(new.package_name, v_service_fallback),
          'statusPill', 'Cancelled',
          'tone', 'neutral',
          'targetType', new.target_type,
          'targetId', new.target_id,
          'targetPackageKey', new.target_package_key
        ),
        new.target_type,
        new.target_id
      );
    end if;
  end if;

  if new.payment_status is distinct from old.payment_status then
    if new.payment_status = 'PAID' then
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        new.customer_user_id,
        'APPOINTMENT',
        'Payment confirmed ✓',
        coalesce(new.target_name, 'The shop') || ' confirmed your payment.',
        '/appointments',
        jsonb_build_object(
          'appointmentId', new.id,
          'avatarUrl', new.target_avatar,
          'actorName', new.target_name,
          'amount', new.payment_amount,
          'amountLabel', 'Paid',
          'statusPill', 'Paid',
          'tone', 'success',
          'targetType', new.target_type,
          'targetId', new.target_id
        ),
        'CUSTOMER',
        new.customer_user_id
      );
    elsif new.payment_status = 'PENDING_CONFIRM' and new.target_owner_user_id is not null then
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        new.target_owner_user_id,
        'APPOINTMENT',
        'Payment claim to verify',
        coalesce(new.customer_name, 'A customer') || ' says they paid'
          || coalesce(' ₹' || new.payment_amount::text, '') || ' — confirm or reject in your console.',
        case when new.target_type = 'PROVIDER'
             then '/provider/' || new.target_id || '/manage/jobs'
             else '/business/' || new.target_id || '/manage/appointments' end,
        jsonb_build_object(
          'appointmentId', new.id,
          'avatarUrl', new.customer_avatar,
          'actorName', new.customer_name,
          'amount', new.payment_amount,
          'amountLabel', 'Claimed',
          'statusPill', 'Verify',
          'tone', 'warning',
          'targetType', new.target_type,
          'targetId', new.target_id
        ),
        new.target_type,
        new.target_id
      );
    elsif new.payment_status = 'REJECTED' then
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        new.customer_user_id,
        'APPOINTMENT',
        'Payment not verified',
        coalesce(new.target_name, 'The shop') || ' couldn''t verify your payment. Please retry.',
        '/appointments',
        jsonb_build_object(
          'appointmentId', new.id,
          'avatarUrl', new.target_avatar,
          'actorName', new.target_name,
          'statusPill', 'Rejected',
          'tone', 'danger',
          'targetType', new.target_type,
          'targetId', new.target_id
        ),
        'CUSTOMER',
        new.customer_user_id
      );
    end if;
  end if;

  return new;
end
$function$;

revoke all on function public.notify_on_appointment_status() from public, anon, authenticated;
