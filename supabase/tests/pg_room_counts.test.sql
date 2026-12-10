-- Behaviour test for 20261210010000_pg_room_counts_without_stock_tracking.sql. Run AFTER the migration.
-- Runs entirely inside one transaction that ends in an error, so nothing is saved.
-- Passing looks like:  ERROR: ALL_PG_ROOM_COUNT_CHECKS_PASSED
create or replace function pg_temp.as_user(p_uid text) returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_uid, true);
end $f$;

create or replace function pg_temp.chk(p_ok boolean, p_msg text) returns void language plpgsql as $f$
begin
  if p_ok is not true then raise exception 'CHECK FAILED: %', p_msg; end if;
end $f$;

create or replace function pg_temp.err(p_sql text) returns text language plpgsql as $f$
begin
  execute p_sql;
  return null;
exception when others then
  return sqlerrm;
end $f$;

do $test$
declare
  v_biz text; v_owner text; v_e text;
begin
  -- A business with no counted items and no open work (which would block changing its features)
  -- stands in for a newly registered PG. A real PG listing is preferred when there is one.
  select b.id, b.owner_user_id into v_biz, v_owner
    from public.businesses b
   where b.status in ('ACTIVE', 'PENDING') and b.owner_user_id is not null
     and not exists (select 1 from public.catalog_items i where i.business_id = b.id and i.inventory_type = 'FINITE')
     and not exists (select 1 from public.bulk_deals d where d.business_id = b.id)
     and not exists (select 1 from public.appointments a where a.target_id = b.id and (a.status in ('PENDING', 'ACCEPTED') or a.payment_status = 'PENDING_CONFIRM'))
     and not exists (select 1 from public.queue_tokens q where q.business_id = b.id and (q.status in ('WAITING', 'CALLED') or q.payment_status = 'PENDING_CONFIRM'))
     and not exists (select 1 from public.custom_payments c where c.target_id = b.id and c.status = 'PENDING_CONFIRM')
     and not exists (select 1 from public.business_access_sessions s where s.business_id = b.id and s.status in ('ACTIVE', 'PENDING'))
     and not exists (select 1 from public.business_login_credentials c where c.business_id = b.id and c.is_enabled)
     and not exists (select 1 from public.proposals p where p.responder_entity_id = b.id and p.status = 'SUBMITTED')
   order by (b.package_key = 'stay') desc, b.created_at limit 1;
  perform pg_temp.chk(v_biz is not null, 'a business without counted items exists');

  -- Exactly what onboarding gives a new PG: residents + catalog, no stock tracking.
  update public.businesses
     set features_configured = true,
         enabled_features = array['bookings', 'catalog', 'payments', 'portfolio', 'qna', 'residents']
   where id = v_biz;

  -- The owner adds a room tier with a bed count, through the same table write the app makes.
  execute 'set local role authenticated';
  perform pg_temp.as_user(v_owner);
  v_e := pg_temp.err(format(
    'insert into public.catalog_items (business_id, name, price, inventory_type, quantity, stock_status) values (%L, %L, 6500, %L, 4, %L)',
    v_biz, 'Double sharing', 'FINITE', 'IN_STOCK'));
  perform pg_temp.chk(v_e is null, 'a PG without stock tracking can add a counted room (' || coalesce(v_e, '') || ')');
  execute 'reset role';
  perform pg_temp.chk(exists (select 1 from public.catalog_items where business_id = v_biz and name = 'Double sharing' and inventory_type = 'FINITE' and quantity = 4),
    'the room is saved with its bed count');

  -- Turning off PG residents would strand that count: refused while stock tracking is off.
  v_e := pg_temp.err(format(
    'update public.businesses set enabled_features = array[''bookings'', ''catalog'', ''payments''] where id = %L', v_biz));
  perform pg_temp.chk(v_e = 'Switch counted catalog items to always available before turning off stock tracking',
    'residents cannot be turned off while counted rooms rely on it (' || coalesce(v_e, 'it worked') || ')');

  -- With stock tracking on, residents can go (the count is still covered).
  v_e := pg_temp.err(format(
    'update public.businesses set enabled_features = array[''bookings'', ''catalog'', ''inventory'', ''payments''] where id = %L', v_biz));
  perform pg_temp.chk(v_e is null, 'swapping residents for stock tracking is allowed (' || coalesce(v_e, '') || ')');

  -- A shop with neither feature still cannot set a finite quantity.
  delete from public.catalog_items where business_id = v_biz and name = 'Double sharing';
  update public.businesses set enabled_features = array['bookings', 'catalog'] where id = v_biz;
  v_e := pg_temp.err(format(
    'insert into public.catalog_items (business_id, name, price, inventory_type, quantity) values (%L, %L, 100, %L, 3)',
    v_biz, 'Counted thing', 'FINITE'));
  perform pg_temp.chk(v_e = 'Turn on stock tracking before setting a finite quantity',
    'without stock tracking or residents a count is still refused (' || coalesce(v_e, 'it worked') || ')');

  raise exception 'ALL_PG_ROOM_COUNT_CHECKS_PASSED';
end $test$;
