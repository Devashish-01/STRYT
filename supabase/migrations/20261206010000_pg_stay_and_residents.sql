-- ============================================================================
-- STRYT — PG & Hostel Management ("stay" package + "residents" seller feature)
-- ============================================================================

-- 1. Extend package_key CHECK constraints & business_switch_package to include 'stay'
--    (keeps historical medical keys on DELETED rows intact; medical listings remain blocked in app/moderation)
alter table public.categories drop constraint if exists categories_package_key_check;
alter table public.categories
  add constraint categories_package_key_check
  check (package_key is null or package_key in (
    'clinic','diagnostics','vet','pharmacy','dining','takeaway','salon',
    'shop','homeservice','learning','fitness','professional','events','stay','generic'
  ));

alter table public.businesses drop constraint if exists businesses_package_key_check;
alter table public.businesses
  add constraint businesses_package_key_check
  check (package_key is null or package_key in (
    'clinic','diagnostics','vet','pharmacy','dining','takeaway','salon',
    'shop','homeservice','learning','fitness','professional','events','stay','generic'
  ));

alter table public.providers drop constraint if exists providers_package_key_check;
alter table public.providers
  add constraint providers_package_key_check
  check (package_key is null or package_key in (
    'clinic','diagnostics','vet','pharmacy','dining','takeaway','salon',
    'shop','homeservice','learning','fitness','professional','events','stay','generic'
  ));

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
          'shop','homeservice','learning','fitness','professional','events','stay','generic'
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

-- 2. Seed PG & Hostels category tree
insert into public.categories (id, parent_id, name, slug, kind, icon, color, status, package_key)
values
  ('c-stay', null, 'PG & Hostels', 'pg-hostels', 'BUSINESS', '🏠', 'var(--blue-500)', 'ACTIVE', 'stay'),
  ('c-stay-boys', 'c-stay', 'Boys PG', 'boys-pg', 'BUSINESS', '🛏️', 'var(--blue-500)', 'ACTIVE', 'stay'),
  ('c-stay-girls', 'c-stay', 'Girls PG', 'girls-pg', 'BUSINESS', '🛏️', 'var(--blue-500)', 'ACTIVE', 'stay'),
  ('c-stay-coliving', 'c-stay', 'Co-living & Shared', 'coliving-shared', 'BUSINESS', '🏢', 'var(--blue-500)', 'ACTIVE', 'stay'),
  ('c-stay-hostel', 'c-stay', 'Student Hostel', 'student-hostel', 'BUSINESS', '🎒', 'var(--blue-500)', 'ACTIVE', 'stay')
on conflict (id) do update set
  parent_id = excluded.parent_id,
  name = excluded.name,
  slug = excluded.slug,
  kind = excluded.kind,
  icon = excluded.icon,
  color = excluded.color,
  status = 'ACTIVE',
  package_key = excluded.package_key;

-- 3. Resident & Rent Ledger Tables
create table if not exists public.pg_residents (
  id uuid primary key default gen_random_uuid(),
  business_id text not null references public.businesses(id) on delete cascade,
  catalog_item_id text references public.catalog_items(id) on delete set null,
  user_id text references public.users(id) on delete set null,
  resident_name text not null,
  resident_phone text not null,
  room_label text not null,
  bed_label text,
  monthly_rent integer not null check (monthly_rent >= 0),
  deposit_amount integer not null default 0 check (deposit_amount >= 0),
  due_day smallint not null default 5 check (due_day between 1 and 28),
  move_in_date date not null default current_date,
  move_out_date date,
  invite_code text,
  link_status text not null default 'UNLINKED' check (link_status in ('UNLINKED', 'INVITED', 'LINKED', 'DECLINED')),
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'NOTICE', 'MOVED_OUT')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists pg_residents_business_status_idx
  on public.pg_residents (business_id, status, room_label);

create index if not exists pg_residents_user_status_idx
  on public.pg_residents (user_id, status)
  where user_id is not null;

create index if not exists pg_residents_phone_unlinked_idx
  on public.pg_residents (resident_phone)
  where user_id is null and status in ('ACTIVE', 'NOTICE');

create unique index if not exists pg_residents_active_user_per_pg_uidx
  on public.pg_residents (business_id, user_id)
  where user_id is not null and status in ('ACTIVE', 'NOTICE');

create unique index if not exists pg_residents_invite_code_uidx
  on public.pg_residents (upper(invite_code))
  where invite_code is not null;

create table if not exists public.pg_rent_dues (
  id uuid primary key default gen_random_uuid(),
  resident_id uuid not null references public.pg_residents(id) on delete cascade,
  business_id text not null references public.businesses(id) on delete cascade,
  billing_month text not null check (billing_month ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  title text not null default 'Monthly Rent',
  amount integer not null check (amount > 0),
  due_date date not null,
  status text not null default 'UNPAID' check (status in ('UNPAID', 'PENDING_CONFIRM', 'PAID', 'WAIVED')),
  payment_method text check (payment_method in ('UPI', 'CASH')),
  reference text,
  claimed_by_user_id text references public.users(id) on delete set null,
  claimed_at timestamptz,
  confirmed_by_user_id text references public.users(id) on delete set null,
  confirmed_at timestamptz,
  rejection_reason text,
  created_at timestamptz not null default now(),
  unique (resident_id, billing_month, title)
);

create index if not exists pg_rent_dues_business_month_idx
  on public.pg_rent_dues (business_id, billing_month, status);

create index if not exists pg_rent_dues_resident_idx
  on public.pg_rent_dues (resident_id, billing_month desc);

create table if not exists public.pg_tickets (
  id uuid primary key default gen_random_uuid(),
  business_id text not null references public.businesses(id) on delete cascade,
  resident_id uuid not null references public.pg_residents(id) on delete cascade,
  created_by_user_id text not null references public.users(id) on delete cascade,
  category text not null default 'MAINTENANCE' check (category in ('MAINTENANCE', 'CLEANING', 'WIFI', 'FOOD', 'OTHER')),
  title text not null,
  description text,
  status text not null default 'OPEN' check (status in ('OPEN', 'IN_PROGRESS', 'RESOLVED')),
  resolution_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists pg_tickets_business_status_idx
  on public.pg_tickets (business_id, status, created_at desc);

create index if not exists pg_tickets_resident_idx
  on public.pg_tickets (resident_id, created_at desc);

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.pg_residents;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.pg_rent_dues;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.pg_tickets;
    exception when duplicate_object then null;
    end;
  end if;
end $$;

-- RLS: strictly scoped to PG owner/residents-delegate and the linked resident.
-- Writes go exclusively through SECURITY DEFINER RPCs below.
alter table public.pg_residents enable row level security;
revoke all on public.pg_residents from public, anon, authenticated;
grant select on public.pg_residents to authenticated;

drop policy if exists pg_residents_select on public.pg_residents;
create policy pg_residents_select on public.pg_residents
  for select to authenticated
  using (
    user_id = (select auth.uid())::text
    or public.has_business_scope(business_id, (select auth.uid())::text, 'residents')
  );

alter table public.pg_rent_dues enable row level security;
revoke all on public.pg_rent_dues from public, anon, authenticated;
grant select on public.pg_rent_dues to authenticated;

drop policy if exists pg_rent_dues_select on public.pg_rent_dues;
create policy pg_rent_dues_select on public.pg_rent_dues
  for select to authenticated
  using (
    public.has_business_scope(business_id, (select auth.uid())::text, 'residents')
    or exists (
      select 1 from public.pg_residents r
      where r.id = pg_rent_dues.resident_id
        and r.user_id = (select auth.uid())::text
    )
  );

alter table public.pg_tickets enable row level security;
revoke all on public.pg_tickets from public, anon, authenticated;
grant select on public.pg_tickets to authenticated;

drop policy if exists pg_tickets_select on public.pg_tickets;
create policy pg_tickets_select on public.pg_tickets
  for select to authenticated
  using (
    public.has_business_scope(business_id, (select auth.uid())::text, 'residents')
    or exists (
      select 1 from public.pg_residents r
      where r.id = pg_tickets.resident_id
        and r.user_id = (select auth.uid())::text
    )
  );

-- 4. Update seller_enabled_features whitelist & disable guard to support 'residents'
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

-- 5. Route PG business notifications to 'residents' team scope & 12h digest
create or replace function private.notification_business_scope(p_type text, p_link text, p_metadata jsonb)
returns text language sql immutable set search_path = public
as $$
  select case
    when p_type in ('PG_RENT_CLAIM', 'PG_TICKET', 'PG_RESIDENT_INVITE')
      or p_link ~ '/manage/residents([/?#]|$)' then 'residents'
    when p_type in ('PAYMENT_CLAIM', 'CUSTOM_PAYMENT_RECEIVED', 'BULK_DEAL_DEPOSIT_CLAIMED')
      or p_metadata->'actions' ?| array['CONFIRM_PAYMENT', 'CONFIRM_CUSTOM_PAYMENT'] then 'money'
    when p_type = 'QUEUE_UPDATE' or p_link ~ '/manage/queue([/?#]|$)' then 'queue'
    when p_type in ('APPOINTMENT', 'DELIVERY') then 'appointments'
    when p_type in ('BULK_DEAL', 'BULK_DEAL_PLEDGE') then 'catalog'
    when p_type in ('QNA', 'REQUEST', 'NEARBY_REQUEST', 'CHAT', 'MESSAGE') then 'leads'
    else null
  end;
$$;
revoke all on function private.notification_business_scope(text, text, jsonb) from public, anon, authenticated;
grant execute on function private.notification_business_scope(text, text, jsonb) to service_role;

-- 6. Widen ALL FOUR team scope writers to accept 'residents' (keeps businessAccess.scopes.test.ts in sync)
create or replace function public.update_team_member_scopes(p_session_id uuid, p_scopes text[])
 returns void
 language plpgsql
 security definer
 set search_path = public
as $function$
declare
  v_uid text := auth.uid()::text;
  v_scopes text[] := coalesce((select array_agg(distinct s) from unnest(p_scopes) as s
                                 where s in ('appointments','queue','catalog','leads','delivery','money','residents')), '{}');
  v_grantee text;
  v_biz_name text;
  v_biz_id text;
  v_meta jsonb;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  update public.business_access_sessions s
     set scopes = case when s.access_level = 'FULL'
       then array_remove(s.scopes, 'delivery') || case when 'delivery' = any(v_scopes) then array['delivery']::text[] else '{}'::text[] end
       else v_scopes end
    from public.businesses b
   where s.id = p_session_id and b.id = s.business_id and b.owner_user_id = v_uid
     and s.status = 'ACTIVE' and (s.expires_at is null or s.expires_at > now())
     and (s.access_level = 'FULL' or cardinality(v_scopes) > 0)
  returning s.grantee_user_id, b.name, b.id into v_grantee, v_biz_name, v_biz_id;
  if not found then raise exception 'NOT_ALLOWED'; end if;

  v_meta := jsonb_build_object(
    'businessId', v_biz_id,
    'businessName', coalesce(v_biz_name, 'a business'),
    'scopes', v_scopes,
    'statusPill', 'Access Updated',
    'tone', 'warning',
    'actions', jsonb_build_array('SWITCH_BUSINESS')
  );

  begin
    insert into public.notifications (
      user_id, type, title, body, deep_link, metadata, entity_type, entity_id
    ) values (
      v_grantee,
      'BUSINESS_ACCESS',
      'Access updated',
      'Your access to ' || coalesce(v_biz_name, 'a business') || ' was updated by the owner.',
      '/account/business-access',
      v_meta,
      'BUSINESS',
      v_biz_id
    );
  exception when others then null; end;
end $function$;
revoke all on function public.update_team_member_scopes(uuid, text[]) from public, anon;
grant execute on function public.update_team_member_scopes(uuid, text[]) to authenticated;

create or replace function public.grant_team_access(p_business_id text, p_identifier text, p_scopes text[])
 returns table(session_id uuid, grantee_name text)
 language plpgsql
 security definer
 set search_path = public
as $function$
declare
  v_uid text := auth.uid()::text;
  v_target text;
  v_name text;
  v_biz_name text;
  v_scopes text[] := coalesce((select array_agg(distinct s) from unnest(p_scopes) as s
                                 where s in ('appointments','queue','catalog','leads','delivery','money','residents')), '{}');
  v_session_id uuid;
  v_meta jsonb;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if not exists (select 1 from public.businesses where id = p_business_id and owner_user_id = v_uid) then
    raise exception 'NOT_ALLOWED';
  end if;

  select name into v_biz_name from public.businesses where id = p_business_id;

  select id, coalesce(name, alias, 'User')
    into v_target, v_name
    from public.users
   where lower(phone) = lower(p_identifier)
      or lower(alias) = lower(p_identifier)
      or id = p_identifier
   limit 1;

  if v_target is null then raise exception 'USER_NOT_FOUND'; end if;
  if v_target = v_uid then raise exception 'CANNOT_GRANT_TO_SELF'; end if;
  if array_length(v_scopes, 1) is null then raise exception 'Pick at least one section to grant access to.'; end if;

  perform pg_advisory_xact_lock(hashtextextended(p_business_id || ':' || v_target, 0));

  insert into public.business_access_sessions
    (business_id, grantee_user_id, status, decided_at, expires_at, access_level, scopes, source)
  values (p_business_id, v_target, 'ACTIVE', now(), null, 'SCOPED', v_scopes, 'GRANT')
  on conflict (business_id, grantee_user_id) where source = 'GRANT' and status in ('PENDING', 'ACTIVE')
  do update set status = 'ACTIVE', decided_at = now(), expires_at = null,
    access_level = excluded.access_level, scopes = excluded.scopes
  returning id into v_session_id;

  v_meta := jsonb_build_object(
    'businessId', p_business_id,
    'businessName', coalesce(v_biz_name, 'a business'),
    'scopes', v_scopes,
    'statusPill', 'Team Access',
    'tone', 'brand',
    'actions', jsonb_build_array('SWITCH_BUSINESS')
  );

  begin
    insert into public.notifications (
      user_id, type, title, body, deep_link, metadata, entity_type, entity_id
    ) values (
      v_target,
      'BUSINESS_ACCESS',
      'Team access granted',
      'You can now help manage ' || coalesce(v_biz_name, 'a business') || ' from Switch account.',
      '/account/business-access',
      v_meta,
      'BUSINESS',
      p_business_id
    );
  exception when others then null; end;

  session_id := v_session_id;
  grantee_name := coalesce(v_name, 'User');
  return next;
end $function$;
revoke all on function public.grant_team_access(text, text, text[]) from public, anon;
grant execute on function public.grant_team_access(text, text, text[]) to authenticated;

create or replace function public.grant_team_member_access(p_business_id text, p_identifier text, p_scopes text[])
 returns table(session_id uuid, grantee_name text)
 language plpgsql
 security definer
 set search_path = public
as $function$
declare
  v_uid      text := auth.uid()::text;
  v_target   text;
  v_name     text;
  v_ident    text := trim(p_identifier);
  v_digits   text := regexp_replace(v_ident, '\D', '', 'g');
  v_biz_name text;
  v_session_id uuid;
  v_scopes   text[] := coalesce((select array_agg(distinct s) from unnest(p_scopes) as s
                                   where s in ('appointments','queue','catalog','leads','delivery','money','residents')), '{}');
begin
  if v_uid is null then raise exception 'Sign in to your STRYT account first.'; end if;
  if array_length(v_scopes, 1) is null then raise exception 'Pick at least one section to grant access to.'; end if;

  select b.name into v_biz_name from public.businesses b
   where b.id = p_business_id and b.owner_user_id = v_uid;
  if v_biz_name is null then raise exception 'Only the business owner can add team members.'; end if;

  if v_ident ~ '@.*\.' then
    select id, name into v_target, v_name from public.users where lower(email) = lower(v_ident) limit 1;
  elsif regexp_replace(v_ident, '[\s\-+]', '', 'g') ~ '^\d{6,}$' then
    select id, name into v_target, v_name from public.users
     where regexp_replace(coalesce(phone, ''), '\D', '', 'g') like '%' || right(v_digits, 10)
     limit 1;
  else
    select id, name into v_target, v_name from public.users
     where lower(alias) = lower(ltrim(v_ident, '@'))
     limit 1;
  end if;

  if v_target is null then
    raise exception 'No STRYT account found for that mobile number, email, or username.';
  end if;
  if v_target = v_uid then
    raise exception 'You already own this business.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_business_id || ':' || v_target, 0));

  insert into public.business_access_sessions
    (business_id, grantee_user_id, status, decided_at, expires_at, access_level, scopes, source)
  values (p_business_id, v_target, 'ACTIVE', now(), null, 'SCOPED', v_scopes, 'GRANT')
  on conflict (business_id, grantee_user_id) where source = 'GRANT' and status in ('PENDING', 'ACTIVE')
  do update set status = 'ACTIVE', decided_at = now(), expires_at = null,
    access_level = excluded.access_level, scopes = excluded.scopes
  returning id into v_session_id;

  begin
    insert into public.notifications (user_id, type, title, body, deep_link, entity_type, entity_id)
    values (v_target, 'BUSINESS_ACCESS', 'Team access granted',
            'You can now help manage ' || coalesce(v_biz_name, 'a business') || ' from Switch account.',
            '/account/business-access', 'BUSINESS', p_business_id);
  exception when others then null; end;

  session_id := v_session_id;
  grantee_name := coalesce(v_name, 'User');
  return next;
end $function$;
revoke all on function public.grant_team_member_access(text, text, text[]) from public, anon;
grant execute on function public.grant_team_member_access(text, text, text[]) to authenticated;

create or replace function public.set_business_login(p_business_id text, p_login_id text, p_password text, p_require_approval boolean, p_session_hours integer, p_enabled boolean, p_access_level text default 'SCOPED'::text, p_scopes text[] default '{appointments,queue,catalog,leads}'::text[])
 returns void
 language plpgsql
 security definer
 set search_path = public, extensions
as $function$
declare
  v_uid text := auth.uid()::text;
  v_scopes text[];
  v_level text;
  v_login text := lower(trim(coalesce(p_login_id, '')));
  v_bphone text;
  v_uphone text;
  v_biz_name text;
  r record;
begin
  if v_uid is null then raise exception 'Not authenticated'; end if;
  select b.name into v_biz_name from public.businesses b where b.id = p_business_id and b.owner_user_id = v_uid;
  if not found then
    raise exception 'Only the business owner can set login access.';
  end if;

  if v_login = '' then raise exception 'Login id required'; end if;
  if v_login ~ '^[0-9]+$' then
    if length(v_login) <> 10 then
      raise exception 'A numeric login id must be your 10-digit mobile number';
    end if;
    select regexp_replace(coalesce(b.phone, ''), '\D', '', 'g'),
           regexp_replace(coalesce(u.phone, ''), '\D', '', 'g')
      into v_bphone, v_uphone
      from public.businesses b
      left join public.users u on u.id = b.owner_user_id
     where b.id = p_business_id;
    if right(coalesce(v_bphone, ''), 10) <> v_login and right(coalesce(v_uphone, ''), 10) <> v_login then
      raise exception 'A number can only be your own mobile number';
    end if;
  elsif v_login !~ '^[a-z0-9._-]{4,40}$' or v_login !~ '[a-z]' then
    raise exception 'Use 4-40 letters/numbers (with at least one letter), or your own mobile number';
  end if;

  v_level := case when p_access_level = 'FULL' then 'FULL' else 'SCOPED' end;
  v_scopes := coalesce((select array_agg(distinct s) from unnest(p_scopes) as s
                         where s in ('appointments','queue','catalog','leads','delivery','money','residents')), '{}');
  if v_level = 'SCOPED' and array_length(v_scopes, 1) is null then
    v_scopes := array['appointments','queue','catalog','leads'];
  end if;

  insert into public.business_login_credentials (
    business_id, login_id, password_hash, require_approval, session_hours, is_enabled,
    access_level, scopes, updated_at
  )
  values (
    p_business_id, v_login,
    case when coalesce(p_password, '') <> '' then crypt(p_password, gen_salt('bf')) else '' end,
    p_require_approval, greatest(1, least(p_session_hours, 720)), p_enabled,
    v_level, v_scopes, now()
  )
  on conflict (business_id) do update set
    login_id = excluded.login_id,
    password_hash = case when coalesce(p_password, '') <> '' then crypt(p_password, gen_salt('bf')) else public.business_login_credentials.password_hash end,
    require_approval = excluded.require_approval,
    session_hours = excluded.session_hours,
    is_enabled = excluded.is_enabled,
    access_level = excluded.access_level,
    scopes = excluded.scopes,
    updated_at = now();

  if p_enabled is false then
    for r in
      update public.business_access_sessions
         set status = 'REVOKED', decided_at = now(),
             expires_at = case when status = 'ACTIVE' then now() else expires_at end
       where business_id = p_business_id and source = 'SHARED_LOGIN' and status in ('PENDING', 'ACTIVE')
      returning grantee_user_id
    loop
      begin
        insert into public.notifications (user_id, type, title, body, deep_link)
        values (r.grantee_user_id, 'BUSINESS_ACCESS', 'Shop login turned off',
                'The owner of ' || coalesce(v_biz_name, 'the business') || ' turned off the shop login, so you were signed out.',
                '/account/business-access');
      exception when others then null; end;
    end loop;
  end if;
end $function$;
revoke all on function public.set_business_login(text, text, text, boolean, integer, boolean, text, text[]) from public, anon;
grant execute on function public.set_business_login(text, text, text, boolean, integer, boolean, text, text[]) to authenticated;

-- 7. PG Owner, Warden & Resident Authoritative RPCs
create or replace function private.pg_normalize_phone_last10(p_raw text)
returns text language sql immutable set search_path = public
as $$
  select right(regexp_replace(coalesce(p_raw, ''), '\D', '', 'g'), 10);
$$;
revoke all on function private.pg_normalize_phone_last10(text) from public, anon, authenticated;

create or replace function private.pg_make_invite_code()
returns text language plpgsql set search_path = public, extensions
as $$
declare
  v_chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_i integer;
begin
  loop
    v_code := '';
    for v_i in 1..6 loop
      v_code := v_code || substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1);
    end loop;
    exit when not exists (select 1 from public.pg_residents r where upper(r.invite_code) = v_code);
  end loop;
  return v_code;
end;
$$;
revoke all on function private.pg_make_invite_code() from public, anon, authenticated;

create or replace function public.pg_upsert_resident(
  p_business_id text,
  p_resident_name text,
  p_resident_phone text,
  p_room_label text,
  p_monthly_rent integer,
  p_bed_label text default null,
  p_deposit_amount integer default 0,
  p_due_day smallint default 5,
  p_move_in_date date default current_date,
  p_catalog_item_id text default null,
  p_notes text default null,
  p_invite_alias text default null,
  p_resident_id uuid default null
)
returns public.pg_residents
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := (select auth.uid())::text;
  v_phone10 text := private.pg_normalize_phone_last10(p_resident_phone);
  v_biz_name text;
  v_invite_uid text;
  v_row public.pg_residents%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if not public.has_business_scope(p_business_id, v_uid, 'residents') then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if not public.seller_feature_enabled_for_write('business', p_business_id, 'residents') then
    raise exception 'Turn on PG residents & monthly rent before managing residents';
  end if;
  if trim(coalesce(p_resident_name, '')) = '' then raise exception 'Resident name is required'; end if;
  if length(v_phone10) < 10 then raise exception 'Enter a valid 10-digit mobile number'; end if;
  if trim(coalesce(p_room_label, '')) = '' then raise exception 'Room number or label is required'; end if;
  if p_monthly_rent is null or p_monthly_rent < 0 then raise exception 'Enter a valid monthly rent'; end if;

  if p_catalog_item_id is not null and not exists (
    select 1 from public.catalog_items ci where ci.id = p_catalog_item_id and ci.business_id = p_business_id
  ) then
    raise exception 'Selected room tier does not belong to this PG';
  end if;

  select name into v_biz_name from public.businesses where id = p_business_id;

  -- Optional @username invite: resolves strictly by alias (never exposes login phone to owner).
  if trim(coalesce(p_invite_alias, '')) <> '' then
    select id into v_invite_uid
    from public.users
    where lower(alias) = lower(ltrim(trim(p_invite_alias), '@'))
      and customer_enabled and customer_deleted_at is null
    limit 1;
    if v_invite_uid is null then
      raise exception 'No STRYT user found with that @username';
    end if;
    if exists (
      select 1 from public.pg_residents r
      where r.business_id = p_business_id
        and r.user_id = v_invite_uid
        and r.status in ('ACTIVE', 'NOTICE')
        and (p_resident_id is null or r.id <> p_resident_id)
    ) then
      raise exception 'That user is already listed as an active resident in this PG';
    end if;
  end if;

  if p_resident_id is not null then
    update public.pg_residents
       set resident_name = trim(p_resident_name),
           resident_phone = v_phone10,
           room_label = trim(p_room_label),
           bed_label = nullif(trim(coalesce(p_bed_label, '')), ''),
           monthly_rent = p_monthly_rent,
           deposit_amount = greatest(0, coalesce(p_deposit_amount, 0)),
           due_day = least(28, greatest(1, coalesce(p_due_day, 5))),
           move_in_date = coalesce(p_move_in_date, move_in_date),
           catalog_item_id = p_catalog_item_id,
           notes = nullif(trim(coalesce(p_notes, '')), ''),
           user_id = case
             when user_id is null and v_invite_uid is not null then v_invite_uid
             else user_id
           end,
           link_status = case
             when user_id is null and v_invite_uid is not null then 'INVITED'
             when user_id is null and resident_phone is distinct from v_phone10 then 'UNLINKED'
             else link_status
           end,
           updated_at = now()
     where id = p_resident_id and business_id = p_business_id
    returning * into v_row;
    if not found then raise exception 'RESIDENT_NOT_FOUND'; end if;
  else
    insert into public.pg_residents (
      business_id, catalog_item_id, user_id, resident_name, resident_phone,
      room_label, bed_label, monthly_rent, deposit_amount, due_day,
      move_in_date, invite_code, link_status, status, notes
    ) values (
      p_business_id, p_catalog_item_id, v_invite_uid, trim(p_resident_name), v_phone10,
      trim(p_room_label), nullif(trim(coalesce(p_bed_label, '')), ''),
      p_monthly_rent, greatest(0, coalesce(p_deposit_amount, 0)),
      least(28, greatest(1, coalesce(p_due_day, 5))),
      coalesce(p_move_in_date, current_date),
      private.pg_make_invite_code(),
      case when v_invite_uid is not null then 'INVITED' else 'UNLINKED' end,
      'ACTIVE',
      nullif(trim(coalesce(p_notes, '')), '')
    )
    returning * into v_row;
  end if;

  if v_invite_uid is not null and v_row.link_status = 'INVITED' then
    begin
      insert into public.notifications (
        user_id, type, title, body, deep_link, metadata, entity_type, entity_id
      ) values (
        v_invite_uid,
        'PG_RESIDENT_INVITE',
        'PG stay invite',
        coalesce(v_biz_name, 'A PG') || ' added you to Room ' || v_row.room_label || '. Tap to confirm.',
        '/my-stay',
        jsonb_build_object('businessId', p_business_id, 'residentId', v_row.id, 'roomLabel', v_row.room_label),
        'CUSTOMER',
        v_invite_uid
      );
    exception when others then null; end;
  end if;

  return v_row;
end;
$$;
revoke all on function public.pg_upsert_resident(text, text, text, text, integer, text, integer, smallint, date, text, text, text, uuid) from public, anon;
grant execute on function public.pg_upsert_resident(text, text, text, text, integer, text, integer, smallint, date, text, text, text, uuid) to authenticated;

create or replace function public.pg_update_resident_status(
  p_resident_id uuid,
  p_status text,
  p_move_out_date date default null
)
returns public.pg_residents
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := (select auth.uid())::text;
  v_row public.pg_residents%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_status not in ('ACTIVE', 'NOTICE', 'MOVED_OUT') then
    raise exception 'INVALID_RESIDENT_STATUS';
  end if;

  select * into v_row from public.pg_residents where id = p_resident_id for update;
  if not found then raise exception 'RESIDENT_NOT_FOUND'; end if;
  if not public.has_business_scope(v_row.business_id, v_uid, 'residents') then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  update public.pg_residents
     set status = p_status,
         move_out_date = case
           when p_status = 'MOVED_OUT' then coalesce(p_move_out_date, current_date)
           when p_status = 'ACTIVE' then null
           else coalesce(p_move_out_date, move_out_date)
         end,
         updated_at = now()
   where id = p_resident_id
  returning * into v_row;

  return v_row;
end;
$$;
revoke all on function public.pg_update_resident_status(uuid, text, date) from public, anon;
grant execute on function public.pg_update_resident_status(uuid, text, date) to authenticated;

create or replace function public.pg_my_stays()
returns table (
  resident_id uuid,
  business_id text,
  business_name text,
  business_avatar text,
  business_area text,
  business_city text,
  business_phone text,
  business_upi_id text,
  business_upi_qr_path text,
  room_label text,
  bed_label text,
  monthly_rent integer,
  deposit_amount integer,
  due_day smallint,
  move_in_date date,
  move_out_date date,
  link_status text,
  status text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    r.id as resident_id,
    r.business_id,
    b.name as business_name,
    b.cover_image as business_avatar,
    b.address_line1 as business_area,
    b.city as business_city,
    b.phone as business_phone,
    b.upi_id as business_upi_id,
    b.upi_qr_path as business_upi_qr_path,
    r.room_label,
    r.bed_label,
    r.monthly_rent,
    r.deposit_amount,
    r.due_day,
    r.move_in_date,
    r.move_out_date,
    r.link_status,
    r.status
  from public.pg_residents r
  join public.businesses b on b.id = r.business_id
  where r.user_id = (select auth.uid())::text
    and r.status in ('ACTIVE', 'NOTICE')
    and r.link_status = 'LINKED'
    and b.deleted_at is null
  order by r.created_at desc;
$$;
revoke all on function public.pg_my_stays() from public, anon;
grant execute on function public.pg_my_stays() to authenticated;

create or replace function public.pg_my_pending_invites()
returns table (
  resident_id uuid,
  business_id text,
  business_name text,
  business_avatar text,
  business_area text,
  room_label text,
  bed_label text,
  monthly_rent integer,
  deposit_amount integer,
  due_day smallint,
  link_status text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := (select auth.uid())::text;
  v_my_phone10 text;
begin
  if v_uid is null then return; end if;
  select private.pg_normalize_phone_last10(u.phone) into v_my_phone10 from public.users u where u.id = v_uid;

  return query
    select
      r.id as resident_id,
      r.business_id,
      b.name as business_name,
      b.cover_image as business_avatar,
      b.address_line1 as business_area,
      r.room_label,
      r.bed_label,
      r.monthly_rent,
      r.deposit_amount,
      r.due_day,
      r.link_status
    from public.pg_residents r
    join public.businesses b on b.id = r.business_id
    where r.status in ('ACTIVE', 'NOTICE')
      and b.deleted_at is null
      and (
        (r.user_id = v_uid and r.link_status = 'INVITED')
        or (
          r.user_id is null
          and r.link_status <> 'DECLINED'
          and length(coalesce(v_my_phone10, '')) = 10
          and r.resident_phone = v_my_phone10
        )
      )
    order by r.created_at desc;
end;
$$;
revoke all on function public.pg_my_pending_invites() from public, anon;
grant execute on function public.pg_my_pending_invites() to authenticated;

create or replace function public.pg_accept_stay_invite(
  p_resident_id uuid default null,
  p_invite_code text default null
)
returns public.pg_residents
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := (select auth.uid())::text;
  v_my_phone10 text;
  v_code text := upper(trim(coalesce(p_invite_code, '')));
  v_row public.pg_residents%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select private.pg_normalize_phone_last10(u.phone) into v_my_phone10 from public.users u where u.id = v_uid;

  if p_resident_id is not null then
    select * into v_row from public.pg_residents where id = p_resident_id for update;
    if not found or v_row.status not in ('ACTIVE', 'NOTICE') then
      raise exception 'INVITE_NOT_FOUND';
    end if;
    if not (
      (v_row.user_id = v_uid and v_row.link_status in ('INVITED', 'LINKED'))
      or (v_row.user_id is null and length(coalesce(v_my_phone10, '')) = 10 and v_row.resident_phone = v_my_phone10)
      or (v_row.user_id is null and v_code <> '' and upper(coalesce(v_row.invite_code, '')) = v_code)
    ) then
      raise exception 'NOT_ALLOWED' using errcode = '42501';
    end if;
  elsif v_code <> '' then
    select * into v_row
    from public.pg_residents
    where upper(coalesce(invite_code, '')) = v_code
      and status in ('ACTIVE', 'NOTICE')
    for update;
    if not found then
      raise exception 'Invalid or expired PG join code';
    end if;
    if v_row.user_id is not null and v_row.user_id <> v_uid then
      raise exception 'This join code is already linked to another account';
    end if;
  else
    raise exception 'Provide an invite or join code';
  end if;

  if exists (
    select 1 from public.pg_residents r
    where r.business_id = v_row.business_id
      and r.user_id = v_uid
      and r.status in ('ACTIVE', 'NOTICE')
      and r.link_status = 'LINKED'
      and r.id <> v_row.id
  ) then
    raise exception 'You are already linked as an active resident in this PG';
  end if;

  update public.pg_residents
     set user_id = v_uid,
         link_status = 'LINKED',
         updated_at = now()
   where id = v_row.id
  returning * into v_row;

  return v_row;
end;
$$;
revoke all on function public.pg_accept_stay_invite(uuid, text) from public, anon;
grant execute on function public.pg_accept_stay_invite(uuid, text) to authenticated;

create or replace function public.pg_decline_stay_invite(p_resident_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := (select auth.uid())::text;
  v_my_phone10 text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select private.pg_normalize_phone_last10(u.phone) into v_my_phone10 from public.users u where u.id = v_uid;

  update public.pg_residents
     set user_id = null,
         link_status = 'DECLINED',
         updated_at = now()
   where id = p_resident_id
     and (
       user_id = v_uid
       or (user_id is null and length(coalesce(v_my_phone10, '')) = 10 and resident_phone = v_my_phone10)
     );
end;
$$;
revoke all on function public.pg_decline_stay_invite(uuid) from public, anon;
grant execute on function public.pg_decline_stay_invite(uuid) to authenticated;

create or replace function public.pg_generate_monthly_rent(
  p_business_id text,
  p_billing_month text,
  p_title text default 'Monthly Rent'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := (select auth.uid())::text;
  v_title text := coalesce(nullif(trim(p_title), ''), 'Monthly Rent');
  v_month_start date;
  v_month_last_day integer;
  v_biz_name text;
  v_generated integer := 0;
  r record;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if not public.has_business_scope(p_business_id, v_uid, 'residents') then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if p_billing_month !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
    raise exception 'Use YYYY-MM format for billing month';
  end if;

  v_month_start := to_date(p_billing_month || '-01', 'YYYY-MM-DD');
  v_month_last_day := extract(day from (v_month_start + interval '1 month - 1 day'))::integer;
  select name into v_biz_name from public.businesses where id = p_business_id;

  for r in
    select res.*
    from public.pg_residents res
    where res.business_id = p_business_id
      and res.status in ('ACTIVE', 'NOTICE')
      and res.monthly_rent > 0
      and not exists (
        select 1 from public.pg_rent_dues d
        where d.resident_id = res.id
          and d.billing_month = p_billing_month
          and d.title = v_title
      )
  loop
    insert into public.pg_rent_dues (
      resident_id, business_id, billing_month, title, amount, due_date, status
    ) values (
      r.id,
      p_business_id,
      p_billing_month,
      v_title,
      r.monthly_rent,
      v_month_start + (least(r.due_day::integer, v_month_last_day) - 1),
      'UNPAID'
    )
    on conflict (resident_id, billing_month, title) do nothing;

    if found then
      v_generated := v_generated + 1;
      if r.user_id is not null and r.link_status = 'LINKED' then
        begin
          insert into public.notifications (
            user_id, type, title, body, deep_link, metadata, entity_type, entity_id
          ) values (
            r.user_id,
            'PG_RENT_DUE',
            'PG rent due for ' || p_billing_month,
            coalesce(v_biz_name, 'Your PG') || ' · Room ' || r.room_label || ' — ₹' || r.monthly_rent || ' due.',
            '/my-stay',
            jsonb_build_object('businessId', p_business_id, 'residentId', r.id, 'billingMonth', p_billing_month, 'amount', r.monthly_rent),
            'CUSTOMER',
            r.user_id
          );
        exception when others then null; end;
      end if;
    end if;
  end loop;

  return jsonb_build_object('generatedCount', v_generated, 'billingMonth', p_billing_month);
end;
$$;
revoke all on function public.pg_generate_monthly_rent(text, text, text) from public, anon;
grant execute on function public.pg_generate_monthly_rent(text, text, text) to authenticated;

create or replace function public.pg_create_rent_due(
  p_resident_id uuid,
  p_billing_month text,
  p_title text,
  p_amount integer,
  p_due_date date default null
)
returns public.pg_rent_dues
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := (select auth.uid())::text;
  v_res public.pg_residents%rowtype;
  v_biz_name text;
  v_title text := coalesce(nullif(trim(p_title), ''), 'Extra Charge');
  v_due public.pg_rent_dues%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_billing_month !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
    raise exception 'Use YYYY-MM format for billing month';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Enter a valid amount';
  end if;

  select * into v_res from public.pg_residents where id = p_resident_id;
  if not found then raise exception 'RESIDENT_NOT_FOUND'; end if;
  if v_res.status = 'MOVED_OUT' then raise exception 'Cannot add rent dues for a moved-out resident'; end if;
  if not public.has_business_scope(v_res.business_id, v_uid, 'residents') then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  select name into v_biz_name from public.businesses where id = v_res.business_id;

  insert into public.pg_rent_dues (
    resident_id, business_id, billing_month, title, amount, due_date, status
  ) values (
    v_res.id,
    v_res.business_id,
    p_billing_month,
    v_title,
    p_amount,
    coalesce(p_due_date, current_date + 5),
    'UNPAID'
  )
  on conflict (resident_id, billing_month, title)
  do update set amount = excluded.amount, due_date = excluded.due_date
  where public.pg_rent_dues.status = 'UNPAID'
  returning * into v_due;

  if not found then
    raise exception 'This month already has a pending or paid entry for that label';
  end if;

  if v_res.user_id is not null and v_res.link_status = 'LINKED' then
    begin
      insert into public.notifications (
        user_id, type, title, body, deep_link, metadata, entity_type, entity_id
      ) values (
        v_res.user_id,
        'PG_RENT_DUE',
        v_title || ' due (' || p_billing_month || ')',
        coalesce(v_biz_name, 'Your PG') || ' · ₹' || p_amount || ' added to your stay dues.',
        '/my-stay',
        jsonb_build_object('businessId', v_res.business_id, 'dueId', v_due.id, 'amount', p_amount),
        'CUSTOMER',
        v_res.user_id
      );
    exception when others then null; end;
  end if;

  return v_due;
end;
$$;
revoke all on function public.pg_create_rent_due(uuid, text, text, integer, date) from public, anon;
grant execute on function public.pg_create_rent_due(uuid, text, text, integer, date) to authenticated;

create or replace function public.pg_claim_rent_payment(
  p_due_id uuid,
  p_method text,
  p_reference text default null
)
returns public.pg_rent_dues
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := (select auth.uid())::text;
  v_due public.pg_rent_dues%rowtype;
  v_res public.pg_residents%rowtype;
  v_owner text;
  v_biz_name text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_method not in ('UPI', 'CASH') then raise exception 'INVALID_METHOD'; end if;

  select * into v_due from public.pg_rent_dues where id = p_due_id for update;
  if not found then raise exception 'DUE_NOT_FOUND'; end if;

  select * into v_res from public.pg_residents where id = v_due.resident_id;
  if v_res.user_id is distinct from v_uid then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;
  if v_due.status not in ('UNPAID') then
    raise exception 'INVALID_TRANSITION';
  end if;

  update public.pg_rent_dues
     set status = 'PENDING_CONFIRM',
         payment_method = p_method,
         reference = nullif(trim(coalesce(p_reference, '')), ''),
         claimed_by_user_id = v_uid,
         claimed_at = now(),
         rejection_reason = null
   where id = p_due_id
  returning * into v_due;

  select owner_user_id, name into v_owner, v_biz_name from public.businesses where id = v_due.business_id;
  if v_owner is not null then
    begin
      insert into public.notifications (
        user_id, type, title, body, deep_link, metadata, entity_type, entity_id
      ) values (
        v_owner,
        'PG_RENT_CLAIM',
        'Rent payment claimed',
        v_res.resident_name || ' (Room ' || v_res.room_label || ') claims ₹' || v_due.amount || ' via ' || p_method || '.',
        '/business/' || v_due.business_id || '/manage/residents?tab=rent',
        jsonb_build_object('businessId', v_due.business_id, 'dueId', v_due.id, 'amount', v_due.amount),
        'BUSINESS',
        v_due.business_id
      );
    exception when others then null; end;
  end if;

  return v_due;
end;
$$;
revoke all on function public.pg_claim_rent_payment(uuid, text, text) from public, anon;
grant execute on function public.pg_claim_rent_payment(uuid, text, text) to authenticated;

create or replace function public.pg_decide_rent_payment(
  p_due_id uuid,
  p_action text,
  p_reason text default null
)
returns public.pg_rent_dues
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := (select auth.uid())::text;
  v_due public.pg_rent_dues%rowtype;
  v_res public.pg_residents%rowtype;
  v_biz_name text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_action not in ('CONFIRM', 'REJECT', 'MARK_CASH_PAID', 'MARK_UPI_PAID', 'WAIVE') then
    raise exception 'INVALID_ACTION';
  end if;

  select * into v_due from public.pg_rent_dues where id = p_due_id for update;
  if not found then raise exception 'DUE_NOT_FOUND'; end if;
  if not public.has_business_scope(v_due.business_id, v_uid, 'residents') then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  select * into v_res from public.pg_residents where id = v_due.resident_id;
  select name into v_biz_name from public.businesses where id = v_due.business_id;

  if p_action = 'CONFIRM' then
    if v_due.status <> 'PENDING_CONFIRM' then raise exception 'INVALID_TRANSITION'; end if;
    update public.pg_rent_dues
       set status = 'PAID', confirmed_by_user_id = v_uid, confirmed_at = now(), rejection_reason = null
     where id = p_due_id
    returning * into v_due;
  elsif p_action = 'REJECT' then
    if v_due.status <> 'PENDING_CONFIRM' then raise exception 'INVALID_TRANSITION'; end if;
    update public.pg_rent_dues
       set status = 'UNPAID',
           rejection_reason = coalesce(nullif(trim(coalesce(p_reason, '')), ''), 'Payment could not be verified')
     where id = p_due_id
    returning * into v_due;
  elsif p_action in ('MARK_CASH_PAID', 'MARK_UPI_PAID') then
    if v_due.status not in ('UNPAID', 'PENDING_CONFIRM') then raise exception 'INVALID_TRANSITION'; end if;
    update public.pg_rent_dues
       set status = 'PAID',
           payment_method = case when p_action = 'MARK_UPI_PAID' then 'UPI' else 'CASH' end,
           confirmed_by_user_id = v_uid,
           confirmed_at = now(),
           rejection_reason = null
     where id = p_due_id
    returning * into v_due;
  elsif p_action = 'WAIVE' then
    if v_due.status = 'PAID' then raise exception 'INVALID_TRANSITION'; end if;
    update public.pg_rent_dues
       set status = 'WAIVED', confirmed_by_user_id = v_uid, confirmed_at = now()
     where id = p_due_id
    returning * into v_due;
  end if;

  if v_res.user_id is not null and v_res.link_status = 'LINKED' then
    begin
      if p_action in ('CONFIRM', 'MARK_CASH_PAID', 'MARK_UPI_PAID') then
        insert into public.notifications (
          user_id, type, title, body, deep_link, metadata, entity_type, entity_id
        ) values (
          v_res.user_id,
          'PG_RENT_CONFIRMED',
          'Rent payment confirmed',
          coalesce(v_biz_name, 'Your PG') || ' confirmed ₹' || v_due.amount || ' for ' || v_due.billing_month || '.',
          '/my-stay',
          jsonb_build_object('businessId', v_due.business_id, 'dueId', v_due.id),
          'CUSTOMER',
          v_res.user_id
        );
      elsif p_action = 'REJECT' then
        insert into public.notifications (
          user_id, type, title, body, deep_link, metadata, entity_type, entity_id
        ) values (
          v_res.user_id,
          'PG_RENT_DUE',
          'Rent payment needs another look',
          coalesce(v_biz_name, 'Your PG') || ' could not verify ₹' || v_due.amount || ': ' || coalesce(v_due.rejection_reason, 'Please retry'),
          '/my-stay',
          jsonb_build_object('businessId', v_due.business_id, 'dueId', v_due.id),
          'CUSTOMER',
          v_res.user_id
        );
      end if;
    exception when others then null; end;
  end if;

  return v_due;
end;
$$;
revoke all on function public.pg_decide_rent_payment(uuid, text, text) from public, anon;
grant execute on function public.pg_decide_rent_payment(uuid, text, text) to authenticated;

create or replace function public.pg_create_ticket(
  p_resident_id uuid,
  p_category text,
  p_title text,
  p_description text default null
)
returns public.pg_tickets
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := (select auth.uid())::text;
  v_res public.pg_residents%rowtype;
  v_owner text;
  v_ticket public.pg_tickets%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_category not in ('MAINTENANCE', 'CLEANING', 'WIFI', 'FOOD', 'OTHER') then
    raise exception 'INVALID_TICKET_CATEGORY';
  end if;
  if trim(coalesce(p_title, '')) = '' then raise exception 'Issue title is required'; end if;

  select * into v_res from public.pg_residents where id = p_resident_id;
  if not found or v_res.user_id is distinct from v_uid or v_res.status not in ('ACTIVE', 'NOTICE') then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  insert into public.pg_tickets (
    business_id, resident_id, created_by_user_id, category, title, description, status
  ) values (
    v_res.business_id,
    v_res.id,
    v_uid,
    p_category,
    trim(p_title),
    nullif(trim(coalesce(p_description, '')), ''),
    'OPEN'
  )
  returning * into v_ticket;

  select owner_user_id into v_owner from public.businesses where id = v_res.business_id;
  if v_owner is not null then
    begin
      insert into public.notifications (
        user_id, type, title, body, deep_link, metadata, entity_type, entity_id
      ) values (
        v_owner,
        'PG_TICKET',
        'New PG issue · Room ' || v_res.room_label,
        v_res.resident_name || ': ' || v_ticket.title,
        '/business/' || v_res.business_id || '/manage/residents?tab=issues',
        jsonb_build_object('businessId', v_res.business_id, 'ticketId', v_ticket.id),
        'BUSINESS',
        v_res.business_id
      );
    exception when others then null; end;
  end if;

  return v_ticket;
end;
$$;
revoke all on function public.pg_create_ticket(uuid, text, text, text) from public, anon;
grant execute on function public.pg_create_ticket(uuid, text, text, text) to authenticated;

create or replace function public.pg_update_ticket_status(
  p_ticket_id uuid,
  p_status text,
  p_resolution_note text default null
)
returns public.pg_tickets
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := (select auth.uid())::text;
  v_ticket public.pg_tickets%rowtype;
  v_res public.pg_residents%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_status not in ('OPEN', 'IN_PROGRESS', 'RESOLVED') then
    raise exception 'INVALID_TICKET_STATUS';
  end if;

  select * into v_ticket from public.pg_tickets where id = p_ticket_id for update;
  if not found then raise exception 'TICKET_NOT_FOUND'; end if;
  if not public.has_business_scope(v_ticket.business_id, v_uid, 'residents') then
    raise exception 'NOT_ALLOWED' using errcode = '42501';
  end if;

  update public.pg_tickets
     set status = p_status,
         resolution_note = coalesce(nullif(trim(coalesce(p_resolution_note, '')), ''), resolution_note),
         updated_at = now()
   where id = p_ticket_id
  returning * into v_ticket;

  select * into v_res from public.pg_residents where id = v_ticket.resident_id;
  if v_res.user_id is not null and v_res.link_status = 'LINKED' then
    begin
      insert into public.notifications (
        user_id, type, title, body, deep_link, metadata, entity_type, entity_id
      ) values (
        v_res.user_id,
        'PG_TICKET',
        'Issue ' || lower(replace(p_status, '_', ' ')),
        v_ticket.title || case when v_ticket.resolution_note is not null then ' — ' || v_ticket.resolution_note else '' end,
        '/my-stay',
        jsonb_build_object('businessId', v_ticket.business_id, 'ticketId', v_ticket.id),
        'CUSTOMER',
        v_res.user_id
      );
    exception when others then null; end;
  end if;

  return v_ticket;
end;
$$;
revoke all on function public.pg_update_ticket_status(uuid, text, text) from public, anon;
grant execute on function public.pg_update_ticket_status(uuid, text, text) to authenticated;

notify pgrst, 'reload schema';
