-- Rollback SEC-24
revoke all on function public.poll_vote_totals(text[]) from public, anon, authenticated, service_role;
drop function if exists public.poll_vote_totals(text[]);

drop policy if exists poll_votes_delete_own on public.poll_votes;
drop policy if exists poll_votes_update_own on public.poll_votes;
drop policy if exists poll_votes_select_own on public.poll_votes;

create policy "Allow insert/update for owners of poll_votes" on public.poll_votes
  as permissive for all to public
  using (((select auth.uid())::text = user_id))
  with check (((select auth.uid())::text = user_id));

create policy "Allow read access to poll_votes for all" on public.poll_votes
  as permissive for select to public
  using ((true or true));
