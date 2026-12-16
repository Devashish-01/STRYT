-- SEC-24a: compatibility half of SEC-24. Adds the totals function the new client uses. The poll_votes row policies
-- are tightened by supabase/pending-android-update/20261216102400_sec_24_poll_votes_privacy.sql, because the
-- installed Android app (1.0.118) counts poll results from those rows.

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
