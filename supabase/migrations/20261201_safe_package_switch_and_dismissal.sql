-- ============================================================
-- Phase 3 — Safe Package Switching, Audit Log & Persistent Dismissal
-- ============================================================

alter table public.businesses
  add column if not exists package_mismatch_dismissed_category text;

create table if not exists public.package_switch_audit (
  id uuid primary key default gen_random_uuid(),
  business_id text not null references public.businesses(id) on delete cascade,
  actor_user_id text not null,
  old_package_key text,
  new_package_key text not null,
  reason text,
  open_orders_count integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.package_switch_audit enable row level security;

drop policy if exists read_package_switch_audit on public.package_switch_audit;
create policy read_package_switch_audit on public.package_switch_audit
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.businesses b
      where b.id = business_id
        and (
          b.owner_user_id = (select auth.uid())::text
          or public.has_business_full_access(b.id, (select auth.uid())::text)
        )
    )
  );

create or replace function public.business_switch_package(
  p_business_id text,
  p_package_key text,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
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
    p_business_id, v_uid, v_old_pkg, p_package_key, nullif(left(trim(coalesce(p_reason, '')), 240), ''), v_open_count
  );

  return jsonb_build_object(
    'oldPackageKey', v_old_pkg,
    'newPackageKey', p_package_key,
    'openOrdersCount', v_open_count
  );
end
$function$;

revoke all on function public.business_switch_package(text, text, text) from public, anon;
grant execute on function public.business_switch_package(text, text, text) to authenticated;

create or replace function public.dismiss_business_package_mismatch(
  p_business_id text,
  p_category_signature text
)
returns void
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_uid text := (select auth.uid())::text;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED';
  end if;

  update public.businesses b
  set package_mismatch_dismissed_category = nullif(left(trim(coalesce(p_category_signature, '')), 120), '')
  where b.id = p_business_id
    and b.deleted_at is null
    and (
      b.owner_user_id = v_uid
      or public.has_business_full_access(b.id, v_uid)
      or public.is_admin()
    );

  if not found then
    raise exception 'NOT_ALLOWED';
  end if;
end
$function$;

revoke all on function public.dismiss_business_package_mismatch(text, text) from public, anon;
grant execute on function public.dismiss_business_package_mismatch(text, text) to authenticated;
