-- Fix enforce_business_location_freeze() caller check inside SECURITY DEFINER:
-- `current_user` switches to function owner (`postgres`) inside SECURITY DEFINER,
-- so use `auth.uid() is not null` / `auth.role() in ('authenticated', 'anon')`
-- to enforce the freeze for all PostgREST callers while still allowing
-- migrations (where auth.uid() and auth.role() are null) and admins / service_role.

create or replace function public.enforce_business_location_freeze()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (new.lat is distinct from old.lat or new.lng is distinct from old.lng) then
    if (auth.uid() is not null or auth.role() in ('authenticated', 'anon'))
       and auth.role() is distinct from 'service_role'
       and not public.is_admin() then
      raise exception 'Business location is frozen — submit a location change for admin approval';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_business_location_freeze() from public, anon, authenticated;

notify pgrst, 'reload schema';
