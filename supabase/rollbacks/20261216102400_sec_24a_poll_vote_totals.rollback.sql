-- Rollback SEC-24a
drop function if exists public.poll_vote_totals(text[]);
