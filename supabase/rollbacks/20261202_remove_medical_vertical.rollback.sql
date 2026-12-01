-- Rollback for 20261202_remove_medical_vertical.sql

update public.categories
set status = 'ACTIVE'
where (id = 'c-health' or id like 'c-health-%' or parent_id = 'c-health')
  and status = 'DELETED';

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
          'clinic','diagnostics','vet','pharmacy','dining','takeaway','salon',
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
