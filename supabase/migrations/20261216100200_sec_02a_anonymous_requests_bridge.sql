-- SEC-02a: compatibility half of SEC-02. Gives the new client the API it needs (my_request_ids,
-- is_request_owner, proposal_counters.by_role) while requests.requester_user_id stays populated, because the
-- installed Android app (1.0.118) finds and manages a user's own anonymous requests by that column.
-- The privacy half is supabase/pending-android-update/20261216100200_sec_02_anonymous_requests_privacy.sql.

alter table public.proposal_counters
  add column if not exists by_role text;

update public.proposal_counters c
   set by_role = case when c.by_user_id = r.requester_user_id then 'requester' else 'responder' end
  from public.proposals p
  join public.requests r on r.id = p.request_id
 where p.id = c.proposal_id
   and c.by_role is null;

create or replace function private.stamp_counter_role()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  new.by_role := case
    when new.by_user_id = (
      select r.requester_user_id
        from public.proposals p
        join public.requests r on r.id = p.request_id
       where p.id = new.proposal_id
    ) then 'requester'
    else 'responder'
  end;
  return new;
end;
$$;
revoke all on function private.stamp_counter_role() from public, anon, authenticated;

drop trigger if exists aa_stamp_counter_role on public.proposal_counters;
create trigger aa_stamp_counter_role
  before insert on public.proposal_counters
  for each row execute function private.stamp_counter_role();

-- The new client sends requester_user_id = null for an anonymous post. Until the privacy half is applied,
-- the row still carries its owner. Named a0_ so it runs before every trigger that reads the owner.
create or replace function private.fill_anonymous_request_owner()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.requester_user_id is null and coalesce(new.is_anonymous, false) and auth.uid() is not null then
    new.requester_user_id := auth.uid()::text;
  end if;
  return new;
end;
$$;
revoke all on function private.fill_anonymous_request_owner() from public, anon, authenticated;

drop trigger if exists a0_fill_anonymous_request_owner on public.requests;
create trigger a0_fill_anonymous_request_owner
  before insert on public.requests
  for each row execute function private.fill_anonymous_request_owner();

create or replace function public.is_request_owner(p_request_id text)
returns boolean
language sql
volatile
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.requests r
     where r.id = p_request_id
       and r.requester_user_id = (select auth.uid())::text
  );
$$;
revoke all on function public.is_request_owner(text) from public, anon;
grant execute on function public.is_request_owner(text) to authenticated, service_role;

create or replace function public.my_request_ids()
returns setof text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select r.id
    from public.requests r
   where r.requester_user_id = (select auth.uid())::text
   order by r.created_at desc;
$$;
revoke all on function public.my_request_ids() from public, anon;
grant execute on function public.my_request_ids() to authenticated, service_role;
