-- ISSUE-023, ISSUE-024, ISSUE-030, ISSUE-037:
--   1. ISSUE-037: Move verification_reason / verification_reviewed_by (and legacy
--      rejection_reason) into RLS-protected public.listing_verification_notes
--      (readable only by the listing owner or admin), keeping public columns NULL
--      without revoking column SELECT grants (backward-compatible with select *
--      in already-released Play Store Capacitor APKs).
--   2. ISSUE-023: Move private contact fields (email, phone, whatsapp, exact
--      address_line1, lat, lng) into RLS-protected public.listing_private_contacts
--      (owner/admin only) and enforce show_phone_publicly, show_email_publicly, and
--      location_public server-side on public.businesses and public.providers.
--   3. ISSUE-024: Remove the 54 seeded fake reviews (id like 'rv_b_m%'); trigger
--      trg_recompute_ratings recalculates rating_avg and rating_count.
--   4. ISSUE-030: Extend public.purge_old_rows() so support_tickets and
--      bug_reports linked to deleted accounts purge 180 days after deletion
--      (matching account-deletion.md and Data Retention Policy).

-- ── 1. RLS-protected private tables (ISSUE-037 & ISSUE-023) ────────────────
create table if not exists public.listing_verification_notes (
  target_type text not null check (target_type in ('BUSINESS', 'PROVIDER')),
  target_id text not null,
  verification_status text,
  verification_reason text,
  verification_reviewed_by text,
  verification_reviewed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (target_type, target_id)
);

alter table public.listing_verification_notes enable row level security;
revoke all on table public.listing_verification_notes from public, anon, authenticated;
grant select on table public.listing_verification_notes to authenticated;

drop policy if exists lvn_select_owner_or_admin on public.listing_verification_notes;
create policy lvn_select_owner_or_admin on public.listing_verification_notes
  for select to authenticated
  using (
    public.is_admin()
    or (
      target_type = 'BUSINESS'
      and exists (
        select 1 from public.businesses b
        where b.id = target_id and b.owner_user_id = (select auth.uid())::text
      )
    )
    or (
      target_type = 'PROVIDER'
      and exists (
        select 1 from public.providers p
        where p.id = target_id and p.user_id = (select auth.uid())::text
      )
    )
  );

create table if not exists public.listing_private_contacts (
  target_type text not null check (target_type in ('BUSINESS', 'PROVIDER')),
  target_id text not null,
  phone text,
  whatsapp text,
  email text,
  address_line1 text,
  lat double precision,
  lng double precision,
  updated_at timestamptz not null default now(),
  primary key (target_type, target_id)
);

alter table public.listing_private_contacts enable row level security;
revoke all on table public.listing_private_contacts from public, anon, authenticated;
grant select on table public.listing_private_contacts to authenticated;

drop policy if exists lpc_select_owner_or_admin on public.listing_private_contacts;
create policy lpc_select_owner_or_admin on public.listing_private_contacts
  for select to authenticated
  using (
    public.is_admin()
    or (
      target_type = 'BUSINESS'
      and exists (
        select 1 from public.businesses b
        where b.id = target_id and b.owner_user_id = (select auth.uid())::text
      )
    )
    or (
      target_type = 'PROVIDER'
      and exists (
        select 1 from public.providers p
        where p.id = target_id and p.user_id = (select auth.uid())::text
      )
    )
  );

-- ── 2. Allow migration / SQL maintenance updates cleanly in location freeze ──
create or replace function public.enforce_business_location_freeze()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (new.lat is distinct from old.lat or new.lng is distinct from old.lng) then
    if current_user in ('authenticated', 'anon')
       and auth.role() is distinct from 'service_role'
       and not public.is_admin() then
      raise exception 'Business location is frozen — submit a location change for admin approval';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_business_location_freeze() from public, anon, authenticated;

-- ── 3. Preserve owner rejection notifications from private verification notes ─
create or replace function public.notify_verification_decision_business()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reason text;
begin
  if new.is_verified = true and old.is_verified is distinct from true then
    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (
      new.owner_user_id,
      'VERIFICATION_DECIDED',
      'You are verified!',
      new.name || ' is now a verified business.',
      '/business/' || new.id || '/manage/verify',
      jsonb_build_object('avatarUrl', new.cover_image, 'actorName', new.name, 'statusPill', 'Verified', 'tone', 'success')
    );
  elsif new.verification_status = 'REJECTED' and old.verification_status is distinct from 'REJECTED' then
    select coalesce(
      nullif(btrim(coalesce(new.verification_reason, '')), ''),
      lvn.verification_reason
    )
    into v_reason
    from public.listing_verification_notes lvn
    where lvn.target_type = 'BUSINESS' and lvn.target_id = new.id;

    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (
      new.owner_user_id,
      'VERIFICATION_DECIDED',
      'Verification needs another look',
      case when v_reason is not null and v_reason <> ''
        then 'Reason: ' || v_reason || ' — resubmit from Settings.'
        else 'Your documents for ' || new.name || ' were not approved — resubmit from Settings.'
      end,
      '/business/' || new.id || '/manage/verify',
      jsonb_build_object('avatarUrl', new.cover_image, 'actorName', new.name, 'reason', v_reason, 'statusPill', 'Needs changes', 'tone', 'danger')
    );
  end if;
  return new;
end;
$$;

revoke all on function public.notify_verification_decision_business() from public, anon, authenticated;

create or replace function public.notify_verification_decision_provider()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reason text;
begin
  if new.is_verified = true and old.is_verified is distinct from true then
    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (
      new.user_id,
      'VERIFICATION_DECIDED',
      'You are verified!',
      new.display_name || ' is now a verified provider.',
      '/provider/' || new.id || '/manage/verify',
      jsonb_build_object('avatarUrl', new.avatar, 'actorName', new.display_name, 'statusPill', 'Verified', 'tone', 'success')
    );
  elsif new.verification_status = 'REJECTED' and old.verification_status is distinct from 'REJECTED' then
    select coalesce(
      nullif(btrim(coalesce(new.verification_reason, '')), ''),
      lvn.verification_reason
    )
    into v_reason
    from public.listing_verification_notes lvn
    where lvn.target_type = 'PROVIDER' and lvn.target_id = new.id;

    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (
      new.user_id,
      'VERIFICATION_DECIDED',
      'Verification needs another look',
      case when v_reason is not null and v_reason <> ''
        then 'Reason: ' || v_reason || ' — resubmit from Settings.'
        else 'Your documents for ' || new.display_name || ' were not approved — resubmit from Settings.'
      end,
      '/provider/' || new.id || '/manage/verify',
      jsonb_build_object('avatarUrl', new.avatar, 'actorName', new.display_name, 'reason', v_reason, 'statusPill', 'Needs changes', 'tone', 'danger')
    );
  end if;
  return new;
end;
$$;

revoke all on function public.notify_verification_decision_provider() from public, anon, authenticated;

-- ── 4. Backfill existing private contacts & verification notes ─────────────
insert into public.listing_verification_notes (
  target_type, target_id, verification_status, verification_reason, verification_reviewed_by, verification_reviewed_at, updated_at
)
select
  'BUSINESS',
  b.id,
  b.verification_status,
  coalesce(nullif(btrim(coalesce(b.verification_reason, '')), ''), nullif(btrim(coalesce(b.rejection_reason, '')), '')),
  nullif(btrim(coalesce(b.verification_reviewed_by, '')), ''),
  b.verification_reviewed_at,
  now()
from public.businesses b
where b.verification_reason is not null
   or b.verification_reviewed_by is not null
   or b.rejection_reason is not null
on conflict (target_type, target_id) do update set
  verification_status = excluded.verification_status,
  verification_reason = coalesce(excluded.verification_reason, listing_verification_notes.verification_reason),
  verification_reviewed_by = coalesce(excluded.verification_reviewed_by, listing_verification_notes.verification_reviewed_by),
  verification_reviewed_at = coalesce(excluded.verification_reviewed_at, listing_verification_notes.verification_reviewed_at),
  updated_at = now();

insert into public.listing_verification_notes (
  target_type, target_id, verification_status, verification_reason, verification_reviewed_by, verification_reviewed_at, updated_at
)
select
  'PROVIDER',
  p.id,
  p.verification_status,
  coalesce(nullif(btrim(coalesce(p.verification_reason, '')), ''), nullif(btrim(coalesce(p.rejection_reason, '')), '')),
  nullif(btrim(coalesce(p.verification_reviewed_by, '')), ''),
  p.verification_reviewed_at,
  now()
from public.providers p
where p.verification_reason is not null
   or p.verification_reviewed_by is not null
   or p.rejection_reason is not null
on conflict (target_type, target_id) do update set
  verification_status = excluded.verification_status,
  verification_reason = coalesce(excluded.verification_reason, listing_verification_notes.verification_reason),
  verification_reviewed_by = coalesce(excluded.verification_reviewed_by, listing_verification_notes.verification_reviewed_by),
  verification_reviewed_at = coalesce(excluded.verification_reviewed_at, listing_verification_notes.verification_reviewed_at),
  updated_at = now();

insert into public.listing_private_contacts (
  target_type, target_id, phone, whatsapp, email, address_line1, lat, lng, updated_at
)
select
  'BUSINESS', b.id, b.phone, b.whatsapp, nullif(btrim(coalesce(b.email, '')), ''), b.address_line1, b.lat, b.lng, now()
from public.businesses b
on conflict (target_type, target_id) do update set
  phone = coalesce(listing_private_contacts.phone, excluded.phone),
  whatsapp = coalesce(listing_private_contacts.whatsapp, excluded.whatsapp),
  email = coalesce(listing_private_contacts.email, excluded.email),
  address_line1 = coalesce(listing_private_contacts.address_line1, excluded.address_line1),
  lat = coalesce(listing_private_contacts.lat, excluded.lat),
  lng = coalesce(listing_private_contacts.lng, excluded.lng),
  updated_at = now();

insert into public.listing_private_contacts (
  target_type, target_id, phone, whatsapp, email, address_line1, lat, lng, updated_at
)
select
  'PROVIDER', p.id, p.phone, null, nullif(btrim(coalesce(p.email, '')), ''), null, p.lat, p.lng, now()
from public.providers p
on conflict (target_type, target_id) do update set
  phone = coalesce(listing_private_contacts.phone, excluded.phone),
  email = coalesce(listing_private_contacts.email, excluded.email),
  lat = coalesce(listing_private_contacts.lat, excluded.lat),
  lng = coalesce(listing_private_contacts.lng, excluded.lng),
  updated_at = now();

-- ── 5. Trigger enforcing privacy & isolating admin verification notes ───────
create or replace function private.sync_listing_privacy()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_type text := case when tg_table_name = 'businesses' then 'BUSINESS' else 'PROVIDER' end;
  v_priv public.listing_private_contacts;
  v_note_reason text;
  v_note_by text;
  v_phone text;
  v_whatsapp text;
  v_email text;
  v_address text;
  v_lat double precision;
  v_lng double precision;
begin
  if tg_op = 'UPDATE' then
    select * into v_priv
    from public.listing_private_contacts
    where target_type = v_type and target_id = new.id;
  end if;

  -- Verification notes (ISSUE-037): forward incoming notes/reviewer to private table
  v_note_reason := coalesce(
    nullif(btrim(coalesce(new.verification_reason, '')), ''),
    nullif(btrim(coalesce(new.rejection_reason, '')), '')
  );
  v_note_by := nullif(btrim(coalesce(new.verification_reviewed_by, '')), '');
  if v_note_reason is not null
     or v_note_by is not null
     or (tg_op = 'UPDATE' and new.verification_status is distinct from old.verification_status) then
    insert into public.listing_verification_notes (
      target_type, target_id, verification_status, verification_reason, verification_reviewed_by, verification_reviewed_at, updated_at
    ) values (
      v_type,
      new.id,
      new.verification_status,
      case when new.verification_status in ('UNDER_REVIEW', 'APPROVED', 'NONE') then null else v_note_reason end,
      v_note_by,
      new.verification_reviewed_at,
      now()
    )
    on conflict (target_type, target_id) do update set
      verification_status = excluded.verification_status,
      verification_reason = case
        when excluded.verification_status in ('UNDER_REVIEW', 'APPROVED', 'NONE') then null
        else coalesce(excluded.verification_reason, listing_verification_notes.verification_reason)
      end,
      verification_reviewed_by = coalesce(excluded.verification_reviewed_by, listing_verification_notes.verification_reviewed_by),
      verification_reviewed_at = coalesce(excluded.verification_reviewed_at, listing_verification_notes.verification_reviewed_at),
      updated_at = now();
  end if;
  new.verification_reason := null;
  new.verification_reviewed_by := null;
  new.rejection_reason := null;

  -- Private contact persistence (ISSUE-023)
  v_phone := coalesce(
    nullif(btrim(coalesce(new.phone, '')), ''),
    case
      when tg_op = 'UPDATE'
           and coalesce(old.show_phone_publicly, true) = true
           and coalesce(new.show_phone_publicly, true) = true
           and new.phone is distinct from old.phone
        then null
      else v_priv.phone
    end
  );

  if tg_table_name = 'businesses' then
    v_whatsapp := case
      when nullif(btrim(coalesce(new.whatsapp, '')), '') is not null then new.whatsapp
      when tg_op = 'UPDATE'
           and coalesce(old.show_phone_publicly, true) = true
           and coalesce(new.show_phone_publicly, true) = true
           and new.whatsapp is distinct from old.whatsapp
        then null
      else v_priv.whatsapp
    end;
    v_address := case
      when nullif(btrim(coalesce(new.address_line1, '')), '') is not null then new.address_line1
      when tg_op = 'UPDATE'
           and coalesce(old.location_public, false) = true
           and coalesce(new.location_public, false) = true
           and new.address_line1 is distinct from old.address_line1
        then null
      else v_priv.address_line1
    end;
  else
    v_whatsapp := null;
    v_address := null;
  end if;

  v_email := case
    when nullif(btrim(coalesce(new.email, '')), '') is not null then btrim(new.email)
    when tg_op = 'UPDATE'
         and coalesce(old.show_email_publicly, false) = true
         and coalesce(new.show_email_publicly, false) = true
         and new.email is distinct from old.email
      then null
    else v_priv.email
  end;

  if tg_op = 'INSERT' then
    v_lat := new.lat;
    v_lng := new.lng;
  else
    v_lat := case
      when new.lat is not null and new.lat is distinct from old.lat then new.lat
      else coalesce(v_priv.lat, new.lat)
    end;
    v_lng := case
      when new.lng is not null and new.lng is distinct from old.lng then new.lng
      else coalesce(v_priv.lng, new.lng)
    end;
  end if;

  insert into public.listing_private_contacts (
    target_type, target_id, phone, whatsapp, email, address_line1, lat, lng, updated_at
  ) values (
    v_type, new.id, v_phone, v_whatsapp, v_email, v_address, v_lat, v_lng, now()
  )
  on conflict (target_type, target_id) do update set
    phone = excluded.phone,
    whatsapp = excluded.whatsapp,
    email = excluded.email,
    address_line1 = excluded.address_line1,
    lat = excluded.lat,
    lng = excluded.lng,
    updated_at = now();

  -- Enforce masking or restore on public row
  if coalesce(new.show_phone_publicly, true) = false then
    new.phone := null;
    if tg_table_name = 'businesses' then
      new.whatsapp := null;
    end if;
  else
    if new.phone is null and v_phone is not null then
      new.phone := v_phone;
    end if;
    if tg_table_name = 'businesses' then
      if new.whatsapp is null and v_whatsapp is not null then
        new.whatsapp := v_whatsapp;
      end if;
    end if;
  end if;

  if coalesce(new.show_email_publicly, false) = false then
    new.email := null;
  else
    if new.email is null and v_email is not null then
      new.email := v_email;
    end if;
  end if;

  if coalesce(new.location_public, false) = false then
    if tg_table_name = 'businesses' then
      new.address_line1 := null;
    end if;
    if v_lat is not null and v_lng is not null then
      new.lat := round(v_lat::numeric, 2)::double precision;
      new.lng := round(v_lng::numeric, 2)::double precision;
      new.geom := ST_SetSRID(ST_MakePoint(new.lng, new.lat), 4326)::geography;
    end if;
  else
    if tg_table_name = 'businesses' then
      if new.address_line1 is null and v_address is not null then
        new.address_line1 := v_address;
      end if;
    end if;
    if tg_op = 'UPDATE' and coalesce(old.location_public, false) = false and v_lat is not null and v_lng is not null then
      new.lat := v_lat;
      new.lng := v_lng;
      new.geom := ST_SetSRID(ST_MakePoint(new.lng, new.lat), 4326)::geography;
    end if;
  end if;

  return new;
end;
$$;

revoke all on function private.sync_listing_privacy() from public, anon, authenticated;

create or replace function private.cleanup_listing_privacy_on_delete()
returns trigger
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_type text := case when tg_table_name = 'businesses' then 'BUSINESS' else 'PROVIDER' end;
begin
  delete from public.listing_private_contacts where target_type = v_type and target_id = old.id;
  delete from public.listing_verification_notes where target_type = v_type and target_id = old.id;
  return old;
end;
$$;

revoke all on function private.cleanup_listing_privacy_on_delete() from public, anon, authenticated;

drop trigger if exists zz_sync_listing_privacy on public.businesses;
create trigger zz_sync_listing_privacy
  before insert or update on public.businesses
  for each row execute function private.sync_listing_privacy();

drop trigger if exists zz_sync_listing_privacy on public.providers;
create trigger zz_sync_listing_privacy
  before insert or update on public.providers
  for each row execute function private.sync_listing_privacy();

drop trigger if exists zz_cleanup_listing_privacy on public.businesses;
create trigger zz_cleanup_listing_privacy
  after delete on public.businesses
  for each row execute function private.cleanup_listing_privacy_on_delete();

drop trigger if exists zz_cleanup_listing_privacy on public.providers;
create trigger zz_cleanup_listing_privacy
  after delete on public.providers
  for each row execute function private.cleanup_listing_privacy_on_delete();

-- Mask existing public rows that currently expose private fields or admin notes
update public.businesses
set
  verification_reason = null,
  verification_reviewed_by = null,
  rejection_reason = null
where verification_reason is not null
   or verification_reviewed_by is not null
   or rejection_reason is not null
   or (coalesce(show_email_publicly, false) = false and email is not null)
   or (coalesce(show_phone_publicly, true) = false and (phone is not null or whatsapp is not null))
   or (
     coalesce(location_public, false) = false
     and (
       address_line1 is not null
       or (lat is not null and lat is distinct from round(lat::numeric, 2)::double precision)
       or (lng is not null and lng is distinct from round(lng::numeric, 2)::double precision)
     )
   );

update public.providers
set
  verification_reason = null,
  verification_reviewed_by = null,
  rejection_reason = null
where verification_reason is not null
   or verification_reviewed_by is not null
   or rejection_reason is not null
   or (coalesce(show_email_publicly, false) = false and email is not null)
   or (coalesce(show_phone_publicly, true) = false and phone is not null)
   or (
     coalesce(location_public, false) = false
     and (
       (lat is not null and lat is distinct from round(lat::numeric, 2)::double precision)
       or (lng is not null and lng is distinct from round(lng::numeric, 2)::double precision)
     )
   );

-- ── 6. Remove seeded fake reviews (ISSUE-024) ─────────────────────────────
delete from public.ratings where id like 'rv_b_m%';

-- ── 7. 180-day post-deletion retention purge for tickets & bugs (ISSUE-030) ─
create or replace function public.purge_old_rows()
returns jsonb
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_out jsonb := '{}'::jsonb;
  n int;
begin
  delete from public.events             where created_at < now() - interval '12 months'; get diagnostics n = row_count; v_out := v_out || jsonb_build_object('events', n);
  delete from public.client_errors      where created_at < now() - interval '12 months'; get diagnostics n = row_count; v_out := v_out || jsonb_build_object('client_errors', n);
  delete from public.business_view_logs where viewed_at  < now() - interval '12 months'; get diagnostics n = row_count; v_out := v_out || jsonb_build_object('business_view_logs', n);
  delete from public.provider_view_logs where viewed_at  < now() - interval '12 months'; get diagnostics n = row_count; v_out := v_out || jsonb_build_object('provider_view_logs', n);
  delete from public.notifications      where created_at < now() - interval '12 months'; get diagnostics n = row_count; v_out := v_out || jsonb_build_object('notifications', n);

  delete from public.support_tickets t
  where t.created_at < now() - interval '24 months'
     or (
       t.user_id is not null
       and exists (
         select 1 from public.users u
         where u.id = t.user_id
           and u.customer_deleted_at is not null
           and u.customer_deleted_at < now() - interval '180 days'
       )
     );
  get diagnostics n = row_count;
  v_out := v_out || jsonb_build_object('support_tickets', n);

  delete from public.bug_reports t
  where t.created_at < now() - interval '24 months'
     or (
       t.user_id is not null
       and exists (
         select 1 from public.users u
         where u.id = t.user_id
           and u.customer_deleted_at is not null
           and u.customer_deleted_at < now() - interval '180 days'
       )
     );
  get diagnostics n = row_count;
  v_out := v_out || jsonb_build_object('bug_reports', n);

  delete from public.admin_actions      where created_at < now() - interval '3 years';   get diagnostics n = row_count; v_out := v_out || jsonb_build_object('admin_actions', n);
  delete from private.deleted_account_registrations where delete_after < now();          get diagnostics n = row_count; v_out := v_out || jsonb_build_object('deleted_account_registrations', n);
  return v_out;
end;
$$;

revoke all on function public.purge_old_rows() from public, anon, authenticated;

notify pgrst, 'reload schema';
