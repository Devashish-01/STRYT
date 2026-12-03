-- Rollback for 20261203010000_restore_appointment_status_notifications.sql
-- Built verbatim from Production (gnswxlfmcwyhmzlfipql) pg_get_functiondef before apply.

CREATE OR REPLACE FUNCTION public.notify_on_appointment_status()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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

revoke all on function public.notify_on_appointment_status() from public, anon, authenticated;
