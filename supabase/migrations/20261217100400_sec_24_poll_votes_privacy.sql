-- SEC-24: Stop public/anon row-level reads of poll_votes (voter user_id -> option_id mapping).
-- Voters may read only their own rows; totals are served via public.poll_vote_totals().

drop policy if exists "Allow read access to poll_votes for all" on public.poll_votes;
drop policy if exists "Allow insert/update for owners of poll_votes" on public.poll_votes;

drop policy if exists poll_votes_select_own on public.poll_votes;
create policy poll_votes_select_own on public.poll_votes
  for select to authenticated
  using (user_id = (select auth.uid())::text or public.is_admin());

drop policy if exists poll_votes_update_own on public.poll_votes;
create policy poll_votes_update_own on public.poll_votes
  for update to authenticated
  using (user_id = (select auth.uid())::text)
  with check (user_id = (select auth.uid())::text);

drop policy if exists poll_votes_delete_own on public.poll_votes;
create policy poll_votes_delete_own on public.poll_votes
  for delete to authenticated
  using (user_id = (select auth.uid())::text);

create or replace function public.poll_vote_totals(p_post_ids text[])
returns table(post_id text, option_id text, vote_count bigint)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select pv.post_id, pv.option_id, count(*)::bigint as vote_count
    from public.poll_votes pv
    join public.community_posts cp on cp.id = pv.post_id
   where pv.post_id = any(coalesce(p_post_ids, '{}'::text[]))
     and cp.hidden_at is null
   group by pv.post_id, pv.option_id;
$$;
revoke all on function public.poll_vote_totals(text[]) from public, anon;
grant execute on function public.poll_vote_totals(text[]) to authenticated, service_role;
