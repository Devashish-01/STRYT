-- A lead's seller target and sender identity are fixed once created so
-- authorized handled updates cannot move a lead across listings or senders.
create or replace function private.protect_lead_identities()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.business_id is distinct from old.business_id
     or new.provider_id is distinct from old.provider_id
     or new.from_user_id is distinct from old.from_user_id then
    raise exception 'Lead sender and seller cannot be changed.' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function private.protect_lead_identities() from public, anon, authenticated;

create trigger protect_lead_identities
  before update of business_id, provider_id, from_user_id on public.leads
  for each row execute function private.protect_lead_identities();
