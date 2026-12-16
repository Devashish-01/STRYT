-- SEC-22: Never trust client-supplied p_package_price on provider bookings.
-- Price provider bookings strictly from server-side catalog_items or legacy provider_packages;
-- unpriced custom provider requests store NULL ("To be confirmed").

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
  v_package_name text := p_package_name;
  v_package_price numeric := p_package_price;
  v_priced jsonb;
  v_missing boolean;
  v_unavailable boolean;
  v_bad_qty boolean;
  v_priced_total numeric;
  v_legacy_pkg_name text;
  v_legacy_pkg_price integer;
  v_legacy_pkg_matched boolean := false;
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

  -- Legacy provider_packages support: price strictly from server table when referenced.
  if p_target_type = 'PROVIDER'
     and (v_items is null or jsonb_array_length(v_items) = 0)
     and nullif(trim(coalesce(p_package_id, '')), '') is not null
     and p_package_id not in ('cart', 'walkin_cart', 'walkin_service') then
    select pp.name, pp.price
      into v_legacy_pkg_name, v_legacy_pkg_price
      from public.provider_packages pp
     where pp.id = p_package_id and pp.provider_id = p_target_id
     limit 1;
    if found then
      v_legacy_pkg_matched := true;
      v_package_name := v_legacy_pkg_name;
      v_package_price := coalesce(v_legacy_pkg_price, 0) * greatest(coalesce(p_party_size, 1), 1);
      if p_package_price is not null and abs(p_package_price - v_package_price) > 0.5 then
        raise exception 'PRICE_CHANGED';
      end if;
    end if;
  end if;

  if not v_legacy_pkg_matched
     and (v_items is null or jsonb_array_length(v_items) = 0)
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
  elsif p_target_type = 'PROVIDER' and not v_legacy_pkg_matched then
    -- SEC-22: Never accept a client-supplied price for unitemized provider bookings.
    v_package_price := null;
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
    p_package_id, v_package_name, v_package_price, 'PENDING',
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
