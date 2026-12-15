-- Rollback for 20261215100000_service_walkin_payment_and_claim_idempotency.sql.
-- Restores the 6-arg appointment_create_walk_in_payment, 4-arg appointment_claim_payment,
-- and pre-20261215100000 triggers/functions.

drop index if exists public.appointments_customer_client_claim_uidx;
alter table public.appointments drop column if exists client_claim_id;
drop function if exists private.business_supports_walkin_service(text);

drop function if exists public.appointment_create_walk_in_payment(text, text, numeric, text, text, jsonb, text, uuid);

create or replace function public.appointment_create_walk_in_payment(
  p_target_id text,
  p_package_name text,
  p_package_price numeric,
  p_method text,
  p_reference text default null,
  p_items jsonb default null
)
returns public.appointments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
  v_owner text;
  v_target_name text;
  v_target_avatar text;
  v_customer_name text;
  v_customer_avatar text;
  v_appointment public.appointments%rowtype;
  v_items jsonb := p_items;
  v_name text := left(trim(coalesce(p_package_name, '')), 200);
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_method not in ('UPI', 'CASH') then raise exception 'INVALID_METHOD'; end if;
  if p_package_price is null or p_package_price <= 0 then raise exception 'INVALID_AMOUNT'; end if;
  if nullif(v_name, '') is null then raise exception 'PACKAGE_NAME_REQUIRED'; end if;

  select b.owner_user_id, b.name, b.cover_image
    into v_owner, v_target_name, v_target_avatar
    from public.businesses b where b.id = p_target_id;
  if v_owner is null then raise exception 'TARGET_NOT_FOUND'; end if;
  if v_owner = v_uid then raise exception 'OWNER_CANNOT_SELF_PAY'; end if;

  if v_items is not null and jsonb_array_length(v_items) > 0 and not private.business_supports_commerce(p_target_id) then
    raise exception 'PICKUP_NOT_OFFERED';
  end if;

  select coalesce(nullif(trim(u.name), ''), 'Customer'), u.avatar
    into v_customer_name, v_customer_avatar
    from public.users u where u.id = v_uid;
  if not found then raise exception 'PROFILE_NOT_FOUND'; end if;

  if v_items is not null and jsonb_array_length(v_items) > 0 then
    select left(string_agg(coalesce(nullif(trim(e.elem->>'item_name'), ''), 'Item') || ' x' || (e.elem->>'quantity'), ', ' order by e.ord), 200)
      into v_name
      from jsonb_array_elements(v_items) with ordinality as e(elem, ord)
     where coalesce((e.elem->>'quantity')::int, 0) > 0;
    v_name := coalesce(v_name, left(trim(p_package_name), 200));
  end if;

  insert into public.appointments (
    target_type, target_id, target_owner_user_id, target_name, target_avatar,
    customer_user_id, customer_name, customer_avatar,
    scheduled_for, date_label, time_label,
    package_id, package_name, package_price, status, is_walk_in,
    payment_method, payment_status, payment_amount, payment_reference
  ) values (
    'BUSINESS', p_target_id, v_owner, v_target_name, v_target_avatar,
    v_uid, v_customer_name, v_customer_avatar,
    now(), 'Today', 'Walk-in',
    'walkin_cart', v_name, p_package_price, 'ACCEPTED', false,
    p_method, 'PENDING_CONFIRM', p_package_price,
    nullif(left(trim(coalesce(p_reference, '')), 200), '')
  ) returning * into v_appointment;

  if v_items is not null and jsonb_array_length(v_items) > 0 then
    insert into public.appointment_items (appointment_id, catalog_item_id, item_name, unit_price, quantity)
    select v_appointment.id, x.catalog_item_id, coalesce(x.item_name, 'Item'), coalesce(x.unit_price, 0), x.quantity
      from jsonb_to_recordset(v_items) as x(catalog_item_id text, item_name text, unit_price numeric, quantity int)
     where coalesce(x.quantity, 0) > 0;

    perform public.reserve_catalog_items(v_items);
  end if;

  return v_appointment;
end;
$$;

revoke all on function public.appointment_create_walk_in_payment(text, text, numeric, text, text, jsonb) from public, anon;
grant execute on function public.appointment_create_walk_in_payment(text, text, numeric, text, text, jsonb) to authenticated;

drop function if exists public.appointment_claim_payment(text, text, numeric, text, uuid);

create or replace function public.appointment_claim_payment(
  p_id text,
  p_method text,
  p_amount numeric default null,
  p_reference text default null
)
returns public.appointments
language plpgsql
security definer
set search_path = public
as $$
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

  v_total := case
    when v_appointment.package_price is null then p_amount
    else v_appointment.package_price + coalesce(v_appointment.delivery_fee, 0)
  end;
  if v_total is null or v_total <= 0 then raise exception 'INVALID_AMOUNT'; end if;
  v_amount := v_total;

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
end;
$$;

revoke all on function public.appointment_claim_payment(text, text, numeric, text) from public, anon;
grant execute on function public.appointment_claim_payment(text, text, numeric, text) to authenticated;

create or replace function public.appointment_reject_payment(p_id text)
returns public.appointments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
  v_appointment public.appointments%rowtype;
  v_allowed boolean;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_appointment from public.appointments where id = p_id for update;
  if not found then raise exception 'APPOINTMENT_NOT_FOUND'; end if;

  v_allowed := v_appointment.target_owner_user_id = v_uid
    or (v_appointment.target_type = 'BUSINESS'
        and public.has_business_scope(v_appointment.target_id, v_uid, 'appointments'));
  if not v_allowed then raise exception 'NOT_TARGET_MANAGER'; end if;
  if v_appointment.payment_status <> 'PENDING_CONFIRM' then raise exception 'INVALID_TRANSITION'; end if;

  update public.appointments set payment_status = 'REJECTED'
  where id = p_id and payment_status = 'PENDING_CONFIRM'
  returning * into v_appointment;
  if not found then raise exception 'INVALID_TRANSITION'; end if;
  return v_appointment;
end;
$$;

revoke all on function public.appointment_reject_payment(text) from public, anon;
grant execute on function public.appointment_reject_payment(text) to authenticated;
