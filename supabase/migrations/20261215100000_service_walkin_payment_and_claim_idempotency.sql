-- ISSUE-042: Safe, idempotent walk-in service and retail pickup payment claims.
--
-- Fixes:
--   1. Adds persistent per-attempt `appointments.client_claim_id` with a unique
--      partial index so double-taps, retries, and lost-response recovery never
--      insert duplicate rows, reserve stock twice, or emit duplicate alerts.
--   2. Separates `p_operation` in `appointment_create_walk_in_payment`:
--        - 'RETAIL_PICKUP' (default for older 6-arg callers): requires commerce + pickup + catalog
--        - 'SERVICE_PAYMENT': allows active non-stay service/walk-in listings with 'payments'
--          (+ 'catalog' when itemized), preserving retail PICKUP_NOT_OFFERED on PG/service carts.
--   3. Validates seller active status, payments/catalog capabilities, non-self-pay,
--      line-item ownership (`catalog_items.business_id`), stock status, quantities (1..99),
--      and authoritative server pricing (`PRICE_CHANGED`) for both `appointment_create_walk_in_payment`
--      and `appointment_create` (closing the `p_package_id = 'cart'` and IN_STORE item gap).
--   4. Restores/adds walk-in purchase and service payment claim alerts in `notify_on_appointment_created`
--      (without booking ACCEPT/DECLINE actions or leaking UPI references), updates
--      `require_seller_feature_on_insert`, `stryt_plans.guard_addition`, `sync_seller_features`,
--      `guard_appointment_state_columns`, `appointment_claim_payment` (idempotent `p_client_claim_id`),
--      and `appointment_reject_payment` (clears `client_claim_id` on rejection so resubmission works).

alter table public.appointments
  add column if not exists client_claim_id uuid;

create unique index if not exists appointments_customer_client_claim_uidx
  on public.appointments (customer_user_id, client_claim_id)
  where client_claim_id is not null;

create or replace function private.business_supports_walkin_service(p_business_id text)
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.businesses b
     where b.id = p_business_id
       and b.status = 'ACTIVE'
       and coalesce(b.owner_enabled, true) = true
       and b.deleted_at is null
       and coalesce(b.package_key, '') <> 'stay'
       and (
         private.business_supports_commerce(b.id)
         or b.operating_model::text in (
           'SERVICE_APPOINTMENT',
           'FIELD_SERVICE_DISPATCH',
           'BATCH_OR_SESSION',
           'PROFESSIONAL_QUOTE'
         )
         or coalesce(b.bookings_enabled, false) = true
         or coalesce((b.fulfillment_capabilities->>'appointments')::boolean, false) = true
         or coalesce((b.fulfillment_capabilities->>'queue')::boolean, false) = true
       )
  );
$$;

revoke all on function private.business_supports_walkin_service(text) from public, anon, authenticated;

create or replace function public.guard_appointment_state_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if new.status                  is distinct from old.status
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
$$;

revoke all on function public.guard_appointment_state_columns() from public, anon, authenticated;

create or replace function public.require_seller_feature_on_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_feature text := tg_argv[0];
  v_business_id text;
  v_provider_id text;
  v_configured boolean;
  v_features text[];
  v_row jsonb := to_jsonb(new);
begin
  v_business_id := v_row ->> 'business_id';
  v_provider_id := v_row ->> 'provider_id';
  if tg_table_name in ('appointments','custom_payments') then
    if new.target_type = 'BUSINESS' then v_business_id := new.target_id;
    elsif new.target_type = 'PROVIDER' then v_provider_id := new.target_id;
    end if;
  elsif tg_table_name = 'community_posts' then
    if new.author_type = 'business' then v_business_id := new.author_ref_id;
    elsif new.author_type = 'provider' then v_provider_id := new.author_ref_id;
    end if;
  elsif tg_table_name = 'stories' then
    if new.owner_type = 'business' then v_business_id := new.owner_id;
    elsif new.owner_type = 'provider' then v_provider_id := new.owner_id;
    end if;
  end if;

  if v_business_id is not null then
    select features_configured, enabled_features into v_configured, v_features
    from public.businesses where id = v_business_id for share;
  elsif v_provider_id is not null then
    select features_configured, enabled_features into v_configured, v_features
    from public.providers where id = v_provider_id for share;
  end if;

  if not coalesce(v_configured, false) then return new; end if;
  if tg_table_name = 'appointments' and v_business_id is not null then
    if new.fulfillment_type = 'DELIVERY' then v_feature := 'delivery';
    elsif new.package_id = 'cart' then v_feature := 'catalog';
    elsif new.package_id in ('walkin_cart', 'walkin_service') then v_feature := 'payments';
    end if;
  end if;
  if not coalesce(v_feature = any(v_features), false) then
    raise exception 'Seller feature % is turned off', v_feature;
  end if;
  return new;
end;
$$;

revoke all on function public.require_seller_feature_on_insert() from public, anon, authenticated;

do $$
begin
  if exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'stryt_plans' and p.proname = 'guard_addition'
  ) then
    execute $fn$
      create or replace function stryt_plans.guard_addition()
      returns trigger
      language plpgsql
      security definer
      set search_path = public, pg_temp
      as $body$
      declare r jsonb:=to_jsonb(new); k text; ref text; feature text:=tg_argv[0]; info jsonb;
        cap integer; used integer; listing jsonb; existing text[]; opts text[]; configured boolean;
      begin
       if tg_table_name in ('businesses','providers') then
         k:=case when tg_table_name='businesses' then 'business' else 'provider' end; ref:=new.id;
         existing:=case when tg_op='UPDATE' then old.enabled_features else '{}'::text[] end;
         if k='business' and 'residents'=any(new.enabled_features)
          and (tg_op='INSERT' or not coalesce('residents'=any(existing),false) or new.package_key is distinct from old.package_key or new.category_id is distinct from old.category_id)
          and (new.package_key is distinct from 'stay' or coalesce(new.category_id,'') !~ '^c-stay(-|$)')
         then raise exception 'Select a PG category and Stay layout before enabling residents'; end if;
         if tg_op='INSERT' then return new; end if;
       elsif tg_table_name in ('appointments','custom_payments') then
         k:=lower(new.target_type); ref:=new.target_id;
         if tg_table_name='appointments' then
          feature:=case when new.fulfillment_type='DELIVERY' then 'delivery' when new.package_id='cart' then 'catalog'
             when new.package_id in ('walkin_cart','walkin_service') then 'payments' else 'bookings' end;
         end if;
       elsif tg_table_name='community_posts' then k:=lower(new.author_type); ref:=new.author_ref_id;
       elsif tg_table_name='stories' then k:=lower(new.owner_type); ref:=new.owner_id;
       elsif tg_table_name='proposals' then k:=lower(new.responder_type); ref:=new.responder_entity_id;
       else
         k:=case when r->>'business_id' is not null then 'business' else 'provider' end;
         ref:=coalesce(r->>'business_id',r->>'provider_id');
       end if;
       if k not in ('business','provider') or ref is null then return new; end if;
       if tg_table_name in ('bulk_deals','pg_residents','catalog_items') and k='business' then
         listing:=stryt_plans.listing(k,ref);
         if tg_table_name='pg_residents' and (listing->>'layout' is distinct from 'stay' or coalesce(listing->>'category','') !~ '^c-stay(-|$)')
         then raise exception 'Room management requires a PG listing'; end if;
         if tg_table_name='bulk_deals' and coalesce(listing->>'layout','') not in ('shop','dining','takeaway')
         then raise exception 'Trade does not support group deals'; end if;
         select enabled_features,features_configured into opts,configured from public.businesses where id=ref for share;
         if tg_table_name='bulk_deals' and configured and not coalesce(opts @> array['bulk_deals','catalog'],false)
         then raise exception 'Turn on the catalogue and group deals first'; end if;
         if tg_table_name='catalog_items' and r->>'inventory_type'='FINITE' and configured and not coalesce('inventory'=any(opts),false)
          and (not coalesce('residents'=any(opts),false) or listing->>'layout' is distinct from 'stay' or coalesce(listing->>'category','') !~ '^c-stay(-|$)')
         then raise exception 'Finite stock requires inventory or eligible PG rooms'; end if;
       end if;
       if not exists(select 1 from stryt_plans.members where kind=k and id=ref and not paused) then return new; end if;
       perform 1 from stryt_plans.members where kind=k and id=ref for update;
       info:=stryt_plans.access_for(k,ref);
       if info is null or info->>'mode'<>'enforce' then return new; end if;
       if tg_table_name in ('businesses','providers') then
         if exists(select 1 from unnest(new.enabled_features) x where not (x=any(coalesce(existing,'{}'))) and not ((info->'allowed')?x))
         then raise exception 'Feature outside current plan'; end if;
         if k='business' then
           cap:=(info->'current'->>'photos')::int;
           if cardinality(new.gallery)>cap and cardinality(new.gallery)>coalesce(cardinality(old.gallery),0)
           then raise exception 'Gallery plan limit reached'; end if;
         end if;
         return new;
       end if;
       if tg_table_name='business_access_sessions' then
          if new.status not in ('PENDING','ACTIVE') then return new; end if;
          if tg_op='UPDATE' and old.status in ('PENDING','ACTIVE') and old.business_id=new.business_id then return new; end if;
          cap:=(info->'current'->>'staff')::int;
          select count(*) into used from public.business_access_sessions s where s.business_id=ref
           and s.status in ('ACTIVE','PENDING') and (s.expires_at is null or s.expires_at>now()) and s.id is distinct from new.id;
       elsif tg_table_name='catalog_items' then
          if r->>'inventory_type'='FINITE' and not (info->'allowed' ?| array['inventory','residents'])
          then raise exception 'Plan excludes stock tracking'; end if;
          if tg_op='UPDATE' and old.business_id is not distinct from new.business_id and old.provider_id is not distinct from new.provider_id then return new; end if;
          cap:=(info->'current'->>'items')::int;
          if cap is not null then
            select count(*) into used from public.catalog_items i where
              (case when k='business' then i.business_id else i.provider_id end)=ref and i.id is distinct from new.id;
          end if;
       end if;
       if not (info->'allowed' ? feature) then raise exception 'Feature outside current plan'; end if;
       if used>=cap then raise exception 'Plan limit reached'; end if;
       return new;
      end $body$;
    $fn$;
  end if;
end $$;

create or replace function public.sync_seller_features()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_business boolean := tg_table_name = 'businesses';
  v_owner text;
  v_features text[];
  v_removed text[] := '{}';
  v_target_type text;
  v_active_work boolean;
begin
  if v_business then
    v_owner := new.owner_user_id;
    v_target_type := 'BUSINESS';
  else
    v_owner := new.user_id;
    v_target_type := 'PROVIDER';
  end if;

  if tg_op = 'UPDATE' then
    if old.features_configured and not new.features_configured then
      raise exception 'Feature settings cannot be reset';
    end if;
    if new.enabled_features is distinct from old.enabled_features or new.features_configured is distinct from old.features_configured then
      if auth.uid() is not null and auth.uid()::text is distinct from v_owner then
        raise exception 'Only the listing owner can manage features' using errcode = '42501';
      end if;
    elsif new.features_configured then
      if new.bookings_enabled is distinct from old.bookings_enabled then
        new.enabled_features := array_remove(new.enabled_features, 'bookings');
        if new.bookings_enabled then new.enabled_features := array_append(new.enabled_features, 'bookings'); end if;
      end if;
      if v_business then
        if new.delivery_enabled is distinct from old.delivery_enabled then
          new.enabled_features := array_remove(new.enabled_features, 'delivery');
          if new.delivery_enabled then new.enabled_features := array_append(new.enabled_features, 'delivery'); end if;
        end if;
      end if;
      if new.enabled_features is distinct from old.enabled_features and auth.uid() is not null and auth.uid()::text is distinct from v_owner then
        raise exception 'Only the listing owner can manage features' using errcode = '42501';
      end if;
    end if;
  end if;

  if not new.features_configured then return new; end if;

  v_features := coalesce(new.enabled_features, '{}');
  if array_position(v_features, null) is not null or not v_features <@ (
    case when v_business then array['catalog','inventory','bookings','queue','delivery','bulk_deals','leads','qna','payments','portfolio','posts','team','residents']
    else array['catalog','inventory','bookings','leads','payments','portfolio','posts'] end
  ) then
    raise exception 'Unknown or unsupported seller feature';
  end if;
  if v_features && array['delivery','inventory'] then
    v_features := array_append(v_features, 'catalog');
  end if;
  select coalesce(array_agg(distinct feature order by feature), '{}')
    into v_features from unnest(v_features) as feature;

  if tg_op = 'UPDATE' then
    select coalesce(array_agg(feature), '{}') into v_removed
    from unnest(coalesce(old.enabled_features, '{}')) as feature where not feature = any(v_features);

    if v_removed && array['bookings','catalog','delivery','payments'] then
      select exists (
        select 1 from public.appointments a
        where a.target_type = v_target_type and a.target_id = new.id
          and ((a.payment_status = 'PENDING_CONFIRM' and 'payments' = any(v_removed))
            or (a.status in ('PENDING','ACCEPTED') and
              case
                when a.fulfillment_type = 'DELIVERY' then v_removed && array['delivery','catalog']
                when v_business and a.package_id in ('cart','walkin_cart') then 'catalog' = any(v_removed)
                when v_business and a.package_id = 'walkin_service' then 'payments' = any(v_removed)
                else 'bookings' = any(v_removed)
              end))
      ) into v_active_work;
      if v_active_work then raise exception 'Finish active bookings, orders or payments before turning off this feature'; end if;
    end if;
    if 'payments' = any(v_removed) then
      if exists (select 1 from public.custom_payments p where p.target_type = v_target_type and p.target_id = new.id and p.status = 'PENDING_CONFIRM')
        or (v_business and exists (select 1 from public.queue_tokens q where q.business_id = new.id and q.payment_status = 'PENDING_CONFIRM'))
        or (v_business and exists (select 1 from public.pg_rent_dues d where d.business_id = new.id and d.status = 'PENDING_CONFIRM')) then
        raise exception 'Resolve pending payment claims before turning off payments';
      end if;
    end if;
    if 'queue' = any(v_removed) and exists (select 1 from public.queue_tokens q where q.business_id = new.id and q.status in ('WAITING','CALLED')) then
      raise exception 'Serve or close active queue tickets before turning off the queue';
    end if;
    if 'bulk_deals' = any(v_removed) and exists (
      select 1 from public.bulk_deals d
      where d.business_id = new.id and (
        (d.status = 'ACTIVE' and d.closed_at is null)
        or exists (select 1 from public.bulk_deal_tokens t where t.deal_id = d.id and t.status = 'ISSUED' and (t.valid_until is null or t.valid_until > now()))
        or exists (select 1 from public.bulk_deal_pledges p where p.deal_id = d.id and p.deposit_status = 'PENDING_CONFIRM')
      )
    ) then
      raise exception 'Resolve open deals, deposits and collection passes before turning off bulk deals';
    end if;
    if 'team' = any(v_removed) and (
      exists (select 1 from public.business_access_sessions s
        where s.business_id = new.id and s.status in ('ACTIVE','PENDING') and (s.expires_at is null or s.expires_at > now()))
      or exists (select 1 from public.business_login_credentials c where c.business_id = new.id and c.is_enabled)
    ) then
      raise exception 'Disable shop-terminal login and remove active team access before turning off staff access';
    end if;
    if v_business and 'residents' = any(v_removed) and (
      exists (select 1 from public.pg_residents r where r.business_id = new.id and r.status in ('ACTIVE', 'NOTICE'))
      or exists (select 1 from public.pg_rent_dues d where d.business_id = new.id and d.status = 'PENDING_CONFIRM')
    ) then
      raise exception 'Move out active residents and resolve pending rent claims before turning off PG residents';
    end if;
  end if;

  new.enabled_features := v_features;
  new.bookings_enabled := 'bookings' = any(v_features);
  if v_business then
    new.delivery_enabled := 'delivery' = any(v_features);
    new.fulfillment_capabilities := coalesce(new.fulfillment_capabilities, '{}'::jsonb) || jsonb_build_object(
      'appointments', new.bookings_enabled, 'delivery', new.delivery_enabled,
      'pickup', 'catalog' = any(v_features), 'queue', 'queue' = any(v_features)
    );
  end if;
  return new;
end;
$$;

revoke all on function public.sync_seller_features() from public, anon, authenticated;

create or replace function public.enforce_customer_daily_appointment_limit()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_count integer;
  v_day_start timestamptz;
begin
  if coalesce(new.is_walk_in, false) then
    return new;
  end if;

  if new.status in ('CANCELLED', 'REJECTED') then
    return new;
  end if;

  -- Walk-in counter payments and deliveries are not advance slot reservations.
  if new.fulfillment_type = 'DELIVERY' or coalesce(new.package_id, '') in ('walkin_cart', 'walkin_service') then
    return new;
  end if;

  v_day_start := date_trunc('day', new.scheduled_for at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';

  perform pg_advisory_xact_lock(hashtext(new.customer_user_id || '|' || v_day_start::text));

  select count(*)
    into v_count
    from public.appointments a
   where a.customer_user_id = new.customer_user_id
     and a.id is distinct from new.id
     and coalesce(a.is_walk_in, false) = false
     and a.fulfillment_type is distinct from 'DELIVERY'
     and coalesce(a.package_id, '') not in ('walkin_cart', 'walkin_service')
     and a.status not in ('CANCELLED', 'REJECTED')
     and a.scheduled_for >= v_day_start
     and a.scheduled_for <  v_day_start + interval '1 day';

  if v_count >= 5 then
    raise exception 'You''ve reached the limit of 5 bookings for this day. Please pick another date.';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_customer_daily_appointment_limit() from public, anon, authenticated;

create or replace function public.notify_on_appointment_created()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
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

  if new.target_type = 'BUSINESS' and new.package_id = 'walkin_cart' and new.target_owner_user_id is not null then
    insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
    values (
      new.target_owner_user_id,
      'APPOINTMENT',
      'Purchase to confirm',
      coalesce(new.customer_name, 'A customer') || ' bought ' || coalesce(new.package_name, 'items')
        || coalesce(' — ₹' || new.package_price::text, '')
        || case when new.payment_method = 'CASH' then ', paying cash' else ' by UPI' end
        || '. Confirm once you have received it.',
      v_link,
      jsonb_build_object(
        'appointmentId', new.id,
        'avatarUrl', new.customer_avatar,
        'actorName', new.customer_name,
        'serviceName', coalesce(new.package_name, 'Purchase'),
        'amount', new.package_price,
        'amountLabel', 'To confirm',
        'paymentMethod', new.payment_method,
        'statusPill', 'Verify',
        'tone', 'warning',
        'targetType', new.target_type,
        'targetId', new.target_id,
        'targetPackageKey', new.target_package_key
      ),
      new.target_type,
      new.target_id
    );
    return new;
  end if;

  if new.target_type = 'BUSINESS' and new.package_id = 'walkin_service' and new.target_owner_user_id is not null then
    insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
    values (
      new.target_owner_user_id,
      'APPOINTMENT',
      'Payment claim to verify',
      coalesce(new.customer_name, 'A customer') || ' submitted a claim for ' || coalesce(new.package_name, v_service_fallback)
        || coalesce(' — ₹' || new.package_price::text, '')
        || case when new.payment_method = 'CASH' then ' in cash' else ' by UPI' end
        || '. Confirm once you have received it.',
      '/business/' || new.target_id || '/manage/payments',
      jsonb_build_object(
        'appointmentId', new.id,
        'avatarUrl', new.customer_avatar,
        'actorName', new.customer_name,
        'serviceName', coalesce(new.package_name, v_service_fallback),
        'amount', new.package_price,
        'amountLabel', 'Claimed',
        'paymentMethod', new.payment_method,
        'statusPill', 'Verify',
        'tone', 'warning',
        'targetType', new.target_type,
        'targetId', new.target_id,
        'targetPackageKey', new.target_package_key
      ),
      new.target_type,
      new.target_id
    );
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
end;
$$;

revoke all on function public.notify_on_appointment_created() from public, anon, authenticated;

create or replace function public.appointment_create(
  p_target_type text,
  p_target_id text,
  p_scheduled_for timestamp with time zone,
  p_date_label text,
  p_time_label text,
  p_notes text default null,
  p_photo_url text default null,
  p_package_id text default null,
  p_package_name text default null,
  p_package_price numeric default null,
  p_items jsonb default null,
  p_fulfillment_type text default 'IN_STORE',
  p_delivery_address_line text default null,
  p_delivery_lat double precision default null,
  p_delivery_lng double precision default null,
  p_requested_delivery_window text default null,
  p_party_size integer default 1,
  p_target_package_key text default null,
  p_asap boolean default false
)
returns public.appointments
language plpgsql
security definer
set search_path = public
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
  if coalesce(p_party_size, 1) < 1 then raise exception 'INVALID_PARTY_SIZE'; end if;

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

  if p_fulfillment_type = 'DELIVERY' and p_target_type = 'BUSINESS' then
    if (v_items is null or jsonb_array_length(v_items) = 0) and p_package_id is not null then
      v_items := jsonb_build_array(jsonb_build_object('catalog_item_id', p_package_id, 'quantity', greatest(coalesce(p_party_size, 1), 1)));
    end if;
  end if;

  if p_target_type = 'BUSINESS' and v_items is not null and jsonb_array_length(v_items) > 0 then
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
      left join public.catalog_items ci on ci.id = x.catalog_item_id and ci.business_id = p_target_id;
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
end;
$$;

revoke all on function public.appointment_create(text, text, timestamp with time zone, text, text, text, text, text, text, numeric, jsonb, text, text, double precision, double precision, text, integer, text, boolean) from public, anon;
grant execute on function public.appointment_create(text, text, timestamp with time zone, text, text, text, text, text, text, numeric, jsonb, text, text, double precision, double precision, text, integer, text, boolean) to authenticated;

drop function if exists public.appointment_create_walk_in_payment(text, text, numeric, text, text, jsonb);

create or replace function public.appointment_create_walk_in_payment(
  p_target_id text,
  p_package_name text,
  p_package_price numeric,
  p_method text,
  p_reference text default null,
  p_items jsonb default null,
  p_operation text default 'RETAIL_PICKUP',
  p_client_claim_id uuid default null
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
       and ci.business_id = p_target_id;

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

    perform public.reserve_catalog_items(v_items);
  end if;

  return v_appointment;
end;
$$;

revoke all on function public.appointment_create_walk_in_payment(text, text, numeric, text, text, jsonb, text, uuid) from public, anon;
grant execute on function public.appointment_create_walk_in_payment(text, text, numeric, text, text, jsonb, text, uuid) to authenticated;

drop function if exists public.appointment_claim_payment(text, text, numeric, text);

create or replace function public.appointment_claim_payment(
  p_id text,
  p_method text,
  p_amount numeric default null,
  p_reference text default null,
  p_client_claim_id uuid default null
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
  if v_appointment.target_owner_user_id = v_uid then
    raise exception 'OWNER_CANNOT_SELF_PAY';
  end if;

  if p_client_claim_id is not null and v_appointment.client_claim_id is not distinct from p_client_claim_id
     and v_appointment.payment_status in ('PENDING_CONFIRM', 'PAID')
     and v_appointment.payment_method = p_method then
    return v_appointment;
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
         payment_reference = nullif(left(trim(coalesce(p_reference, '')), 200), ''),
         client_claim_id = coalesce(p_client_claim_id, client_claim_id)
   where id = p_id and payment_status in ('UNPAID', 'REJECTED')
   returning * into v_appointment;
  if not found then raise exception 'PAYMENT_ALREADY_CLAIMED'; end if;
  delete from public.appointment_payment_quotes where appointment_id = p_id;
  return v_appointment;
end;
$$;

revoke all on function public.appointment_claim_payment(text, text, numeric, text, uuid) from public, anon;
grant execute on function public.appointment_claim_payment(text, text, numeric, text, uuid) to authenticated;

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

  update public.appointments
     set payment_status = 'REJECTED',
         client_claim_id = null
   where id = p_id and payment_status = 'PENDING_CONFIRM'
   returning * into v_appointment;
  if not found then raise exception 'INVALID_TRANSITION'; end if;
  return v_appointment;
end;
$$;

revoke all on function public.appointment_reject_payment(text) from public, anon;
grant execute on function public.appointment_reject_payment(text) to authenticated;
