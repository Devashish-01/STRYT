-- Restores what was live before 20261214130000.
-- The trigger on spatial_ref_sys cannot be dropped (the table belongs to supabase_admin), so its function is made to
-- allow everything instead.
create or replace function private.guard_spatial_ref_sys()
returns trigger language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  return null;
end $$;

grant execute on function public._verify_entity_password(text, text, text) to authenticated;
grant execute on function public.broadcast_new_listing(text, text) to authenticated;
grant execute on function public.broadcast_offer_to_nearby(text, double precision) to authenticated;
grant execute on function public.notify_agreement_confirm(text, text) to authenticated;
