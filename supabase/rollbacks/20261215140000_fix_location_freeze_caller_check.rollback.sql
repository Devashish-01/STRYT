-- Rollback for 20261215140000_fix_location_freeze_caller_check.sql.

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

notify pgrst, 'reload schema';
