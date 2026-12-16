-- SEC-04: Stop tracking service providers' live movements on public.providers.
-- Freeze lat/lng on direct client updates once set (preventing tracking even from installed older apps
-- without crashing their location sync), and provide an explicit RPC for deliberate service-area edits.

create or replace function private.guard_provider_location_freeze()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if (new.lat is distinct from old.lat or new.lng is distinct from old.lng)
     and (old.lat is not null or old.lng is not null)
     and current_setting('app.allow_provider_location_change', true) is distinct from '1'
     and (auth.uid() is not null or coalesce(auth.role(), '') in ('authenticated', 'anon'))
     and coalesce(auth.role(), '') is distinct from 'service_role'
     and not public.is_admin() then
    -- Freeze silently instead of raising so older installed apps' background autoSyncLocation()
    -- keeps working without surfacing errors while provider coordinates stay fixed.
    new.lat := old.lat;
    new.lng := old.lng;
  end if;
  return new;
end;
$$;
revoke all on function private.guard_provider_location_freeze() from public, anon, authenticated;

drop trigger if exists guard_provider_location_freeze on public.providers;
create trigger guard_provider_location_freeze
  before update on public.providers
  for each row execute function private.guard_provider_location_freeze();

create or replace function public.provider_update_service_location(
  p_provider_id text,
  p_lat double precision,
  p_lng double precision,
  p_area text default null::text
)
returns public.providers
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_prov public.providers%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'INVALID_COORDINATES';
  end if;

  select * into v_prov from public.providers where id = p_provider_id for update;
  if not found then raise exception 'TARGET_NOT_FOUND'; end if;
  if v_prov.user_id is distinct from v_uid and not public.is_admin(v_uid) then
    raise exception 'NOT_ALLOWED';
  end if;

  perform set_config('app.allow_provider_location_change', '1', true);
  update public.providers
     set lat = p_lat,
         lng = p_lng
   where id = p_provider_id
  returning * into v_prov;

  return v_prov;
end;
$$;
revoke all on function public.provider_update_service_location(text, double precision, double precision, text) from public, anon;
grant execute on function public.provider_update_service_location(text, double precision, double precision, text) to authenticated, service_role;
