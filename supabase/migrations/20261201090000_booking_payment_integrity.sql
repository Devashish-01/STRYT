begin;

-- The revealed amount is pinned until a claim is recorded. An external UPI
-- transfer may outlive the sheet and cannot be recalled when shop terms change.
create table public.appointment_payment_quotes (
  appointment_id text primary key references public.appointments(id) on delete cascade,
  amount numeric not null check (amount > 0)
);
alter table public.appointment_payment_quotes enable row level security;
revoke all on table public.appointment_payment_quotes from public, anon, authenticated;

create or replace function public.quote_appointment_payment(p_id text)
returns numeric
language plpgsql security definer set search_path = public as $$
declare
  v_uid text := auth.uid()::text;
  v_apt public.appointments%rowtype;
  v_total numeric;
  v_amount numeric;
  v_pct numeric;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_apt from public.appointments where id = p_id for update;
  if not found or v_apt.customer_user_id is distinct from v_uid or v_apt.is_walk_in then
    raise exception 'NOT_CUSTOMER';
  end if;
  if v_apt.status not in ('PENDING', 'ACCEPTED', 'COMPLETED')
     or v_apt.payment_status not in ('UNPAID', 'REJECTED') then
    raise exception 'PAYMENT_NOT_AVAILABLE';
  end if;
  select amount into v_amount from public.appointment_payment_quotes where appointment_id = p_id;
  if found then return v_amount; end if;
  if v_apt.package_price is null then return null; end if;
  v_total := round(v_apt.package_price + coalesce(v_apt.delivery_fee, 0), 2);
  if v_total <= 0 then raise exception 'INVALID_AMOUNT'; end if;
  if v_apt.target_type = 'BUSINESS' then
    select deposit_percent into v_pct from public.businesses where id = v_apt.target_id;
  end if;
  v_amount := case when v_pct between 1 and 99 and round(v_total * v_pct / 100) between 1 and v_total
    then round(v_total * v_pct / 100) else v_total end;
  insert into public.appointment_payment_quotes(appointment_id, amount) values (p_id, v_amount);
  return v_amount;
end $$;
revoke all on function public.quote_appointment_payment(text) from public, anon, authenticated;
grant execute on function public.quote_appointment_payment(text) to authenticated;

-- Reuse existing authorization, notifications and transitions inside one
-- transaction. If the second operation fails, the first write rolls back.
create or replace function public.complete_merchant_order_action(p_id text, p_action text, p_eta_text text)
returns public.appointments
language plpgsql security definer set search_path = public as $$
declare
  v_uid text := auth.uid()::text;
  v_apt public.appointments%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_action is null or p_action not in ('ACCEPT_AND_PACK', 'CONFIRM_AND_ACCEPT') then
    raise exception 'INVALID_ORDER_ACTION';
  end if;
  select * into v_apt from public.appointments where id = p_id for update;
  if not found or v_apt.target_type <> 'BUSINESS'
     or not coalesce(public.has_business_scope(v_apt.target_id, v_uid, 'appointments'), false) then
    raise exception 'NOT_TARGET_MANAGER';
  end if;
  if v_apt.status not in ('PENDING', 'ACCEPTED') then raise exception 'INVALID_TRANSITION'; end if;
  if p_action = 'CONFIRM_AND_ACCEPT' and v_apt.payment_status is distinct from 'PAID' then
    perform public.appointment_confirm_payment(p_id);
  end if;
  if v_apt.status = 'PENDING' then
    if v_apt.fulfillment_type = 'DELIVERY' then
      if nullif(btrim(p_eta_text), '') is null then raise exception 'DELIVERY_ETA_REQUIRED'; end if;
      perform public.appointment_accept_with_eta(p_id, p_eta_text);
    else
      perform public.appointment_transition(p_id, 'ACCEPTED', null);
    end if;
  end if;
  if p_action = 'ACCEPT_AND_PACK' and public.mark_order_ready(p_id) is distinct from true then
    raise exception 'ORDER_NOT_PACKED';
  end if;
  select * into v_apt from public.appointments where id = p_id;
  return v_apt;
end $$;
revoke all on function public.complete_merchant_order_action(text, text, text) from public, anon, authenticated;
grant execute on function public.complete_merchant_order_action(text, text, text) to authenticated;

-- Keep the old named arguments for installed clients. Their mutable values are ignored.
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

  update public.appointments
  set status = 'CANCELLED', cancelled_by = 'CUSTOMER',
      response_note = coalesce(response_note, 'Rescheduled')
  where id = p_original_id and status = v_original.status;
  get diagnostics v_changed = row_count;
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

create or replace function public.appointment_claim_payment(
  p_id text, p_method text, p_amount numeric default null::numeric, p_reference text default null::text
)
returns appointments
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid text := auth.uid()::text;
  v_appointment public.appointments%rowtype;
  v_total numeric;
  v_amount numeric;
  v_quoted numeric;
  v_deposit_pct integer;
  v_deposit_min numeric;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_method not in ('UPI', 'CASH') then raise exception 'INVALID_METHOD'; end if;

  select * into v_appointment from public.appointments where id = p_id for update;
  if not found then raise exception 'APPOINTMENT_NOT_FOUND'; end if;
  if v_appointment.customer_user_id is distinct from v_uid or v_appointment.is_walk_in then
    raise exception 'NOT_CUSTOMER';
  end if;
  if v_appointment.status not in ('PENDING', 'ACCEPTED', 'COMPLETED') then
    raise exception 'INVALID_TRANSITION';
  end if;
  if v_appointment.payment_status not in ('UNPAID', 'REJECTED') then
    raise exception 'PAYMENT_ALREADY_CLAIMED';
  end if;

  -- What the order is worth: goods plus the delivery fee snapshotted on it. A booking with no price lets the customer
  -- name the amount, as before.
  v_total := case
    when v_appointment.package_price is null then p_amount
    else v_appointment.package_price + coalesce(v_appointment.delivery_fee, 0)
  end;
  if v_total is null or v_total <= 0 then raise exception 'INVALID_AMOUNT'; end if;
  v_amount := v_total;

  -- A part payment is only honoured when the shop actually takes a deposit and the amount is at least that deposit;
  -- otherwise the claim is for the full total, exactly as before.
  if v_appointment.target_type = 'BUSINESS' and p_amount is not null and p_amount > 0 and p_amount < v_total then
    select b.deposit_percent into v_deposit_pct from public.businesses b where b.id = v_appointment.target_id;
    if v_deposit_pct between 1 and 99 then
      v_deposit_min := round(v_total * v_deposit_pct / 100.0);
      if p_amount >= v_deposit_min then v_amount := p_amount; end if;
    end if;
  end if;

  select amount into v_quoted from public.appointment_payment_quotes where appointment_id = p_id;
  if found then
    if p_amount is distinct from v_quoted then raise exception 'PAYMENT_QUOTE_MISMATCH'; end if;
    v_amount := v_quoted;
  end if;

  update public.appointments
  set payment_method = p_method,
      payment_status = 'PENDING_CONFIRM',
      payment_amount = v_amount,
      payment_reference = nullif(left(trim(coalesce(p_reference, '')), 200), '')
  where id = p_id and payment_status in ('UNPAID', 'REJECTED')
  returning * into v_appointment;
  if not found then raise exception 'PAYMENT_ALREADY_CLAIMED'; end if;
  delete from public.appointment_payment_quotes where appointment_id = p_id;
  return v_appointment;
end
$function$;

revoke all on function public.appointment_claim_payment(text, text, numeric, text) from public, anon;
grant execute on function public.appointment_claim_payment(text, text, numeric, text) to authenticated;

commit;
