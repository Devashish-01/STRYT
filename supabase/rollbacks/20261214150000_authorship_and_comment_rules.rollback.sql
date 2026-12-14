-- Restores what was live before 20261214150000. That brings back posting under any name and commenting past the
-- post's comment rules, so re-apply the forward migration as soon as possible.
drop trigger if exists guard_poll_vote on public.poll_votes;
drop function if exists private.guard_poll_vote();
drop trigger if exists aa_stamp_authorship on public.community_posts;
drop trigger if exists aa_stamp_authorship on public.post_comments;
drop trigger if exists aa_stamp_authorship on public.stories;
drop function if exists private.stamp_authorship();

create policy "Allow update/delete for owners of post_comments" on public.post_comments for all
  using (((select auth.uid())::text = author_user_id)) with check (((select auth.uid())::text = author_user_id));
drop policy if exists del_own_community_posts on public.community_posts;
create policy "Allow update/delete for owners of community_posts" on public.community_posts for all
  using (((select auth.uid())::text = author_user_id)) with check (((select auth.uid())::text = author_user_id));
create policy upd_community_posts on public.community_posts for update
  using (author_user_id = (select auth.uid())::text);

create or replace function public.community_post_add_recommendation(
  p_post_id text, p_listing_type text, p_listing_id text, p_by_name text
) returns public.community_posts
language plpgsql security definer set search_path = public as $$
declare
  v_uid  text := auth.uid()::text;
  v_post public.community_posts%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_listing_type not in ('BUSINESS', 'PROVIDER') then raise exception 'INVALID_LISTING_TYPE'; end if;
  if nullif(trim(coalesce(p_listing_id, '')), '') is null then raise exception 'INVALID_LISTING'; end if;

  -- Row lock: serialises concurrent recommenders, so the append below always
  -- reads the array as it stands after any other in-flight append.
  select * into v_post from public.community_posts where id = p_post_id for update;
  if not found then raise exception 'POST_NOT_FOUND'; end if;

  update public.community_posts
     set recommendations = coalesce(recommendations, '[]'::jsonb) || jsonb_build_array(
           jsonb_build_object(
             'listingType', p_listing_type,
             'listingId',   p_listing_id,
             'byName',      coalesce(nullif(trim(coalesce(p_by_name, '')), ''), 'Someone'),
             'byUserId',    v_uid
           ))
   where id = p_post_id
  returning * into v_post;

  return v_post;
end
$$;
