-- ISSUE-003 / ISSUE-006 / ISSUE-008 / ISSUE-011: closing remaining server-side gaps.
-- Apply after 20261214190000.
--
-- 1. ISSUE-006: Persistent in-app (and push-eligible) confirmation notification when a signed-in user creates a
--    business or provider listing, guarded against duplicates per listing.
-- 2. ISSUE-003 / ISSUE-011: Hardened search_businesses_nearby and search_providers_nearby: collapses whitespace,
--    escapes LIKE wildcards (\, %, _), supports punctuation-stripped name matching (e.g. "Banyan Roast Bake" vs
--    "Banyan Roast & Bake"), and ranks exact/prefix name matches clearly while keeping reach + guest 1 km guards.
-- 3. ISSUE-008: Enforces delivery and commerce walk-in cart capability guards server-side in appointment_create
--    and appointment_create_walk_in_payment so non-commerce categories (e.g. PG/stay, salon, learning) cannot
--    accept cart-pickup or unauthorized delivery orders via direct RPC calls.
--
-- Rollback: supabase/rollbacks/20261214200000_release_issue_001_011_gaps.rollback.sql
-- Test:     supabase/tests/release_issue_001_011_gaps.test.sql

create schema if not exists private;

-- ── 1. Registration confirmation notification (ISSUE-006) ───────────────────────────────────────────────────────────────

create or replace function private.notify_listing_submitted()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid   text := auth.uid()::text;
  v_owner text;
  v_kind  text;
  v_title text;
  v_body  text;
  v_link  text;
  v_etype text;
begin
  if v_uid is null then
    return new; -- service role, seeds and migrations
  end if;

  if tg_table_name = 'businesses' then
    v_owner := new.owner_user_id;
    v_kind  := 'business';
    v_etype := 'BUSINESS';
    v_title := 'Business submitted for review';
    v_body  := coalesce(nullif(btrim(new.name), ''), 'Your business')
               || ' is under review — we''ll notify you once it goes live.';
    v_link  := '/business/' || new.id || '/manage';
  elsif tg_table_name = 'providers' then
    v_owner := new.user_id;
    v_kind  := 'provider';
    v_etype := 'PROVIDER';
    v_title := 'Service profile is live';
    v_body  := coalesce(nullif(btrim(new.display_name), ''), 'Your profile')
               || ' is now live for nearby customers.';
    v_link  := '/provider/' || new.id || '/manage';
  else
    return new;
  end if;

  if v_owner is null or v_owner <> v_uid then
    return new;
  end if;

  if not exists (
    select 1 from public.notifications n
     where n.user_id = v_owner
       and n.metadata->>'listingKind' = v_kind
       and n.metadata->>'listingId' = new.id
  ) then
    insert into public.notifications (user_id, type, title, body, deep_link, entity_type, entity_id, metadata)
    values (
      v_owner,
      'SYSTEM',
      v_title,
      v_body,
      v_link,
      v_etype,
      new.id,
      jsonb_build_object('listingKind', v_kind, 'listingId', new.id)
    );
  end if;

  return new;
end;
$$;

revoke all on function private.notify_listing_submitted() from public, anon, authenticated;

drop trigger if exists trg_notify_listing_submitted on public.businesses;
create trigger trg_notify_listing_submitted
  after insert on public.businesses
  for each row execute function private.notify_listing_submitted();

drop trigger if exists trg_notify_listing_submitted on public.providers;
create trigger trg_notify_listing_submitted
  after insert on public.providers
  for each row execute function private.notify_listing_submitted();

-- ── 2. Hardened search RPCs (ISSUE-003 / ISSUE-011) ─────────────────────────────────────────────────────────────────────

create or replace function public.search_businesses_nearby(
  in_q text,
  in_lng double precision default null,
  in_lat double precision default null,
  in_radius_km double precision default 25,
  in_limit integer default 20,
  in_offset integer default 0
)
returns setof public.businesses
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_effective_radius double precision;
  v_effective_limit  integer;
  v_is_anon          boolean := (auth.role() = 'anon' or auth.uid() is null);
  v_raw_q            text := nullif(regexp_replace(trim(coalesce(in_q, '')), '\s+', ' ', 'g'), '');
  v_esc_q            text;
  v_alnum_q          text;
begin
  if v_is_anon and (in_lat is null or in_lng is null) then
    return;
  end if;
  if in_lat is not null and (in_lat < -90 or in_lat > 90) then
    raise exception 'INVALID_COORDINATES';
  end if;
  if in_lng is not null and (in_lng < -180 or in_lng > 180) then
    raise exception 'INVALID_COORDINATES';
  end if;

  if v_raw_q is not null then
    v_esc_q := replace(replace(replace(v_raw_q, '\', '\\'), '%', '\%'), '_', '\_');
    v_alnum_q := nullif(regexp_replace(trim(regexp_replace(v_raw_q, '[^[:alnum:]]+', ' ', 'g')), '\s+', ' ', 'g'), '');
    if v_alnum_q is not null then
      v_alnum_q := replace(replace(replace(v_alnum_q, '\', '\\'), '%', '\%'), '_', '\_');
    end if;
  end if;

  if v_is_anon then
    v_effective_radius := least(greatest(coalesce(in_radius_km, 1.0), 0.05), 1.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 20), 1), 25);
  else
    v_effective_radius := least(greatest(coalesce(in_radius_km, 50.0), 0.05), 20000.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 20), 1), 100);
  end if;

  return query
  with viewer as (
    select case
      when in_lat is null or in_lng is null then null
      else ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography
    end as pt
  )
  select b.*
  from public.businesses b
  cross join viewer v
  where b.status = 'ACTIVE'
    and b.owner_enabled = true
    and b.deleted_at is null
    and (
      v.pt is null
      or (b.geom is not null and (
        ST_DWithin(b.geom, v.pt, v_effective_radius * 1000)
        or (not v_is_anon and char_length(v_raw_q) >= 2
            and ST_DWithin(b.geom, v.pt, (case when coalesce(b.broadcast_radius, 0) >= 20000 then 20050.0 else greatest(coalesce(b.broadcast_radius, 0), 0) end) * 1000))
      ))
    )
    and (
      v_esc_q is null
      or b.name ilike '%' || v_esc_q || '%' escape '\'
      or (v_alnum_q is not null and regexp_replace(trim(regexp_replace(b.name, '[^[:alnum:]]+', ' ', 'g')), '\s+', ' ', 'g') ilike '%' || v_alnum_q || '%' escape '\')
      or b.category_name ilike '%' || v_esc_q || '%' escape '\'
      or coalesce(b.sub_category, '') ilike '%' || v_esc_q || '%' escape '\'
      or exists (
        select 1 from public.catalog_items ci
        where ci.business_id = b.id
          and (ci.name ilike '%' || v_esc_q || '%' escape '\' or coalesce(ci.description, '') ilike '%' || v_esc_q || '%' escape '\')
      )
    )
  order by
    case
      when v_esc_q is null then 0
      when lower(b.name) = lower(v_raw_q) then 0
      when b.name ilike v_esc_q || '%' escape '\' then 1
      when b.name ilike '%' || v_esc_q || '%' escape '\' then 2
      when v_alnum_q is not null and regexp_replace(trim(regexp_replace(b.name, '[^[:alnum:]]+', ' ', 'g')), '\s+', ' ', 'g') ilike '%' || v_alnum_q || '%' escape '\' then 2
      else 3
    end asc,
    case when v.pt is not null and b.geom is not null then ST_Distance(b.geom, v.pt) end asc nulls last,
    b.rating_avg desc nulls last,
    b.id asc
  limit v_effective_limit
  offset greatest(coalesce(in_offset, 0), 0);
end;
$$;

revoke all on function public.search_businesses_nearby(text, double precision, double precision, double precision, integer, integer) from public;
grant execute on function public.search_businesses_nearby(text, double precision, double precision, double precision, integer, integer) to anon, authenticated, service_role;

create or replace function public.search_providers_nearby(
  in_q text,
  in_lng double precision default null,
  in_lat double precision default null,
  in_radius_km double precision default 25,
  in_limit integer default 20,
  in_offset integer default 0
)
returns setof public.providers
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_effective_radius double precision;
  v_effective_limit  integer;
  v_is_anon          boolean := (auth.role() = 'anon' or auth.uid() is null);
  v_raw_q            text := nullif(regexp_replace(trim(coalesce(in_q, '')), '\s+', ' ', 'g'), '');
  v_esc_q            text;
  v_alnum_q          text;
begin
  if v_is_anon and (in_lat is null or in_lng is null) then
    return;
  end if;
  if in_lat is not null and (in_lat < -90 or in_lat > 90) then
    raise exception 'INVALID_COORDINATES';
  end if;
  if in_lng is not null and (in_lng < -180 or in_lng > 180) then
    raise exception 'INVALID_COORDINATES';
  end if;

  if v_raw_q is not null then
    v_esc_q := replace(replace(replace(v_raw_q, '\', '\\'), '%', '\%'), '_', '\_');
    v_alnum_q := nullif(regexp_replace(trim(regexp_replace(v_raw_q, '[^[:alnum:]]+', ' ', 'g')), '\s+', ' ', 'g'), '');
    if v_alnum_q is not null then
      v_alnum_q := replace(replace(replace(v_alnum_q, '\', '\\'), '%', '\%'), '_', '\_');
    end if;
  end if;

  if v_is_anon then
    v_effective_radius := least(greatest(coalesce(in_radius_km, 1.0), 0.05), 1.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 20), 1), 25);
  else
    v_effective_radius := least(greatest(coalesce(in_radius_km, 50.0), 0.05), 20000.0);
    v_effective_limit  := least(greatest(coalesce(in_limit, 20), 1), 100);
  end if;

  return query
  with viewer as (
    select case
      when in_lat is null or in_lng is null then null
      else ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography
    end as pt
  )
  select p.*
  from public.providers p
  cross join viewer v
  where p.status = 'ACTIVE'
    and p.owner_enabled = true
    and p.deleted_at is null
    and (
      v.pt is null
      or (p.geom is not null and (
        ST_DWithin(p.geom, v.pt, v_effective_radius * 1000)
        or (not v_is_anon and char_length(v_raw_q) >= 2
            and ST_DWithin(p.geom, v.pt, (case when coalesce(p.service_radius_km, 0) >= 20000 then 20050.0 else greatest(coalesce(p.service_radius_km, 0), 0) end) * 1000))
      ))
    )
    and (
      v_esc_q is null
      or p.display_name ilike '%' || v_esc_q || '%' escape '\'
      or (v_alnum_q is not null and regexp_replace(trim(regexp_replace(p.display_name, '[^[:alnum:]]+', ' ', 'g')), '\s+', ' ', 'g') ilike '%' || v_alnum_q || '%' escape '\')
      or p.category_name ilike '%' || v_esc_q || '%' escape '\'
      or coalesce(p.sub_category, '') ilike '%' || v_esc_q || '%' escape '\'
      or exists (
        select 1 from public.catalog_items ci
        where ci.provider_id = p.id
          and (ci.name ilike '%' || v_esc_q || '%' escape '\' or coalesce(ci.description, '') ilike '%' || v_esc_q || '%' escape '\')
      )
    )
  order by
    case
      when v_esc_q is null then 0
      when lower(p.display_name) = lower(v_raw_q) then 0
      when p.display_name ilike v_esc_q || '%' escape '\' then 1
      when p.display_name ilike '%' || v_esc_q || '%' escape '\' then 2
      when v_alnum_q is not null and regexp_replace(trim(regexp_replace(p.display_name, '[^[:alnum:]]+', ' ', 'g')), '\s+', ' ', 'g') ilike '%' || v_alnum_q || '%' escape '\' then 2
      else 3
    end asc,
    case when v.pt is not null and p.geom is not null then ST_Distance(p.geom, v.pt) end asc nulls last,
    p.rating_avg desc nulls last,
    p.id asc
  limit v_effective_limit
  offset greatest(coalesce(in_offset, 0), 0);
end;
$$;

revoke all on function public.search_providers_nearby(text, double precision, double precision, double precision, integer, integer) from public;
grant execute on function public.search_providers_nearby(text, double precision, double precision, double precision, integer, integer) to anon, authenticated, service_role;

-- ── 3. Capability enforcement beyond the UI (ISSUE-008) ─────────────────────────────────────────────────────────────────

create or replace function private.business_supports_commerce(p_business_id text)
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.businesses b
     where b.id = p_business_id
       and (
         b.operating_model::text in ('RETAIL_COMMERCE', 'FOOD_DINING_TAKEAWAY', 'RETAIL_SHOWROOM')
         or coalesce(b.package_key, '') in ('shop', 'dining', 'takeaway')
         or (coalesce(b.operating_model::text, '') = '' and coalesce(b.package_key, '') = '')
       )
  );
$$;

revoke all on function private.business_supports_commerce(text) from public, anon, authenticated;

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
set search_path to 'public'
as $function$
declare
  v_uid text := auth.uid()::text;
  v_owner text; v_target_name text; v_target_avatar text;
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
  if coalesce(p_party_size, 1) < 1 then raise exception 'INVALID_PARTY_SIZE'; end if;

  if p_target_type = 'BUSINESS' then
    select b.owner_user_id, b.name, b.cover_image, b.delivery_enabled, b.is_open_now,
           b.lat, b.lng, b.broadcast_radius,
           b.delivery_radius_km, b.delivery_fee, b.free_delivery_above, b.min_order_amount, b.delivery_prep_min
    into v_owner, v_target_name, v_target_avatar, v_delivery_ok, v_accepting,
         v_target_lat, v_target_lng, v_own_radius,
         v_delivery_radius, v_fee_setting, v_free_above, v_min_order, v_prep
    from public.businesses b where b.id = p_target_id;
  else
    select p.user_id, p.display_name, p.avatar, false, p.is_open_now,
           p.lat, p.lng, p.service_radius_km
    into v_owner, v_target_name, v_target_avatar, v_delivery_ok, v_accepting,
         v_target_lat, v_target_lng, v_own_radius
    from public.providers p where p.id = p_target_id;
  end if;
  if v_owner is null then raise exception 'TARGET_NOT_FOUND'; end if;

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

  if p_target_type = 'BUSINESS' and p_package_id = 'walkin_cart' and not private.business_supports_commerce(p_target_id) then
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

  if p_fulfillment_type = 'DELIVERY' and p_target_type = 'BUSINESS' then
    if (v_items is null or jsonb_array_length(v_items) = 0) and p_package_id is not null then
      v_items := jsonb_build_array(jsonb_build_object('catalog_item_id', p_package_id, 'quantity', greatest(coalesce(p_party_size, 1), 1)));
    end if;
    if v_items is not null and jsonb_array_length(v_items) > 0 then
      select bool_or(coalesce(x.quantity, 0) < 1 or x.quantity > 99) into v_bad_qty
        from jsonb_to_recordset(v_items) as x(quantity int);
      if coalesce(v_bad_qty, false) then raise exception 'INVALID_QUANTITY'; end if;

      select jsonb_agg(jsonb_build_object('catalog_item_id', x.catalog_item_id, 'item_name', ci.name,
                                          'unit_price', coalesce(ci.sale_price, ci.price), 'quantity', x.quantity)),
             bool_or(ci.id is null),
             bool_or(ci.stock_status::text = 'OUT_OF_STOCK'),
             coalesce(sum(coalesce(ci.sale_price, ci.price) * x.quantity), 0)
        into v_priced, v_missing, v_unavailable, v_priced_total
        from jsonb_to_recordset(v_items) as x(catalog_item_id text, quantity int)
        left join public.catalog_items ci on ci.id = x.catalog_item_id and ci.business_id = p_target_id;
      if coalesce(v_missing, false) then raise exception 'ITEM_NOT_FOUND'; end if;
      if coalesce(v_unavailable, false) then raise exception 'ITEM_UNAVAILABLE'; end if;
      if p_package_price is not null and abs(p_package_price - v_priced_total) > 0.5 then raise exception 'PRICE_CHANGED'; end if;
      v_items := v_priced;
      v_package_price := v_priced_total;
    end if;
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

  if (v_items is null or jsonb_array_length(v_items) = 0) and p_package_id is not null then
    v_items := jsonb_build_array(jsonb_build_object(
      'catalog_item_id', p_package_id,
      'item_name', coalesce(p_package_name, 'Item'),
      'unit_price', round(coalesce(v_package_price, 0) / greatest(coalesce(p_party_size, 1), 1), 2),
      'quantity', greatest(coalesce(p_party_size, 1), 1)
    ));
  end if;

  if v_items is not null and jsonb_array_length(v_items) > 0 then
    insert into public.appointment_items (appointment_id, catalog_item_id, item_name, unit_price, quantity)
    select v_appointment.id, x.catalog_item_id, coalesce(x.item_name, 'Item'), coalesce(x.unit_price, 0), x.quantity
    from jsonb_to_recordset(v_items) as x(catalog_item_id text, item_name text, unit_price numeric, quantity int)
    where coalesce(x.quantity, 0) > 0;

    perform public.reserve_catalog_items(v_items);
  end if;

  return v_appointment;
end
$function$;

revoke all on function public.appointment_create(
  text, text, timestamptz, text, text, text, text, text, text, numeric, jsonb, text, text,
  double precision, double precision, text, integer, text, boolean
) from public, anon;
grant execute on function public.appointment_create(
  text, text, timestamptz, text, text, text, text, text, text, numeric, jsonb, text, text,
  double precision, double precision, text, integer, text, boolean
) to authenticated;

create or replace function public.appointment_create_walk_in_payment(
  p_target_id text,
  p_package_name text,
  p_package_price numeric,
  p_method text,
  p_reference text default null::text,
  p_items jsonb default null::jsonb
)
returns appointments
language plpgsql
security definer
set search_path to 'public'
as $function$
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
end
$function$;

revoke all on function public.appointment_create_walk_in_payment(text, text, numeric, text, text, jsonb) from public, anon;
grant execute on function public.appointment_create_walk_in_payment(text, text, numeric, text, text, jsonb) to authenticated;
