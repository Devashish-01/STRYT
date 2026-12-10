-- 20261209020000_my_engagement_summary.sql
--
-- Opt-in surfaces: show a feature's menu rows only to people who use it.
--
-- My Stay (PG / hostel), Queues and Deals used to be listed for every user, and Home and
-- Profile each ran pg_my_stays() + pg_my_pending_invites() on every load for every user,
-- although almost nobody lives in a STRYT-listed PG. This one call answers "which of these
-- does this person use?" with four EXISTS probes on indexed columns, so the app can hide
-- the rest and skip the PG calls entirely for everyone else.
--
-- The client treats a failed call as "show everything" (the pre-migration behaviour), so the
-- web build can ship before or after this migration without hiding anything wrongly.

-- Every probe is index-backed by indexes that already exist on staging and production:
-- pg_residents_user_status_idx, queue_tokens_customer_idx, agreements_requester_idx and
-- agreements_responder_idx (checked in pg_indexes before applying; no new index needed).

create or replace function public.my_engagement_summary()
returns table (
  has_stay boolean,
  has_stay_invite boolean,
  has_queues boolean,
  has_agreements boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '42501';
  end if;

  return query
  select
    -- Any linked residency, past ones included: a resident who moved out still needs
    -- their rent receipts and deposit history.
    exists (
      select 1 from public.pg_residents r
       where r.user_id = v_uid and r.link_status = 'LINKED'
    ),
    -- Same rule as pg_my_pending_invites() (named invite, or phone-matched unlinked bed).
    exists (select 1 from public.pg_my_pending_invites()),
    exists (select 1 from public.queue_tokens q where q.customer_user_id = v_uid),
    exists (
      select 1 from public.agreements a
       where a.requester_user_id = v_uid or a.responder_user_id = v_uid
    );
end
$$;
revoke all on function public.my_engagement_summary() from public, anon;
grant execute on function public.my_engagement_summary() to authenticated;
