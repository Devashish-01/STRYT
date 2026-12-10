-- Rollback for 20261210010000_pg_room_counts_without_stock_tracking.sql.
-- Restores both functions exactly as they were live on staging and production on 2026-12-10
-- (read with pg_get_functiondef; md5 equal on both projects). After a rollback, PG owners without
-- stock tracking can no longer save counted rooms again.

create or replace function public.guard_seller_catalog_inventory_mode()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_changes_reservation boolean := false;
begin
  if tg_op = 'UPDATE' then
    if new.inventory_type is not distinct from old.inventory_type
      and new.business_id is not distinct from old.business_id
      and new.provider_id is not distinct from old.provider_id then
      return new;
    end if;
    v_changes_reservation := old.inventory_type = 'FINITE' or new.inventory_type = 'FINITE';
  elsif tg_op = 'DELETE' then
    -- Direct SKU removal is guarded. The listing's FK cascade still has to
    -- complete during account cleanup.
    if pg_trigger_depth() > 1 then return old; end if;
    v_changes_reservation := true;
  end if;

  -- Changing mode in either direction would make reservation and release
  -- use different rules for the same order. Qty-only reserve/release writes
  -- do not enter this trigger.
  if v_changes_reservation then
    if exists (
      select 1 from public.appointment_items i
      join public.appointments a on a.id = i.appointment_id
      where i.catalog_item_id = old.id and a.status in ('PENDING','ACCEPTED') and (
        (a.target_type = 'BUSINESS' and a.target_id = old.business_id)
        or (a.target_type = 'PROVIDER' and a.target_id = old.provider_id)
      )
    ) then
      raise exception 'Finish active orders for this item before changing stock tracking or deleting it';
    end if;
  end if;

  if tg_op = 'DELETE' then return old; end if;
  if new.inventory_type = 'FINITE' then
    if (new.business_id is not null and not public.seller_feature_enabled_for_write('business', new.business_id, 'inventory'))
      or (new.provider_id is not null and not public.seller_feature_enabled_for_write('provider', new.provider_id, 'inventory')) then
      raise exception 'Turn on stock tracking before setting a finite quantity';
    end if;
  end if;
  return new;
end;
$function$;
revoke all on function public.guard_seller_catalog_inventory_mode() from public, anon, authenticated;

create or replace function public.verify_seller_feature_disable()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_business boolean := tg_table_name = 'businesses';
  v_kind text := case when tg_table_name = 'businesses' then 'business' else 'provider' end;
begin
  if old.enabled_features is not distinct from new.enabled_features then return new; end if;

  if 'inventory' = any(old.enabled_features) and not ('inventory' = any(new.enabled_features)) and exists (
    select 1 from public.catalog_items i where i.inventory_type = 'FINITE'
      and ((v_business and i.business_id = new.id) or (not v_business and i.provider_id = new.id))
  ) then
    raise exception 'Switch counted catalog items to always available before turning off stock tracking';
  end if;

  if 'leads' = any(old.enabled_features) and not ('leads' = any(new.enabled_features)) and exists (
    select 1 from public.proposals p join public.requests r on r.id = p.request_id
    where p.responder_type = v_kind and p.responder_entity_id = new.id and p.status = 'SUBMITTED' and r.status = 'OPEN'
  ) then
    raise exception 'Resolve open quotes before turning off customer requests and quotes';
  end if;

  return new;
end;
$function$;
revoke all on function public.verify_seller_feature_disable() from public, anon, authenticated;
