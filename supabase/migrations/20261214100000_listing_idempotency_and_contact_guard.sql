-- ISSUE-006 / ISSUE-010: one listing per registration attempt, and a reachable contact number on every listing.
--
-- 1. businesses.client_submission_id: the app sends one id per registration attempt, so a retried submit cannot
--    create a second business. Providers already hold one row per user (idx_providers_one_per_user).
-- 2. Listing phone and WhatsApp numbers written by signed-in users are checked and stored as +91XXXXXXXXXX. Only
--    values being inserted or changed are checked, so existing rows stay editable. Writes without a signed-in user
--    (service role, SQL, seeds) are left alone.
--
-- Rollback: supabase/rollbacks/20261214100000_listing_idempotency_and_contact_guard.rollback.sql
-- Test:     supabase/tests/listing_contact_guard.test.sql

alter table public.businesses add column if not exists client_submission_id uuid;

comment on column public.businesses.client_submission_id is
  'Id of the registration attempt that created the listing; unique per owner while the listing is not deleted.';

create unique index if not exists idx_businesses_owner_submission
  on public.businesses (owner_user_id, client_submission_id)
  where client_submission_id is not null and status <> 'DELETED';

create schema if not exists private;

-- Ten national digits starting 1-9 (a mobile, or a landline with its STD code) that are not a sample number.
-- Returns the stored +91 form, or null when customers could not reach it. Mirrors contactNumberProblem in
-- src/lib/phone.ts.
create or replace function private.normalize_contact_number(p_input text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
           when n.d ~ '^[1-9][0-9]{9}$'
            and n.d !~ '^([0-9])\1{9}$'
            and position(n.d in '01234567890123456789') = 0
            and position(n.d in '98765432109876543210') = 0
            and n.d !~ '^([0-9][0-9])\1{4}$'
            and n.d !~ '^([0-9]{5})\1$'
           then '+91' || n.d
         end
    from (
      select case
               when length(r.digits) = 11 and left(r.digits, 1) = '0' then substr(r.digits, 2)
               when length(r.digits) = 12 and left(r.digits, 2) = '91' then substr(r.digits, 3)
               else r.digits
             end as d
        from (select regexp_replace(coalesce(p_input, ''), '[^0-9]', '', 'g') as digits) r
    ) n
$$;

revoke all on function private.normalize_contact_number(text) from public, anon, authenticated;

-- The value to store for a number being written; raises when customers could not reach it.
create or replace function private.stored_contact_number(p_new text, p_old text, p_required boolean)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_new text := btrim(coalesce(p_new, ''));
  v_old text := btrim(coalesce(p_old, ''));
  v_stored text := private.normalize_contact_number(v_new);
begin
  if v_stored is not null then
    return v_stored;
  end if;
  if v_new = '' then
    if p_required then
      raise exception using errcode = 'P0001', message = 'CONTACT_NUMBER_REQUIRED';
    end if;
    return null;
  end if;
  -- An old entry rewritten in another format is not a new number, so it does not block the edit.
  if v_old <> ''
     and right(regexp_replace(v_new, '[^0-9]', '', 'g'), 10) = right(regexp_replace(v_old, '[^0-9]', '', 'g'), 10) then
    return p_old;
  end if;
  raise exception using errcode = 'P0001', message = 'CONTACT_NUMBER_INVALID';
end;
$$;

revoke all on function private.stored_contact_number(text, text, boolean) from public, anon, authenticated;

create or replace function public.guard_listing_contact()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return new;  -- service role, SQL and seeds
  end if;

  if tg_op = 'INSERT' then
    new.phone := private.stored_contact_number(new.phone, null, true);
  elsif new.phone is distinct from old.phone
        and not (btrim(coalesce(new.phone, '')) = '' and btrim(coalesce(old.phone, '')) = '') then
    new.phone := private.stored_contact_number(new.phone, old.phone, true);
  end if;

  -- Only businesses have a WhatsApp column; the references below are never evaluated for providers.
  if tg_table_name = 'businesses' then
    if tg_op = 'INSERT' then
      new.whatsapp := private.stored_contact_number(new.whatsapp, null, false);
    elsif new.whatsapp is distinct from old.whatsapp then
      new.whatsapp := private.stored_contact_number(new.whatsapp, old.whatsapp, false);
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.guard_listing_contact() from public, anon, authenticated;

drop trigger if exists trg_validate_listing_contact on public.businesses;
create trigger trg_validate_listing_contact
  before insert or update of phone, whatsapp on public.businesses
  for each row execute function public.guard_listing_contact();

drop trigger if exists trg_validate_listing_contact on public.providers;
create trigger trg_validate_listing_contact
  before insert or update of phone on public.providers
  for each row execute function public.guard_listing_contact();
