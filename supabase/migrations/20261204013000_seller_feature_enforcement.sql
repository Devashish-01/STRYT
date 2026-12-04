-- Keep open work and counted SKUs usable if the feature picker was already
-- used during the first stage of the rollout.
update public.businesses b
set enabled_features = array_append(b.enabled_features, 'inventory')
where b.features_configured and not ('inventory' = any(b.enabled_features))
  and exists (select 1 from public.catalog_items i where i.business_id = b.id and i.inventory_type = 'FINITE');

update public.providers p
set enabled_features = array_append(p.enabled_features, 'inventory')
where p.features_configured and not ('inventory' = any(p.enabled_features))
  and exists (select 1 from public.catalog_items i where i.provider_id = p.id and i.inventory_type = 'FINITE');

update public.businesses b
set enabled_features = array_append(b.enabled_features, 'leads')
where b.features_configured and not ('leads' = any(b.enabled_features)) and exists (
  select 1 from public.proposals p join public.requests r on r.id = p.request_id
  where p.responder_type = 'business' and p.responder_entity_id = b.id and p.status = 'SUBMITTED' and r.status = 'OPEN'
);

update public.providers p
set enabled_features = array_append(p.enabled_features, 'leads')
where p.features_configured and not ('leads' = any(p.enabled_features)) and exists (
  select 1 from public.proposals q join public.requests r on r.id = q.request_id
  where q.responder_type = 'provider' and q.responder_entity_id = p.id and q.status = 'SUBMITTED' and r.status = 'OPEN'
);

-- Called by the definer triggers below. Locking the listing serializes a
-- new feature write against an owner changing its feature set.
create function public.seller_feature_enabled_for_write(p_kind text, p_id text, p_feature text)
returns boolean
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_configured boolean;
  v_features text[];
begin
  if p_kind = 'business' then
    select b.features_configured, b.enabled_features into v_configured, v_features
    from public.businesses b where b.id = p_id for share;
  elsif p_kind = 'provider' then
    select p.features_configured, p.enabled_features into v_configured, v_features
    from public.providers p where p.id = p_id for share;
  end if;
  return not coalesce(v_configured, false) or coalesce(p_feature = any(v_features), false);
end;
$$;

revoke all on function public.seller_feature_enabled_for_write(text, text, text) from public, anon, authenticated;

create function public.require_seller_proposal_feature()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'UPDATE' then
    if new.responder_type is not distinct from old.responder_type
      and new.responder_entity_id is not distinct from old.responder_entity_id
      and new.responder_user_id is not distinct from old.responder_user_id then
      return new;
    end if;
  end if;
  if new.responder_type in ('business','provider')
    and not public.seller_feature_enabled_for_write(new.responder_type, new.responder_entity_id, 'leads') then
    raise exception 'Turn on customer requests and quotes before submitting a seller proposal';
  end if;
  return new;
end;
$$;

revoke all on function public.require_seller_proposal_feature() from public, anon, authenticated;
create trigger require_seller_proposal_feature
  before insert or update of responder_type, responder_entity_id, responder_user_id
  on public.proposals for each row execute function public.require_seller_proposal_feature();

-- Lead capture is optional telemetry. A declined capture must not break a
-- customer call, message, or the independent storefront Q&A feature.
create function public.filter_seller_lead_capture()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.business_id is not null and not public.seller_feature_enabled_for_write('business', new.business_id, 'leads') then
    return null;
  end if;
  if new.provider_id is not null and not public.seller_feature_enabled_for_write('provider', new.provider_id, 'leads') then
    return null;
  end if;
  return new;
end;
$$;

revoke all on function public.filter_seller_lead_capture() from public, anon, authenticated;
create trigger filter_seller_lead_capture before insert on public.leads
  for each row execute function public.filter_seller_lead_capture();

create policy seller_leads_visible on public.leads as restrictive for select
using (
  (business_id is null or public.seller_content_visible('business', business_id, 'leads'))
  and (provider_id is null or public.seller_content_visible('provider', provider_id, 'leads'))
);

create function public.guard_seller_catalog_inventory_mode()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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
$$;

revoke all on function public.guard_seller_catalog_inventory_mode() from public, anon, authenticated;
create trigger guard_seller_catalog_inventory_mode
  before insert or update of inventory_type, business_id, provider_id
  on public.catalog_items for each row execute function public.guard_seller_catalog_inventory_mode();
create trigger guard_seller_catalog_inventory_delete
  before delete on public.catalog_items for each row
  when (old.inventory_type = 'FINITE')
  execute function public.guard_seller_catalog_inventory_mode();

create function public.verify_seller_feature_disable()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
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
$$;

revoke all on function public.verify_seller_feature_disable() from public, anon, authenticated;
-- Alphabetical trigger order runs these after sync_*_seller_features has
-- normalized legacy flags and added the catalog prerequisite for inventory.
create trigger verify_business_seller_feature_disable
  before update of enabled_features on public.businesses
  for each row execute function public.verify_seller_feature_disable();
create trigger verify_provider_seller_feature_disable
  before update of enabled_features on public.providers
  for each row execute function public.verify_seller_feature_disable();
