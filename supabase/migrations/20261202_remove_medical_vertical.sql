-- Remove medical/healthcare/pharmacy/diagnostics/veterinary vertical for Google Play Store launch.
-- Keeps fitness/gym/yoga and salon/spa untouched.

-- 1. Deactivate health categories & subcategories (keeps foreign keys intact for historical rows).
update public.categories
set status = 'DELETED'
where (id = 'c-health' or id like 'c-health-%' or parent_id = 'c-health')
  and status is distinct from 'DELETED';

-- 2a. Soft-delete medical demo & c-health businesses.
update public.businesses
set
  status = 'DELETED',
  deleted_at = coalesce(deleted_at, now()),
  owner_enabled = false
where (
  id in ('b_demo_clinic', 'b_demo_pharmacy', 'b_demo_diagnostics', 'b_demo_vet')
  or category_id = 'c-health'
  or category_id like 'c-health-%'
  or (category_id is null and package_key in ('clinic', 'diagnostics', 'pharmacy', 'vet'))
)
and (status is distinct from 'DELETED' or owner_enabled is distinct from false or deleted_at is null);

-- 2b. Re-map any non-medical business (e.g. kirana test store) that has a leftover medical package_key.
update public.businesses
set
  package_key = case
    when category_id like 'c-retail%' then 'shop'
    when category_id like 'c-food%' then 'dining'
    when category_id like 'c-fit%' then 'fitness'
    when category_id like 'c-beauty%' then 'salon'
    when category_id like 'c-learn%' then 'learning'
    when category_id like 'c-events%' then 'events'
    when category_id like 'c-home%' then 'homeservice'
    else 'generic'
  end,
  operating_model = case
    when operating_model = 'HEALTHCARE_CONSULT' then 'RETAIL_COMMERCE'
    else operating_model
  end
where package_key in ('clinic', 'diagnostics', 'pharmacy', 'vet')
  and deleted_at is null
  and coalesce(category_id, '') <> 'c-health'
  and coalesce(category_id, '') not like 'c-health-%';

-- 3a. Soft-delete medical demo & c-health providers.
update public.providers
set
  status = 'DELETED',
  deleted_at = coalesce(deleted_at, now()),
  owner_enabled = false
where (
  id = 'p_demo_u1'
  or category_id = 'c-health'
  or category_id like 'c-health-%'
  or (category_id is null and package_key in ('clinic', 'diagnostics', 'pharmacy', 'vet'))
)
and (status is distinct from 'DELETED' or owner_enabled is distinct from false or deleted_at is null);

-- 3b. Re-map any non-medical provider that has a leftover medical package_key.
update public.providers
set
  package_key = case
    when category_id like 'c-fit%' then 'fitness'
    when category_id like 'c-beauty%' then 'salon'
    when category_id like 'c-learn%' then 'learning'
    when category_id like 'c-events%' then 'events'
    when category_id like 'c-home%' then 'homeservice'
    else 'generic'
  end
where package_key in ('clinic', 'diagnostics', 'pharmacy', 'vet')
  and deleted_at is null
  and coalesce(category_id, '') <> 'c-health'
  and coalesce(category_id, '') not like 'c-health-%';

-- 4. Normalize any legacy CLINIC_VISIT fulfillment values on bulk deals & requests.
update public.bulk_deals
set fulfillment_type = 'STORE_PICKUP'
where fulfillment_type = 'CLINIC_VISIT';

update public.requests
set fulfillment_type = 'STORE_PICKUP'
where fulfillment_type = 'CLINIC_VISIT';

-- 5. If 20261201_safe_package_switch_and_dismissal is already applied, restrict
--    business_switch_package to non-medical packages only.
do $$
begin
  if to_regclass('public.package_switch_audit') is not null
     and exists (
       select 1
       from pg_proc p
       where p.pronamespace = 'public'::regnamespace
         and p.proname = 'business_switch_package'
     )
  then
    execute $fn$
      create or replace function public.business_switch_package(
        p_business_id text,
        p_package_key text,
        p_reason text default null
      )
      returns jsonb
      language plpgsql
      security definer
      set search_path = public
      as $body$
      declare
        v_uid text := (select auth.uid())::text;
        v_old_pkg text;
        v_open_count integer := 0;
      begin
        if v_uid is null then
          raise exception 'UNAUTHENTICATED';
        end if;

        if p_package_key not in (
          'dining','takeaway','salon',
          'shop','homeservice','learning','fitness','professional','events','generic'
        ) then
          raise exception 'INVALID_PACKAGE_KEY';
        end if;

        select b.package_key
        into v_old_pkg
        from public.businesses b
        where b.id = p_business_id
          and b.deleted_at is null
          and (
            b.owner_user_id = v_uid
            or public.has_business_full_access(b.id, v_uid)
            or public.is_admin()
          )
        for update;

        if not found then
          raise exception 'NOT_ALLOWED';
        end if;

        select count(*)
        into v_open_count
        from public.appointments a
        where a.target_id = p_business_id
          and a.target_type = 'BUSINESS'
          and a.status in ('PENDING', 'ACCEPTED');

        update public.businesses
        set package_key = p_package_key,
            package_mismatch_dismissed_category = null
        where id = p_business_id;

        insert into public.package_switch_audit (
          business_id, actor_user_id, old_package_key, new_package_key, reason, open_orders_count
        ) values (
          p_business_id, v_uid, v_old_pkg, p_package_key, p_reason, v_open_count
        );

        return jsonb_build_object(
          'ok', true,
          'oldPackageKey', v_old_pkg,
          'newPackageKey', p_package_key,
          'openOrdersCount', v_open_count
        );
      end;
      $body$;
    $fn$;

    revoke all on function public.business_switch_package(text, text, text) from public, anon;
    grant execute on function public.business_switch_package(text, text, text) to authenticated;
  end if;
end $$;
