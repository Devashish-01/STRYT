-- Rollback for 20261215130000_privacy_verification_notes_and_retention_cleanup.sql.
-- Restores private contact/location fields and verification notes onto public.businesses / public.providers,
-- removes the privacy sync triggers and private tables, and restores prior trigger/retention definitions.

drop trigger if exists zz_sync_listing_privacy on public.businesses;
drop trigger if exists zz_sync_listing_privacy on public.providers;
drop trigger if exists zz_cleanup_listing_privacy on public.businesses;
drop trigger if exists zz_cleanup_listing_privacy on public.providers;

update public.businesses b
set
  phone = coalesce(b.phone, lpc.phone),
  whatsapp = coalesce(b.whatsapp, lpc.whatsapp),
  email = coalesce(b.email, lpc.email),
  address_line1 = coalesce(b.address_line1, lpc.address_line1),
  lat = coalesce(lpc.lat, b.lat),
  lng = coalesce(lpc.lng, b.lng),
  geom = case
    when coalesce(lpc.lat, b.lat) is not null and coalesce(lpc.lng, b.lng) is not null
      then ST_SetSRID(ST_MakePoint(coalesce(lpc.lng, b.lng), coalesce(lpc.lat, b.lat)), 4326)::geography
    else b.geom
  end
from public.listing_private_contacts lpc
where lpc.target_type = 'BUSINESS' and lpc.target_id = b.id;

update public.providers p
set
  phone = coalesce(p.phone, lpc.phone),
  email = coalesce(p.email, lpc.email),
  lat = coalesce(lpc.lat, p.lat),
  lng = coalesce(lpc.lng, p.lng),
  geom = case
    when coalesce(lpc.lat, p.lat) is not null and coalesce(lpc.lng, p.lng) is not null
      then ST_SetSRID(ST_MakePoint(coalesce(lpc.lng, p.lng), coalesce(lpc.lat, p.lat)), 4326)::geography
    else p.geom
  end
from public.listing_private_contacts lpc
where lpc.target_type = 'PROVIDER' and lpc.target_id = p.id;

update public.businesses b
set
  verification_reason = lvn.verification_reason,
  verification_reviewed_by = lvn.verification_reviewed_by
from public.listing_verification_notes lvn
where lvn.target_type = 'BUSINESS' and lvn.target_id = b.id;

update public.providers p
set
  verification_reason = lvn.verification_reason,
  verification_reviewed_by = lvn.verification_reviewed_by
from public.listing_verification_notes lvn
where lvn.target_type = 'PROVIDER' and lvn.target_id = p.id;

drop function if exists private.sync_listing_privacy();
drop function if exists private.cleanup_listing_privacy_on_delete();
drop table if exists public.listing_private_contacts;
drop table if exists public.listing_verification_notes;

create or replace function public.enforce_business_location_freeze()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (new.lat is distinct from old.lat or new.lng is distinct from old.lng) then
    if auth.role() is distinct from 'service_role' and not public.is_admin() then
      raise exception 'Business location is frozen — submit a location change for admin approval';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_business_location_freeze() from public, anon, authenticated;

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
  delete from public.support_tickets    where created_at < now() - interval '24 months'; get diagnostics n = row_count; v_out := v_out || jsonb_build_object('support_tickets', n);
  delete from public.bug_reports        where created_at < now() - interval '24 months'; get diagnostics n = row_count; v_out := v_out || jsonb_build_object('bug_reports', n);
  delete from public.admin_actions      where created_at < now() - interval '3 years';   get diagnostics n = row_count; v_out := v_out || jsonb_build_object('admin_actions', n);
  delete from private.deleted_account_registrations where delete_after < now();          get diagnostics n = row_count; v_out := v_out || jsonb_build_object('deleted_account_registrations', n);
  return v_out;
end;
$$;

revoke all on function public.purge_old_rows() from public, anon, authenticated;

notify pgrst, 'reload schema';
