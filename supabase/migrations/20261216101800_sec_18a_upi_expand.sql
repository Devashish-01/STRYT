-- SEC-18a: compatibility half of SEC-18. Adds listing_private_contacts.upi_id, has_upi and the payment RPCs the
-- new client uses, and keeps businesses/providers.upi_id populated because the installed Android app (1.0.118)
-- builds every UPI payment from that column. The column is masked by
-- supabase/pending-android-update/20261216101800_sec_18_upi_id_masking_and_payment_rpc.sql.

alter table public.listing_private_contacts
  add column if not exists upi_id text;

alter table public.businesses
  add column if not exists has_upi boolean not null default false;

alter table public.providers
  add column if not exists has_upi boolean not null default false;

-- Backfill existing UPI IDs into listing_private_contacts and wipe them from public rows.
insert into public.listing_private_contacts (
  target_type, target_id, phone, whatsapp, email, address_line1, lat, lng, upi_id, updated_at
)
select 'BUSINESS', b.id, b.phone, b.whatsapp, b.email, b.address_line1, b.lat, b.lng, nullif(btrim(b.upi_id), ''), now()
  from public.businesses b
 where nullif(btrim(coalesce(b.upi_id, '')), '') is not null
on conflict (target_type, target_id) do update
   set upi_id = coalesce(excluded.upi_id, listing_private_contacts.upi_id),
       updated_at = now();

insert into public.listing_private_contacts (
  target_type, target_id, phone, email, lat, lng, upi_id, updated_at
)
select 'PROVIDER', p.id, p.phone, p.email, p.lat, p.lng, nullif(btrim(p.upi_id), ''), now()
  from public.providers p
 where nullif(btrim(coalesce(p.upi_id, '')), '') is not null
on conflict (target_type, target_id) do update
   set upi_id = coalesce(excluded.upi_id, listing_private_contacts.upi_id),
       updated_at = now();

update public.businesses b
   set has_upi = coalesce(
         nullif(btrim(coalesce(b.upi_id, '')), '') is not null
         or exists (
           select 1 from public.listing_private_contacts lpc
            where lpc.target_type = 'BUSINESS' and lpc.target_id = b.id and nullif(btrim(coalesce(lpc.upi_id, '')), '') is not null
         ),
         false
       )
 where b.upi_id is not null or b.has_upi = false;

update public.providers p
   set has_upi = coalesce(
         nullif(btrim(coalesce(p.upi_id, '')), '') is not null
         or exists (
           select 1 from public.listing_private_contacts lpc
            where lpc.target_type = 'PROVIDER' and lpc.target_id = p.id and nullif(btrim(coalesce(lpc.upi_id, '')), '') is not null
         ),
         false
       )
 where p.upi_id is not null or p.has_upi = false;

-- Update private.sync_listing_privacy() to isolate upi_id (keeping empty string "" as explicit clear).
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
  v_upi text;
begin
  if tg_op = 'UPDATE' then
    select * into v_priv
    from public.listing_private_contacts
    where target_type = v_type and target_id = new.id;
  end if;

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

  -- While the column is still public it is the source of truth: a changed value (including a cleared one,
  -- which the previous app sends as null) wins over the private copy.
  if tg_op = 'UPDATE' and new.upi_id is not distinct from old.upi_id then
    v_upi := coalesce(nullif(btrim(coalesce(new.upi_id, '')), ''), v_priv.upi_id);
  else
    v_upi := nullif(btrim(coalesce(new.upi_id, '')), '');
  end if;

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
    target_type, target_id, phone, whatsapp, email, address_line1, lat, lng, upi_id, updated_at
  ) values (
    v_type, new.id, v_phone, v_whatsapp, v_email, v_address, v_lat, v_lng, v_upi, now()
  )
  on conflict (target_type, target_id) do update set
    phone = excluded.phone,
    whatsapp = excluded.whatsapp,
    email = excluded.email,
    address_line1 = excluded.address_line1,
    lat = excluded.lat,
    lng = excluded.lng,
    upi_id = excluded.upi_id,
    updated_at = now();

  new.has_upi := (v_upi is not null);
  new.upi_id := v_upi;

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

-- Keep pg_my_stays working by sourcing UPI from listing_private_contacts for linked residents.
create or replace function public.pg_my_stays()
returns table(
  resident_id uuid, business_id text, business_name text, business_avatar text,
  business_area text, business_city text, business_phone text, business_upi_id text,
  business_upi_qr_path text, room_label text, bed_label text, monthly_rent integer,
  deposit_amount integer, due_day smallint, move_in_date date, move_out_date date,
  link_status text, status text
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
    coalesce(nullif(b.upi_id, ''), lpc.upi_id) as business_upi_id,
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
  left join public.listing_private_contacts lpc
    on lpc.target_type = 'BUSINESS' and lpc.target_id = b.id
  where r.user_id = (select auth.uid())::text
    and r.status in ('ACTIVE', 'NOTICE')
    and r.link_status = 'LINKED'
    and b.deleted_at is null
  order by r.created_at desc;
$$;
revoke all on function public.pg_my_stays() from public, anon;
grant execute on function public.pg_my_stays() to authenticated, service_role;

create table if not exists private.upi_lookup_log (
  user_id text not null references public.users(id) on delete cascade,
  target_key text not null,
  created_at timestamptz not null default now()
);
create index if not exists upi_lookup_log_user_idx on private.upi_lookup_log (user_id, created_at desc);
revoke all on table private.upi_lookup_log from public, anon, authenticated;

create or replace function public.get_payment_upi_destination(
  p_target_type text,
  p_target_id text,
  p_context_type text default null::text,
  p_context_id text default null::text
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_type text := upper(trim(coalesce(p_target_type, '')));
  v_ctx text := upper(trim(coalesce(p_context_type, '')));
  v_upi text;
  v_allowed boolean := false;
  v_target_key text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if v_type not in ('BUSINESS', 'PROVIDER') or nullif(trim(coalesce(p_target_id, '')), '') is null then
    raise exception 'INVALID_TARGET';
  end if;

  if v_type = 'BUSINESS' then
    select coalesce(nullif(btrim(lpc.upi_id), ''), nullif(btrim(b.upi_id), ''))
      into v_upi
      from public.businesses b
      left join public.listing_private_contacts lpc
        on lpc.target_type = 'BUSINESS' and lpc.target_id = b.id
     where b.id = p_target_id;
  else
    select coalesce(nullif(btrim(lpc.upi_id), ''), nullif(btrim(p.upi_id), ''))
      into v_upi
      from public.providers p
      left join public.listing_private_contacts lpc
        on lpc.target_type = 'PROVIDER' and lpc.target_id = p.id
     where p.id = p_target_id;
  end if;

  -- Owners and payment staff can always inspect their own UPI ID.
  if (v_type = 'BUSINESS' and public.has_business_scope(p_target_id, v_uid, 'money'))
     or (v_type = 'PROVIDER' and exists (select 1 from public.providers p where p.id = p_target_id and p.user_id = v_uid))
     or public.is_admin(v_uid) then
    return v_upi;
  end if;

  if v_ctx = 'APPOINTMENT' and p_context_id is not null then
    v_allowed := exists (
      select 1 from public.appointments a
       where a.id = p_context_id
         and a.customer_user_id = v_uid
         and a.target_type = v_type
         and a.target_id = p_target_id
         and a.status in ('PENDING', 'ACCEPTED')
         and a.payment_status in ('UNPAID', 'REJECTED', 'PENDING_CONFIRM')
    );
  elsif v_ctx = 'QUEUE_TOKEN' and p_context_id is not null then
    v_allowed := v_type = 'BUSINESS' and exists (
      select 1 from public.queue_tokens q
       where q.id::text = p_context_id
         and q.customer_user_id = v_uid
         and q.business_id = p_target_id
         and q.status in ('WAITING', 'CALLED', 'SERVED')
    );
  elsif v_ctx = 'AGREEMENT' and p_context_id is not null then
    v_allowed := exists (
      select 1 from public.agreements a
       where a.id = p_context_id
         and (a.requester_user_id = v_uid or a.responder_user_id = v_uid)
         and a.status in ('PENDING', 'ACTIVE', 'CONFIRMED')
    );
  elsif v_ctx = 'BULK_DEAL' and p_context_id is not null then
    v_allowed := v_type = 'BUSINESS' and exists (
      select 1
        from public.bulk_deal_pledges bp
        join public.bulk_deals bd on bd.id = bp.deal_id
       where bp.deal_id = p_context_id
         and bp.user_id = v_uid
         and bd.business_id = p_target_id
         and bp.deposit_status in ('UNPAID', 'REJECTED', 'PENDING_CONFIRM')
    );
  elsif v_ctx = 'PG_RESIDENT' and p_context_id is not null then
    v_allowed := v_type = 'BUSINESS' and exists (
      select 1 from public.pg_residents r
       where r.id::text = p_context_id
         and r.user_id = v_uid
         and r.business_id = p_target_id
         and r.status in ('ACTIVE', 'NOTICE')
         and r.link_status = 'LINKED'
    );
  elsif v_ctx in ('WALK_IN', 'CUSTOM') then
    -- Pre-claim sheets open before a payment row exists; require active listing with payments enabled
    -- plus a strict per-user anti-harvesting rate limit across distinct targets.
    if (v_type = 'BUSINESS' and exists (
      select 1 from public.businesses b
       where b.id = p_target_id and b.status = 'ACTIVE' and coalesce(b.owner_enabled, true) and b.deleted_at is null
    )) or (v_type = 'PROVIDER' and v_ctx = 'CUSTOM' and exists (
      select 1 from public.providers p
       where p.id = p_target_id and p.status = 'ACTIVE' and coalesce(p.owner_enabled, true) and p.deleted_at is null
    )) then
      if public.seller_feature_enabled_for_write(lower(v_type), p_target_id, 'payments') then
        v_target_key := v_type || ':' || p_target_id;
        perform pg_advisory_xact_lock(hashtextextended('upi_lookup:' || v_uid, 0));
        if not exists (
          select 1 from private.upi_lookup_log l
           where l.user_id = v_uid and l.target_key = v_target_key and l.created_at > now() - interval '12 hours'
        ) then
          if (select count(distinct l.target_key) from private.upi_lookup_log l
               where l.user_id = v_uid and l.created_at > now() - interval '1 hour') >= 5
             or (select count(distinct l.target_key) from private.upi_lookup_log l
               where l.user_id = v_uid and l.created_at > now() - interval '24 hours') >= 12 then
            raise exception 'RATE_LIMIT_EXCEEDED';
          end if;
          insert into private.upi_lookup_log (user_id, target_key) values (v_uid, v_target_key);
          delete from private.upi_lookup_log where user_id = v_uid and created_at < now() - interval '2 days';
        end if;
        v_allowed := true;
      end if;
    end if;
  end if;

  if not v_allowed then
    raise exception 'PAYMENT_CONTEXT_REQUIRED' using errcode = '42501';
  end if;

  return v_upi;
end;
$$;
revoke all on function public.get_payment_upi_destination(text, text, text, text) from public, anon;
grant execute on function public.get_payment_upi_destination(text, text, text, text) to authenticated, service_role;

create or replace function public.set_listing_upi(
  p_target_type text,
  p_target_id text,
  p_upi_id text default null::text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_type text := upper(trim(coalesce(p_target_type, '')));
  v_clean text := coalesce(nullif(btrim(coalesce(p_upi_id, '')), ''), '');
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if v_type = 'BUSINESS' then
    if not public.has_business_scope(p_target_id, v_uid, 'money') and not public.is_admin() then
      raise exception 'NOT_AUTHORIZED';
    end if;
    update public.businesses set upi_id = v_clean where id = p_target_id;
  elsif v_type = 'PROVIDER' then
    if not exists (select 1 from public.providers p where p.id = p_target_id and p.user_id = v_uid) and not public.is_admin() then
      raise exception 'NOT_AUTHORIZED';
    end if;
    update public.providers set upi_id = v_clean where id = p_target_id;
  else
    raise exception 'INVALID_TARGET';
  end if;
end;
$$;
revoke all on function public.set_listing_upi(text, text, text) from public, anon;
grant execute on function public.set_listing_upi(text, text, text) to authenticated, service_role;
