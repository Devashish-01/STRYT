-- The existing appointment notification triggers handle seller creation and
-- reschedule, customer acceptance/rejection, cancellation of the other side,
-- and payments. Add only the missing recipients at those lifecycle edges.
create or replace function private.notify_appointment_receipts()
returns trigger language plpgsql security definer set search_path = public
as $$
declare
  v_actor text := auth.uid()::text;
  v_customer_receipt boolean := false;
  v_seller_receipt boolean := false;
  v_status_label text;
  v_title text;
  v_body text;
  v_item text;
  v_target_link text;
  v_metadata jsonb;
begin
  if coalesce(new.is_walk_in, false) or new.customer_user_id is null
    or new.customer_user_id is not distinct from new.target_owner_user_id
    or current_setting('stryt.reschedule_source', true) = new.id then
    return new;
  end if;

  v_item := case
    when new.fulfillment_type = 'DELIVERY'
      or new.target_package_key in ('shop', 'pharmacy', 'takeaway') then 'Order'
    when new.target_package_key = 'dining' then 'Reservation'
    else 'Booking'
  end;
  v_target_link := case when new.target_type = 'PROVIDER'
    then '/provider/' || new.target_id || '/manage/jobs'
    else '/business/' || new.target_id || '/manage/appointments' end;

  if tg_op = 'INSERT' then
    if new.status not in ('PENDING', 'ACCEPTED') then return new; end if;
    v_customer_receipt := true;
    v_status_label := case when new.rescheduled_from is not null then 'Rescheduled'
                          when new.status = 'ACCEPTED' then 'Confirmed'
                          else 'Submitted' end;
    v_body := case when new.rescheduled_from is not null then 'Your new time is saved.'
                  when new.status = 'ACCEPTED' then 'Your ' || lower(v_item) || ' is confirmed.'
                  else 'Your ' || lower(v_item) || ' was sent. We’ll let you know when the seller responds.' end;
  elsif new.status is distinct from old.status then
    case new.status
      when 'ACCEPTED' then
        v_seller_receipt := true;
        v_status_label := 'Confirmed';
      when 'REJECTED' then
        v_seller_receipt := true;
        v_status_label := 'Declined';
      when 'CANCELLED' then
        v_customer_receipt := new.cancelled_by = 'CUSTOMER';
        v_seller_receipt := new.cancelled_by is distinct from 'CUSTOMER';
        v_status_label := 'Cancelled';
      when 'COMPLETED' then
        -- The delivery lifecycle separately sends the customer's delivery receipt.
        v_customer_receipt := not (
          new.fulfillment_type is not distinct from 'DELIVERY' and exists (
            select 1 from public.appointment_deliveries d
            where d.appointment_id = new.id and d.status = 'DELIVERED'
          )
        );
        v_seller_receipt := true;
        v_status_label := 'Completed';
      else return new;
    end case;
    v_body := 'Your ' || lower(v_item) || ' was ' || lower(v_status_label) || '.';
  else
    return new;
  end if;

  v_title := v_item || ' ' || lower(v_status_label);
  v_metadata := jsonb_build_object(
    'appointmentId', new.id, 'targetType', new.target_type, 'targetId', new.target_id,
    'targetPackageKey', new.target_package_key, 'serviceName', coalesce(new.package_name, v_item),
    'scheduledFor', new.scheduled_for, 'dateLabel', new.date_label, 'timeLabel', new.time_label,
    'fulfillmentType', new.fulfillment_type, 'statusPill', v_status_label,
    'tone', case when v_status_label in ('Cancelled', 'Declined') then 'neutral'
                 when v_status_label in ('Completed', 'Confirmed') then 'success' else 'info' end
  );

  if v_customer_receipt then
    insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
    values (new.customer_user_id, 'APPOINTMENT', v_title, v_body, '/appointments',
      v_metadata || jsonb_build_object('avatarUrl', new.target_avatar, 'actorName', new.target_name),
      'CUSTOMER', new.customer_user_id);
  end if;

  if v_seller_receipt and new.target_owner_user_id is not null then
    if v_actor is distinct from new.target_owner_user_id then
      -- This owner row uses the existing appointments-scope fan-out.
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (new.target_owner_user_id, 'APPOINTMENT', v_title, v_title || '.', v_target_link,
        v_metadata, new.target_type, new.target_id);
    elsif new.target_type = 'BUSINESS' then
      -- When the owner made the change, address teammates directly so the
      -- owner does not get a second copy of the action they just performed.
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      select distinct s.grantee_user_id, 'APPOINTMENT', v_title, v_title || '.', v_target_link,
        v_metadata, 'BUSINESS', new.target_id
      from public.business_access_sessions s
      where s.business_id = new.target_id and s.status = 'ACTIVE'
        and (s.expires_at is null or s.expires_at > now())
        and (s.access_level = 'FULL' or 'appointments' = any(s.scopes))
        and private.business_session_available(s.source, s.terminal_auth_session_id, s.grantee_user_id)
        and s.grantee_user_id not in (v_actor, new.customer_user_id);
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.notify_appointment_receipts() from public, anon, authenticated;

drop trigger if exists trg_notify_appointment_receipts on public.appointments;
create trigger trg_notify_appointment_receipts after insert or update of status
on public.appointments for each row execute function private.notify_appointment_receipts();

-- Rescheduling cancels the original row as part of the atomic replacement.
-- Suppress that internal cancellation only while reschedule issues its update.
drop trigger if exists trg_notify_appointment_status on public.appointments;
create trigger trg_notify_appointment_status after update on public.appointments
for each row when (new.id is distinct from current_setting('stryt.reschedule_source', true))
execute function public.notify_on_appointment_status();

create or replace function public.reschedule_appointment(
  p_original_id text, p_scheduled_for timestamp with time zone, p_date_label text, p_time_label text,
  p_notes text default null::text, p_photo_url text default null::text, p_package_id text default null::text,
  p_package_name text default null::text, p_package_price numeric default null::numeric
)
returns appointments
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_prior_reschedule text := current_setting('stryt.reschedule_source', true);
  v_uid text := auth.uid()::text;
  v_original public.appointments%rowtype;
  v_new public.appointments%rowtype;
  v_changed integer;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_scheduled_for is null or p_scheduled_for <= now() then raise exception 'INVALID_APPOINTMENT_TIME'; end if;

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
    delivery_fee, is_out_of_range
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
    coalesce(v_original.is_out_of_range, false)
  ) returning * into v_new;

  insert into public.appointment_items (appointment_id, catalog_item_id, item_name, unit_price, quantity)
  select v_new.id, catalog_item_id, item_name, unit_price, quantity
  from public.appointment_items
  where appointment_id = p_original_id;

  perform public.reserve_catalog_items(
    (select jsonb_agg(jsonb_build_object('catalog_item_id', i.catalog_item_id, 'quantity', i.quantity))
       from public.appointment_items i where i.appointment_id = v_new.id)
  );

  update public.appointment_payment_quotes set appointment_id = v_new.id
    where appointment_id = p_original_id;

  return v_new;
end
$function$;

revoke all on function public.reschedule_appointment(text, timestamptz, text, text, text, text, text, text, numeric) from public, anon;
grant execute on function public.reschedule_appointment(text, timestamptz, text, text, text, text, text, text, numeric) to authenticated;
