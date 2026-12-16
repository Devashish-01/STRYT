-- SEC-12: Enforce server-side created_at on profile_deletion_requests so clients cannot backdate
-- a deletion request to bypass the 30-day recovery grace period.

create or replace function private.guard_deletion_request_timestamps()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if (auth.uid() is not null or coalesce(auth.role(), '') in ('authenticated', 'anon'))
     and coalesce(auth.role(), '') is distinct from 'service_role'
     and not public.is_admin() then
    if tg_op = 'INSERT' then
      new.created_at := now();
    else
      new.created_at := old.created_at;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.guard_deletion_request_timestamps() from public, anon, authenticated;

drop trigger if exists aa_guard_deletion_request_timestamps on public.profile_deletion_requests;
create trigger aa_guard_deletion_request_timestamps
  before insert or update on public.profile_deletion_requests
  for each row execute function private.guard_deletion_request_timestamps();
