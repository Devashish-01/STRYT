-- Rollback for 20261216100400_sec_04_provider_location_tracking.sql

drop trigger if exists guard_provider_location_freeze on public.providers;
drop function if exists private.guard_provider_location_freeze();
drop function if exists public.provider_update_service_location(text, double precision, double precision, text);
