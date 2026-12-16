-- Rollback SEC-02a
drop trigger if exists a0_fill_anonymous_request_owner on public.requests;
drop function if exists private.fill_anonymous_request_owner();
drop trigger if exists aa_stamp_counter_role on public.proposal_counters;
drop function if exists private.stamp_counter_role();
drop function if exists public.is_request_owner(text);
drop function if exists public.my_request_ids();
alter table public.proposal_counters drop column if exists by_role;
