-- A lead belongs to a single seller. Disallow ambiguous new rows so that
-- the block check can't apply to one inbox while the second receives it.
create or replace function private.require_single_lead_target()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if num_nonnulls(new.business_id, new.provider_id) <> 1 then
    raise exception 'A new lead must have exactly one seller.' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function private.require_single_lead_target() from public, anon, authenticated;
create trigger check_single_lead_target before insert on public.leads
  for each row execute function private.require_single_lead_target();
