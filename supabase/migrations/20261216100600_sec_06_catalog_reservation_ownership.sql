-- SEC-06: Enforce catalog item ownership, bounds, and target verification across all booking & reservation paths.
-- Fixes reserve_catalog_items() blindly decrementing any catalog item by ID, appointment_create() skipping
-- validation for PROVIDER bookings and non-delivery p_package_id bookings, and tg_restock_on_order_end().

drop function if exists public.reserve_catalog_item(text);
drop function if exists public.reserve_catalog_items(jsonb);

create or replace function public.reserve_catalog_items(
  p_items jsonb,
  p_target_type text,
  p_target_id text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_item record;
  v_row public.catalog_items%rowtype;
begin
  if p_items is null then return; end if;
  if p_target_type not in ('BUSINESS', 'PROVIDER') or nullif(trim(coalesce(p_target_id, '')), '') is null then
    raise exception 'INVALID_TARGET';
  end if;

  for v_item in
    select * from jsonb_to_recordset(p_items) as x(catalog_item_id text, quantity int)
  loop
    if v_item.catalog_item_id is null or coalesce(v_item.quantity, 0) <= 0 then
      continue;
    end if;
    if v_item.quantity > 99 then
      raise exception 'INVALID_QUANTITY';
    end if;

    select * into v_row
      from public.catalog_items ci
     where ci.id::text = v_item.catalog_item_id
       and (
         (p_target_type = 'BUSINESS' and ci.business_id = p_target_id and ci.provider_id is null)
         or (p_target_type = 'PROVIDER' and ci.provider_id = p_target_id and ci.business_id is null)
       )
     for update;

    if not found then
      if v_item.catalog_item_id not in ('cart', 'walkin_cart', 'walkin_service')
         and exists (select 1 from public.catalog_items ci2 where ci2.id::text = v_item.catalog_item_id) then
        raise exception 'ITEM_NOT_FOUND';
      end if;
      continue;
    end if;

    if v_row.inventory_type is distinct from 'FINITE' then
      continue;
    end if;

    if coalesce(v_row.quantity, 0) < v_item.quantity then
      raise exception 'INSUFFICIENT_STOCK: %', v_row.name;
    end if;

    update public.catalog_items
       set quantity = v_row.quantity - v_item.quantity,
           stock_status = case when v_row.quantity - v_item.quantity <= 0 then 'OUT_OF_STOCK'::public.stock_status else stock_status end
     where id = v_row.id;
  end loop;
end;
$$;
revoke all on function public.reserve_catalog_items(jsonb, text, text) from public, anon, authenticated;
grant execute on function public.reserve_catalog_items(jsonb, text, text) to service_role;

-- Update tg_restock_on_order_end so cancellation can only restock items belonging to that appointment's target.
create or replace function public.tg_restock_on_order_end()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare r record;
begin
  for r in select ai.catalog_item_id, ai.quantity from public.appointment_items ai where ai.appointment_id = new.id loop
    update public.catalog_items ci
       set quantity = coalesce(ci.quantity, 0) + r.quantity,
           stock_status = case when coalesce(ci.quantity, 0) <= 0 and ci.stock_status = 'OUT_OF_STOCK' then 'IN_STOCK'::public.stock_status else ci.stock_status end
     where ci.id::text = r.catalog_item_id
       and ci.inventory_type = 'FINITE'
       and (
         (new.target_type = 'BUSINESS' and ci.business_id = new.target_id and ci.provider_id is null)
         or (new.target_type = 'PROVIDER' and ci.provider_id = new.target_id and ci.business_id is null)
       );
  end loop;
  return new;
end;
$$;
revoke all on function public.tg_restock_on_order_end() from public, anon, authenticated;

-- Update appointment_create to normalize p_package_id into v_items early and validate catalog ownership
-- and quantity bounds uniformly for both BUSINESS and PROVIDER targets.
create or replace function public.appointment_create(
  p_target_type text,
  p_target_id text,
  p_scheduled_for timestamp with time zone,
  p_date_label text,
  p_time_label text,
  p_notes text default null::text,
  p_photo_url text default null::text,
  p_package_id text default null::text,
  p_package_name text default null::text,
  p_package_price numeric default null::numeric,
  p_items jsonb default null::jsonb,
  p_fulfillment_type text default 'IN_STORE'::text,
  p_delivery_address_line text default null::text,
  p_delivery_lat double precision default null::double precision,
  p_delivery_lng double precision default null::double precision,
  p_requested_delivery_window text default null::text,
  p_party_size integer default 1,
  p_target_package_key text default null::text,
  p_asap boolean default false
)
returns appointments
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_owner text; v_target_name text; v_target_avatar text;
  v_status text; v_owner_enabled boolean; v_deleted_at timestamptz;
  v_caps jsonb;
  v_customer_name text; v_customer_avatar text;
  v_appointment public.appointments%rowtype;
  v_items jsonb := p_items;
  v_delivery_ok boolean;
  v_accepting boolean;
  v_target_lat double precision;
  v_target_lng double precision;
  v_own_radius double precision;
  v_delivery_radius double precision;
  v_fee_setting integer;
  v_free_above integer;
  v_min_order integer;
  v_prep integer;
  v_radius double precision;
  v_cust_lat double precision;
  v_cust_lng double precision;
  v_distance_km double precision;
  v_is_out_of_range boolean := false;
  v_subtotal numeric := 0;
  v_fee integer := 0;
  v_scheduled timestamptz := p_scheduled_for;
  v_date_label text := p_date_label;
  v_time_label text := p_time_label;
  v_asap boolean := coalesce(p_asap, false);
  v_hours text;
  v_manual boolean;
  v_until timestamptz;
  v_open_all integer;
  v_open_here integer;
  v_package_price numeric := p_package_price;
  v_priced jsonb;
  v_missing boolean;
  v_unavailable boolean;
  v_bad_qty boolean;
  v_priced_total numeric;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_target_type not in ('BUSINESS', 'PROVIDER') then raise exception 'INVALID_TARGET_TYPE'; end if;
  if p_fulfillment_type not in ('IN_STORE', 'DELIVERY') then raise exception 'INVALID_FULFILLMENT_TYPE'; end if;
  if v_asap and p_fulfillment_type <> 'DELIVERY' then raise exception 'ASAP_REQUIRES_DELIVERY'; end if;
  if not v_asap and (p_scheduled_for is null or p_scheduled_for <= now()) then raise exception 'INVALID_APPOINTMENT_TIME'; end if;
  if p_fulfillment_type = 'DELIVERY' and (p_delivery_lat is null or p_delivery_lng is null) then
    raise exception 'DELIVERY_ADDRESS_REQUIRED';
  end if;
  if p_fulfillment_type = 'DELIVERY' and (p_delivery_lat not between -90 and 90 or p_delivery_lng not between -180 and 180) then
    raise exception 'INVALID_LOCATION';
  end if;
  if coalesce(p_party_size, 1) < 1 or coalesce(p_party_size, 1) > 99 then raise exception 'INVALID_PARTY_SIZE'; end if;

  if p_target_type = 'BUSINESS' then
    select b.owner_user_id, b.name, b.cover_image, b.delivery_enabled, b.is_open_now,
           b.lat, b.lng, b.broadcast_radius,
           b.delivery_radius_km, b.delivery_fee, b.free_delivery_above, b.min_order_amount, b.delivery_prep_min,
           b.status::text, b.owner_enabled, b.deleted_at, b.fulfillment_capabilities
    into v_owner, v_target_name, v_target_avatar, v_delivery_ok, v_accepting,
         v_target_lat, v_target_lng, v_own_radius,
         v_delivery_radius, v_fee_setting, v_free_above, v_min_order, v_prep,
         v_status, v_owner_enabled, v_deleted_at, v_caps
    from public.businesses b where b.id = p_target_id;
  else
    select p.user_id, p.display_name, p.avatar, false, p.is_open_now,
           p.lat, p.lng, p.service_radius_km,
           p.status::text, p.owner_enabled, p.deleted_at, null::jsonb
    into v_owner, v_target_name, v_target_avatar, v_delivery_ok, v_accepting,
         v_target_lat, v_target_lng, v_own_radius,
         v_status, v_owner_enabled, v_deleted_at, v_caps
    from public.providers p where p.id = p_target_id;
  end if;
  if v_owner is null then raise exception 'TARGET_NOT_FOUND'; end if;
  if v_status is distinct from 'ACTIVE' or coalesce(v_owner_enabled, true) = false or v_deleted_at is not null then
    raise exception 'TARGET_UNAVAILABLE';
  end if;

  if coalesce(v_accepting, true) = false then
    raise exception 'NOT_ACCEPTING_APPOINTMENTS';
  end if;

  if p_fulfillment_type = 'DELIVERY' and (
    coalesce(v_delivery_ok, false) = false
    or p_target_type <> 'BUSINESS'
    or not private.business_supports_commerce(p_target_id)
    or not public.seller_feature_enabled_for_write('business', p_target_id, 'delivery')
  ) then
    raise exception 'DELIVERY_NOT_OFFERED';
  end if;

  if p_target_type = 'BUSINESS' and p_package_id in ('walkin_cart', 'cart') and (
    not private.business_supports_commerce(p_target_id)
    or coalesce(v_caps->>'pickup', 'true') = 'false'
    or not public.seller_feature_enabled_for_write('business', p_target_id, 'catalog')
  ) then
    raise exception 'PICKUP_NOT_OFFERED';
  end if;

  if p_fulfillment_type = 'DELIVERY' then
    select count(*) filter (where a.target_id = p_target_id), count(*)
      into v_open_here, v_open_all
      from public.appointments a
     where a.customer_user_id = v_uid and a.fulfillment_type = 'DELIVERY' and a.status in ('PENDING', 'ACCEPTED');
    if v_open_here >= 3 or v_open_all >= 5 then raise exception 'TOO_MANY_OPEN_ORDERS'; end if;
  end if;

  if v_asap and p_target_type = 'BUSINESS' then
    select bz.hours, bz.is_available_now, bz.available_until into v_hours, v_manual, v_until
      from public.businesses bz where bz.id = p_target_id;
    if not (v_until is not null and v_until > now()) and v_manual is distinct from true then
      if v_manual = false or public.hours_open_at(v_hours, now()) = false then
        raise exception 'SHOP_CLOSED';
      end if;
    end if;
  end if;

  if (v_items is null or jsonb_array_length(v_items) = 0)
     and p_package_id is not null
     and p_package_id not in ('cart', 'walkin_cart', 'walkin_service') then
    v_items := jsonb_build_array(jsonb_build_object(
      'catalog_item_id', p_package_id,
      'quantity', greatest(coalesce(p_party_size, 1), 1)
    ));
  end if;

  if v_items is not null and jsonb_array_length(v_items) > 0 then
    select bool_or(coalesce(x.quantity, 0) < 1 or x.quantity > 99 or nullif(trim(coalesce(x.catalog_item_id, '')), '') is null)
      into v_bad_qty
      from jsonb_to_recordset(v_items) as x(catalog_item_id text, quantity int);
    if coalesce(v_bad_qty, false) then raise exception 'INVALID_QUANTITY'; end if;

    select jsonb_agg(jsonb_build_object('catalog_item_id', x.catalog_item_id, 'item_name', ci.name,
                                        'unit_price', coalesce(ci.sale_price, ci.price), 'quantity', x.quantity)),
           bool_or(ci.id is null),
           bool_or(ci.stock_status::text = 'OUT_OF_STOCK'),
           coalesce(sum(coalesce(ci.sale_price, ci.price) * x.quantity), 0)
      into v_priced, v_missing, v_unavailable, v_priced_total
      from jsonb_to_recordset(v_items) as x(catalog_item_id text, quantity int)
      left join public.catalog_items ci
        on ci.id = x.catalog_item_id
       and (
         (p_target_type = 'BUSINESS' and ci.business_id = p_target_id and ci.provider_id is null)
         or (p_target_type = 'PROVIDER' and ci.provider_id = p_target_id and ci.business_id is null)
       );
    if coalesce(v_missing, false) then raise exception 'ITEM_NOT_FOUND'; end if;
    if coalesce(v_unavailable, false) then raise exception 'ITEM_UNAVAILABLE'; end if;
    if p_package_price is not null and abs(p_package_price - v_priced_total) > 0.5 then raise exception 'PRICE_CHANGED'; end if;
    v_items := v_priced;
    v_package_price := v_priced_total;
  end if;

  if v_items is not null and jsonb_array_length(v_items) > 0 then
    select coalesce(sum(coalesce(x.unit_price, 0) * coalesce(x.quantity, 0)), 0) into v_subtotal
      from jsonb_to_recordset(v_items) as x(unit_price numeric, quantity int);
  else
    v_subtotal := coalesce(v_package_price, 0);
  end if;

  if p_fulfillment_type = 'DELIVERY' then
    if coalesce(v_min_order, 0) > 0 and v_subtotal < v_min_order then
      raise exception 'DELIVERY_MIN_ORDER';
    end if;
    v_fee := case
      when v_free_above is not null and v_subtotal >= v_free_above then 0
      else coalesce(v_fee_setting, 0)
    end;
  end if;

  if v_asap then
    v_scheduled := date_trunc('minute', now() + make_interval(mins => coalesce(v_prep, 20) + 1));
    v_date_label := 'Today';
    v_time_label := 'ASAP';
  end if;

  if p_fulfillment_type = 'DELIVERY' then
    v_cust_lat := p_delivery_lat;
    v_cust_lng := p_delivery_lng;
    v_radius := coalesce(nullif(v_delivery_radius, 0), nullif(v_own_radius, 0), 5);
  else
    select u.lat, u.lng into v_cust_lat, v_cust_lng from public.users u where u.id = v_uid;
    v_radius := coalesce(nullif(v_own_radius, 0), 5);
  end if;

  if v_target_lat is not null and v_target_lng is not null and v_cust_lat is not null and v_cust_lng is not null then
    v_distance_km := ST_Distance(
      ST_SetSRID(ST_MakePoint(v_target_lng, v_target_lat), 4326)::geography,
      ST_SetSRID(ST_MakePoint(v_cust_lng, v_cust_lat), 4326)::geography
    ) / 1000.0;
    if v_distance_km > v_radius then
      v_is_out_of_range := true;
    end if;
  end if;

  select coalesce(nullif(trim(u.name), ''), 'Customer'), u.avatar
  into v_customer_name, v_customer_avatar
  from public.users u where u.id = v_uid;
  if not found then raise exception 'PROFILE_NOT_FOUND'; end if;

  insert into public.appointments (
    target_type, target_id, target_owner_user_id, target_name, target_avatar,
    customer_user_id, customer_name, customer_avatar,
    scheduled_for, date_label, time_label, notes, photo_url,
    package_id, package_name, package_price, status,
    fulfillment_type, delivery_address_line, delivery_lat, delivery_lng,
    requested_delivery_window, party_size, target_package_key, is_out_of_range,
    delivery_fee, is_asap
  ) values (
    p_target_type, p_target_id, v_owner, v_target_name, v_target_avatar,
    v_uid, v_customer_name, v_customer_avatar,
    v_scheduled, v_date_label, v_time_label,
    nullif(left(trim(coalesce(p_notes, '')), 2000), ''), p_photo_url,
    p_package_id, p_package_name, v_package_price, 'PENDING',
    p_fulfillment_type, nullif(left(trim(coalesce(p_delivery_address_line, '')), 300), ''), p_delivery_lat, p_delivery_lng,
    nullif(left(trim(coalesce(p_requested_delivery_window, '')), 100), ''), coalesce(p_party_size, 1),
    nullif(p_target_package_key, ''), v_is_out_of_range,
    v_fee, v_asap
  ) returning * into v_appointment;

  if v_items is not null and jsonb_array_length(v_items) > 0 then
    insert into public.appointment_items (appointment_id, catalog_item_id, item_name, unit_price, quantity)
    select v_appointment.id, x.catalog_item_id, coalesce(x.item_name, 'Item'), coalesce(x.unit_price, 0), x.quantity
    from jsonb_to_recordset(v_items) as x(catalog_item_id text, item_name text, unit_price numeric, quantity int)
    where coalesce(x.quantity, 0) > 0;

    perform public.reserve_catalog_items(v_items, p_target_type, p_target_id);
  end if;

  return v_appointment;
end;
$$;
revoke all on function public.appointment_create(text, text, timestamptz, text, text, text, text, text, text, numeric, jsonb, text, text, double precision, double precision, text, integer, text, boolean) from public, anon;
grant execute on function public.appointment_create(text, text, timestamptz, text, text, text, text, text, text, numeric, jsonb, text, text, double precision, double precision, text, integer, text, boolean) to authenticated, service_role;

create or replace function public.appointment_create_walk_in(
  p_target_type text,
  p_target_id text,
  p_customer_name text,
  p_customer_phone text,
  p_scheduled_for timestamp with time zone,
  p_date_label text,
  p_time_label text,
  p_package_id text default null::text,
  p_package_name text default null::text,
  p_package_price numeric default null::numeric,
  p_items jsonb default null::jsonb,
  p_party_size integer default 1,
  p_target_package_key text default null::text
)
returns appointments
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_owner text;
  v_target_name text;
  v_target_avatar text;
  v_appointment public.appointments%rowtype;
  v_allowed boolean := false;
  v_items jsonb := p_items;
  v_missing boolean;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_target_type not in ('BUSINESS', 'PROVIDER') then raise exception 'INVALID_TARGET_TYPE'; end if;
  if nullif(trim(coalesce(p_customer_name, '')), '') is null then raise exception 'CUSTOMER_NAME_REQUIRED'; end if;
  if p_scheduled_for is null or p_scheduled_for <= now() then raise exception 'INVALID_APPOINTMENT_TIME'; end if;
  if coalesce(p_party_size, 1) < 1 or coalesce(p_party_size, 1) > 99 then raise exception 'INVALID_PARTY_SIZE'; end if;

  if p_target_type = 'BUSINESS' then
    select b.owner_user_id, b.name, b.cover_image
    into v_owner, v_target_name, v_target_avatar
    from public.businesses b where b.id = p_target_id;
    v_allowed := public.has_business_scope(p_target_id, v_uid, 'appointments');
  else
    select p.user_id, p.display_name, p.avatar
    into v_owner, v_target_name, v_target_avatar
    from public.providers p where p.id = p_target_id;
    v_allowed := v_owner = v_uid;
  end if;
  if v_owner is null then raise exception 'TARGET_NOT_FOUND'; end if;
  if not v_allowed then raise exception 'NOT_TARGET_MANAGER'; end if;

  if (v_items is null or jsonb_array_length(v_items) = 0) and p_package_id is not null then
    v_items := jsonb_build_array(jsonb_build_object(
      'catalog_item_id', p_package_id,
      'item_name', coalesce(p_package_name, 'Item'),
      'unit_price', round(coalesce(p_package_price, 0) / greatest(coalesce(p_party_size, 1), 1), 2),
      'quantity', greatest(coalesce(p_party_size, 1), 1)
    ));
  end if;

  if v_items is not null and jsonb_array_length(v_items) > 0 then
    select bool_or(
      exists (
        select 1 from public.catalog_items ci
         where ci.id = x.catalog_item_id
           and not (
             (p_target_type = 'BUSINESS' and ci.business_id = p_target_id and ci.provider_id is null)
             or (p_target_type = 'PROVIDER' and ci.provider_id = p_target_id and ci.business_id is null)
           )
      )
    )
    into v_missing
    from jsonb_to_recordset(v_items) as x(catalog_item_id text, quantity int);
    if coalesce(v_missing, false) then raise exception 'ITEM_NOT_FOUND'; end if;
  end if;

  insert into public.appointments (
    target_type, target_id, target_owner_user_id, target_name, target_avatar,
    customer_user_id, customer_name, scheduled_for, date_label, time_label,
    notes, package_id, package_name, package_price, status, is_walk_in, party_size,
    target_package_key
  ) values (
    p_target_type, p_target_id, v_owner, v_target_name, v_target_avatar,
    v_uid, left(trim(p_customer_name), 200), p_scheduled_for,
    p_date_label, p_time_label,
    case when nullif(trim(coalesce(p_customer_phone, '')), '') is null
      then 'Walk-in'
      else 'Walk-in • ' || left(trim(p_customer_phone), 30) end,
    p_package_id, p_package_name, p_package_price, 'ACCEPTED', true, coalesce(p_party_size, 1),
    nullif(p_target_package_key, '')
  ) returning * into v_appointment;

  if v_items is not null and jsonb_array_length(v_items) > 0 then
    insert into public.appointment_items (appointment_id, catalog_item_id, item_name, unit_price, quantity)
    select v_appointment.id, x.catalog_item_id, coalesce(x.item_name, 'Item'), coalesce(x.unit_price, 0), x.quantity
    from jsonb_to_recordset(v_items) as x(catalog_item_id text, item_name text, unit_price numeric, quantity int)
    where coalesce(x.quantity, 0) > 0;

    perform public.reserve_catalog_items(v_items, p_target_type, p_target_id);
  end if;

  return v_appointment;
end;
$$;
revoke all on function public.appointment_create_walk_in(text, text, text, text, timestamptz, text, text, text, text, numeric, jsonb, integer, text) from public, anon;
grant execute on function public.appointment_create_walk_in(text, text, text, text, timestamptz, text, text, text, text, numeric, jsonb, integer, text) to authenticated, service_role;

create or replace function public.appointment_create_walk_in_payment(
  p_target_id text,
  p_package_name text,
  p_package_price numeric,
  p_method text,
  p_reference text default null::text,
  p_items jsonb default null::jsonb,
  p_operation text default 'RETAIL_PICKUP'::text,
  p_client_claim_id uuid default null::uuid
)
returns appointments
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_owner text;
  v_target_name text;
  v_target_avatar text;
  v_status text;
  v_owner_enabled boolean;
  v_deleted_at timestamptz;
  v_package_key text;
  v_caps jsonb;
  v_customer_name text;
  v_customer_avatar text;
  v_appointment public.appointments%rowtype;
  v_items jsonb := p_items;
  v_name text := left(trim(coalesce(p_package_name, '')), 200);
  v_price numeric := p_package_price;
  v_operation text := upper(trim(coalesce(p_operation, 'RETAIL_PICKUP')));
  v_pkg_id text;
  v_bad_qty boolean;
  v_missing boolean;
  v_unavailable boolean;
  v_priced jsonb;
  v_priced_total numeric;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_method not in ('UPI', 'CASH') then raise exception 'INVALID_METHOD'; end if;
  if v_operation not in ('RETAIL_PICKUP', 'SERVICE_PAYMENT') then raise exception 'INVALID_OPERATION'; end if;
  if p_package_price is null or p_package_price <= 0 then raise exception 'INVALID_AMOUNT'; end if;
  if nullif(v_name, '') is null then raise exception 'PACKAGE_NAME_REQUIRED'; end if;

  if p_client_claim_id is not null then
    perform pg_advisory_xact_lock(hashtext('apt_walkin_claim:' || v_uid || ':' || p_client_claim_id::text));
    select * into v_appointment
      from public.appointments a
     where a.customer_user_id = v_uid
       and a.client_claim_id = p_client_claim_id;
    if found then
      if v_appointment.target_id is distinct from p_target_id then
        raise exception 'CLAIM_CONFLICT';
      end if;
      return v_appointment;
    end if;
  end if;

  select b.owner_user_id, b.name, b.cover_image, b.status::text, b.owner_enabled, b.deleted_at,
         b.package_key, b.fulfillment_capabilities
    into v_owner, v_target_name, v_target_avatar, v_status, v_owner_enabled, v_deleted_at,
         v_package_key, v_caps
    from public.businesses b
   where b.id = p_target_id;
  if v_owner is null then raise exception 'TARGET_NOT_FOUND'; end if;
  if v_status is distinct from 'ACTIVE' or coalesce(v_owner_enabled, true) = false or v_deleted_at is not null then
    raise exception 'TARGET_UNAVAILABLE';
  end if;
  if v_owner = v_uid then raise exception 'OWNER_CANNOT_SELF_PAY'; end if;

  if not public.seller_feature_enabled_for_write('business', p_target_id, 'payments') then
    raise exception 'PAYMENTS_NOT_ENABLED';
  end if;

  if v_operation = 'RETAIL_PICKUP' then
    if not private.business_supports_commerce(p_target_id)
       or coalesce(v_caps->>'pickup', 'true') = 'false'
       or not public.seller_feature_enabled_for_write('business', p_target_id, 'catalog') then
      raise exception 'PICKUP_NOT_OFFERED';
    end if;
  elsif v_operation = 'SERVICE_PAYMENT' then
    if coalesce(v_package_key, '') = 'stay' then
      raise exception 'PICKUP_NOT_OFFERED';
    end if;
    if not private.business_supports_walkin_service(p_target_id) then
      raise exception 'SERVICE_PAYMENT_NOT_OFFERED';
    end if;
    if v_items is not null and jsonb_array_length(v_items) > 0
       and not public.seller_feature_enabled_for_write('business', p_target_id, 'catalog') then
      raise exception 'CATALOG_NOT_ENABLED';
    end if;
  end if;

  select coalesce(nullif(trim(u.name), ''), 'Customer'), u.avatar
    into v_customer_name, v_customer_avatar
    from public.users u
   where u.id = v_uid;
  if not found then raise exception 'PROFILE_NOT_FOUND'; end if;

  if v_items is not null and jsonb_array_length(v_items) > 0 then
    select bool_or(coalesce(x.quantity, 0) < 1 or x.quantity > 99 or nullif(trim(coalesce(x.catalog_item_id, '')), '') is null)
      into v_bad_qty
      from jsonb_to_recordset(v_items) as x(catalog_item_id text, quantity int);
    if coalesce(v_bad_qty, false) then raise exception 'INVALID_QUANTITY'; end if;

    select jsonb_agg(
             jsonb_build_object(
               'catalog_item_id', x.catalog_item_id,
               'item_name', ci.name,
               'unit_price', coalesce(ci.sale_price, ci.price),
               'quantity', x.quantity
             )
           ),
           bool_or(ci.id is null),
           bool_or(ci.stock_status::text = 'OUT_OF_STOCK'),
           coalesce(sum(coalesce(ci.sale_price, ci.price) * x.quantity), 0)
      into v_priced, v_missing, v_unavailable, v_priced_total
      from jsonb_to_recordset(v_items) as x(catalog_item_id text, quantity int)
      left join public.catalog_items ci
        on ci.id = x.catalog_item_id
       and ci.business_id = p_target_id
       and ci.provider_id is null;

    if coalesce(v_missing, false) then raise exception 'ITEM_NOT_FOUND'; end if;
    if coalesce(v_unavailable, false) then raise exception 'ITEM_UNAVAILABLE'; end if;
    if v_priced_total is null or v_priced_total <= 0 then raise exception 'INVALID_AMOUNT'; end if;
    if abs(p_package_price - v_priced_total) > 0.5 then raise exception 'PRICE_CHANGED'; end if;

    v_items := v_priced;
    v_price := v_priced_total;

    select left(string_agg((e.elem->>'item_name') || ' x' || (e.elem->>'quantity'), ', ' order by e.ord), 200)
      into v_name
      from jsonb_array_elements(v_items) with ordinality as e(elem, ord)
     where coalesce((e.elem->>'quantity')::int, 0) > 0;
    v_name := coalesce(nullif(v_name, ''), left(trim(p_package_name), 200));
  end if;

  v_pkg_id := case when v_operation = 'SERVICE_PAYMENT' then 'walkin_service' else 'walkin_cart' end;

  insert into public.appointments (
    target_type, target_id, target_owner_user_id, target_name, target_avatar,
    customer_user_id, customer_name, customer_avatar,
    scheduled_for, date_label, time_label,
    package_id, package_name, package_price, status, is_walk_in,
    payment_method, payment_status, payment_amount, payment_reference,
    target_package_key, client_claim_id
  ) values (
    'BUSINESS', p_target_id, v_owner, v_target_name, v_target_avatar,
    v_uid, v_customer_name, v_customer_avatar,
    now(), 'Today', 'Walk-in',
    v_pkg_id, v_name, v_price, 'ACCEPTED', false,
    p_method, 'PENDING_CONFIRM', v_price,
    nullif(left(trim(coalesce(p_reference, '')), 200), ''),
    nullif(v_package_key, ''), p_client_claim_id
  ) returning * into v_appointment;

  if v_items is not null and jsonb_array_length(v_items) > 0 then
    insert into public.appointment_items (appointment_id, catalog_item_id, item_name, unit_price, quantity)
    select v_appointment.id, x.catalog_item_id, coalesce(x.item_name, 'Item'), coalesce(x.unit_price, 0), x.quantity
      from jsonb_to_recordset(v_items) as x(catalog_item_id text, item_name text, unit_price numeric, quantity int)
     where coalesce(x.quantity, 0) > 0;

    perform public.reserve_catalog_items(v_items, 'BUSINESS', p_target_id);
  end if;

  return v_appointment;
end;
$$;
revoke all on function public.appointment_create_walk_in_payment(text, text, numeric, text, text, jsonb, text, uuid) from public, anon;
grant execute on function public.appointment_create_walk_in_payment(text, text, numeric, text, text, jsonb, text, uuid) to authenticated, service_role;

create or replace function public.reschedule_appointment(
  p_original_id text,
  p_scheduled_for timestamp with time zone,
  p_date_label text,
  p_time_label text,
  p_notes text default null::text,
  p_photo_url text default null::text,
  p_package_id text default null::text,
  p_package_name text default null::text,
  p_package_price numeric default null::numeric
)
returns appointments
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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
       from public.appointment_items i where i.appointment_id = v_new.id),
    v_original.target_type,
    v_original.target_id
  );

  update public.appointment_payment_quotes set appointment_id = v_new.id
    where appointment_id = p_original_id;

  return v_new;
end;
$$;
revoke all on function public.reschedule_appointment(text, timestamptz, text, text, text, text, text, text, numeric) from public, anon;
grant execute on function public.reschedule_appointment(text, timestamptz, text, text, text, text, text, text, numeric) to authenticated, service_role;
