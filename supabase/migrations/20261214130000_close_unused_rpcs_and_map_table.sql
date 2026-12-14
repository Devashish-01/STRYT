-- Closes database entry points that any signed-in (or signed-out) caller could abuse. Found by auditing the live
-- database; no app, edge function or job calls any of the functions below.
--
--  * public.spatial_ref_sys (PostGIS) is writable by anon and authenticated: the grants belong to supabase_admin, so
--    they cannot be revoked here. Deleting rows breaks coordinate transforms. A trigger refuses those roles' writes.
--  * _verify_entity_password was callable directly, skipping verify_business_password's owner/staff check, so a
--    stranger could guess business passwords and lock the staff out.
--  * broadcast_new_listing and broadcast_offer_to_nearby could push up to 250 people per call, as often as wanted.
--  * notify_agreement_confirm let either party of an agreement push the other any number of times.

create or replace function private.guard_spatial_ref_sys()
returns trigger language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  if current_user in ('anon', 'authenticated') then
    raise exception 'SPATIAL_REF_SYS_READ_ONLY' using errcode = '42501';
  end if;
  return null;
end $$;
create or replace trigger guard_spatial_ref_sys before insert or update or delete or truncate
  on public.spatial_ref_sys for each statement execute function private.guard_spatial_ref_sys();

-- Still used inside set_entity_password, clear_entity_password, set_entity_recovery, verify_business_password and
-- verify_provider_password, which run as the owner and are unaffected.
revoke all on function public._verify_entity_password(text, text, text) from public, anon, authenticated;
grant execute on function public._verify_entity_password(text, text, text) to service_role;

revoke all on function public.broadcast_new_listing(text, text) from public, anon, authenticated;
grant execute on function public.broadcast_new_listing(text, text) to service_role;
revoke all on function public.broadcast_offer_to_nearby(text, double precision) from public, anon, authenticated;
grant execute on function public.broadcast_offer_to_nearby(text, double precision) to service_role;
revoke all on function public.notify_agreement_confirm(text, text) from public, anon, authenticated;
grant execute on function public.notify_agreement_confirm(text, text) to service_role;
