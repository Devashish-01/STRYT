-- Who a post, comment, story or recommendation says it is from, and who may comment, are decided by the database.
-- Apply after 20261214120000 (uses private.person_label).
--
-- Found by auditing the live database:
--  * community_posts, post_comments and stories stored the author_name and author_avatar the app sent, and a post could
--    claim to come from any business, so anyone could post as anyone.
--  * The author FOR ALL policy on post_comments also allowed inserts, so the comment rules (off, followers only,
--    nearby, blocks, rate limit) were never enforced.
--  * Authors could update posts directly, including their like count and a list of invented recommendations. Every
--    edit the app makes goes through a function.
--  * community_post_add_recommendation stored the name the app sent (the screens sent the real name even for people
--    who post under an alias), allowed repeats and ignored blocks.
--  * Poll votes were accepted after the poll closed and for options the poll does not have.

-- Direct app writes get their author from the signed-in account. Server jobs, SQL and service-role writes keep what
-- they set. No function inserts into these tables, so every insert with a user token is a direct one.
create or replace function private.stamp_authorship()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid text := auth.uid()::text;
  v_name text;
  v_avatar text;
  v_listing_name text;
  v_listing_avatar text;
begin
  if coalesce(auth.role(), '') <> 'authenticated' then return new; end if;

  if tg_table_name = 'post_comments' then
    v_name := private.person_label(v_uid);
    select u.avatar into v_avatar from public.users u where u.id = v_uid;
    -- A seller may reply under their own listing's name; no other name is accepted.
    if new.author_name is distinct from v_name then
      select l.name, l.avatar into v_listing_name, v_listing_avatar from (
        select b.name, b.cover_image as avatar from public.businesses b
         where b.name = new.author_name and public.has_business_access(b.id, v_uid)
        union all
        select p.display_name, p.avatar from public.providers p
         where p.display_name = new.author_name and p.user_id = v_uid
      ) l limit 1;
      if found then
        v_name := v_listing_name;
        v_avatar := v_listing_avatar;
      end if;
    end if;
    new.author_name := v_name;
    new.author_avatar := coalesce(v_avatar, '');
    new.created_at := now();
    new.pinned_at := null;
    new.edited_at := null;
    return new;
  end if;

  if tg_table_name = 'community_posts' then
    if tg_op = 'UPDATE' then
      new.author_user_id := old.author_user_id;
      new.author_type := old.author_type;
      new.author_ref_id := old.author_ref_id;
      new.author_name := old.author_name;
      new.author_avatar := old.author_avatar;
      return new;
    end if;
    if new.author_type = 'business' then
      select b.name, b.cover_image into v_name, v_avatar from public.businesses b
       where b.id = new.author_ref_id and public.has_business_access(b.id, v_uid);
    elsif new.author_type = 'provider' then
      select p.display_name, p.avatar into v_name, v_avatar from public.providers p
       where p.id = new.author_ref_id and p.user_id = v_uid;
    else
      new.author_type := 'user';
      if new.author_ref_id is distinct from v_uid then new.author_ref_id := null; end if;
      v_name := private.person_label(v_uid);
      select u.avatar into v_avatar from public.users u where u.id = v_uid;
    end if;
    if v_name is null then
      raise exception 'You cannot post as this listing.' using errcode = '42501';
    end if;
    new.author_name := v_name;
    new.author_avatar := coalesce(v_avatar, '');
    new.likes_count := 0;
    new.comments_count := 0;
    new.recommendations := '[]'::jsonb;
    new.created_at := now();
    new.poll_ended_notified_at := null;
    return new;
  end if;

  -- stories: the insert and update policies already require owning the listing the story belongs to.
  if tg_op = 'UPDATE' then
    new.owner_type := old.owner_type;
    new.owner_id := old.owner_id;
    new.user_id := old.user_id;
    new.author_name := old.author_name;
    new.author_avatar := old.author_avatar;
    new.created_at := old.created_at;
    new.expires_at := old.expires_at;
    return new;
  end if;
  if new.owner_type = 'business' then
    select b.name, b.cover_image into v_name, v_avatar from public.businesses b where b.id = new.owner_id;
  elsif new.owner_type = 'provider' then
    select p.display_name, p.avatar into v_name, v_avatar from public.providers p where p.id = new.owner_id;
  end if;
  if v_name is null then
    v_name := private.person_label(v_uid);
    select u.avatar into v_avatar from public.users u where u.id = v_uid;
  end if;
  new.author_name := v_name;
  new.author_avatar := coalesce(v_avatar, '');
  new.created_at := now();
  -- The longest story the app offers is seven days.
  new.expires_at := least(coalesce(new.expires_at, now() + interval '24 hours'), now() + interval '168 hours');
  return new;
end $$;
revoke all on function private.stamp_authorship() from public, anon, authenticated;

-- "aa_" so it runs before the other BEFORE triggers, which then see the corrected author.
create or replace trigger aa_stamp_authorship before insert or update on public.community_posts
  for each row execute function private.stamp_authorship();
create or replace trigger aa_stamp_authorship before insert on public.post_comments
  for each row execute function private.stamp_authorship();
create or replace trigger aa_stamp_authorship before insert or update on public.stories
  for each row execute function private.stamp_authorship();

-- Comments: the insert policy (can_comment_on_post) is now the only way in; edits and pins go through functions, and
-- del_post_comments lets authors delete their own.
drop policy if exists "Allow update/delete for owners of post_comments" on public.post_comments;

-- Posts: authors delete their own; editing, resolving and profile visibility go through functions.
drop policy if exists "Allow update/delete for owners of community_posts" on public.community_posts;
drop policy if exists upd_community_posts on public.community_posts;
drop policy if exists del_own_community_posts on public.community_posts;
create policy del_own_community_posts on public.community_posts for delete
  using (author_user_id = (select auth.uid())::text);

create or replace function public.community_post_add_recommendation(
  p_post_id text, p_listing_type text, p_listing_id text, p_by_name text
) returns public.community_posts
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid  text := auth.uid()::text;
  v_post public.community_posts%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_listing_type not in ('BUSINESS', 'PROVIDER') then raise exception 'INVALID_LISTING_TYPE'; end if;
  if nullif(trim(coalesce(p_listing_id, '')), '') is null then raise exception 'INVALID_LISTING'; end if;

  -- Row lock: serialises concurrent recommenders, so the append below reads the array as it stands.
  select * into v_post from public.community_posts where id = p_post_id for update;
  if not found or v_post.hidden_at is not null then raise exception 'POST_NOT_FOUND'; end if;
  perform private.assert_not_blocked(v_uid, v_post.author_user_id);

  if not exists (
    select 1 from public.businesses
     where p_listing_type = 'BUSINESS' and id = p_listing_id and status = 'ACTIVE'
    union all
    select 1 from public.providers
     where p_listing_type = 'PROVIDER' and id = p_listing_id and status = 'ACTIVE'
  ) then
    raise exception 'INVALID_LISTING';
  end if;

  -- Recommending the same place again changes nothing, and one person cannot fill a post.
  if exists (
    select 1 from jsonb_array_elements(coalesce(v_post.recommendations, '[]'::jsonb)) r
     where r->>'byUserId' = v_uid and r->>'listingId' = p_listing_id
  ) then
    return v_post;
  end if;
  if (select count(*) from jsonb_array_elements(coalesce(v_post.recommendations, '[]'::jsonb)) r
       where r->>'byUserId' = v_uid) >= 5 then
    raise exception 'RECOMMENDATION_LIMIT';
  end if;

  -- p_by_name is ignored: the name comes from the account. It stays in the signature for installed apps.
  update public.community_posts
     set recommendations = coalesce(recommendations, '[]'::jsonb) || jsonb_build_array(
           jsonb_build_object('listingType', p_listing_type, 'listingId', p_listing_id,
             'byName', private.person_label(v_uid), 'byUserId', v_uid))
   where id = p_post_id
  returning * into v_post;
  return v_post;
end $$;
revoke all on function public.community_post_add_recommendation(text, text, text, text) from public, anon;
grant execute on function public.community_post_add_recommendation(text, text, text, text) to authenticated;

-- A vote counts only while the poll is open, for one of its options, and not between blocked people.
create or replace function private.guard_poll_vote()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_post record;
begin
  select p.author_user_id, p.poll_ends_at, p.poll_options, p.hidden_at into v_post
    from public.community_posts p where p.id = new.post_id;
  if not found or v_post.hidden_at is not null then
    raise exception 'POLL_UNAVAILABLE' using errcode = '42501';
  end if;
  if v_post.poll_ends_at is not null and v_post.poll_ends_at <= now() then
    raise exception 'POLL_CLOSED' using errcode = '42501';
  end if;
  if not exists (
    select 1 from jsonb_array_elements(coalesce(v_post.poll_options, '[]'::jsonb)) o where o->>'id' = new.option_id
  ) then
    raise exception 'POLL_OPTION_UNKNOWN' using errcode = '22023';
  end if;
  perform private.assert_not_blocked(new.user_id, v_post.author_user_id);
  return new;
end $$;
revoke all on function private.guard_poll_vote() from public, anon, authenticated;
create or replace trigger guard_poll_vote before insert or update on public.poll_votes
  for each row execute function private.guard_poll_vote();
