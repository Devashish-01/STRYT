-- Rollback SEC-23
drop policy if exists stories_select_anon on public.stories;

update public.stories s
   set allowed_user_ids = sa.allowed_user_ids,
       hidden_user_ids = sa.hidden_user_ids
  from public.story_audiences sa
 where sa.story_id = s.id;

drop trigger if exists aa_isolate_story_audience on public.stories;
drop function if exists private.isolate_story_audience();

drop policy if exists stories_select on public.stories;
create policy stories_select on public.stories
  for select to public
  using (
    (
      (visibility = 'everyone'::text and not coalesce((select auth.uid())::text = any (hidden_user_ids), false))
      or (visibility = 'close_friends'::text and coalesce((select auth.uid())::text = any (allowed_user_ids), false))
      or (user_id is not null and user_id = (select auth.uid())::text)
      or ((select auth.uid()) is not null and owner_type = 'business'::text and can_manage_business_stories(owner_id))
    )
    and (
      expires_at > now()
      or is_highlighted
      or (user_id is not null and user_id = (select auth.uid())::text)
      or ((select auth.uid()) is not null and owner_type = 'business'::text and can_manage_business_stories(owner_id))
      or (owner_type = 'provider'::text and exists (
        select 1 from providers p where p.id = stories.owner_id and p.user_id = (select auth.uid())::text
      ))
    )
    and (user_id is null or user_id = (select auth.uid())::text or not is_blocked_between(user_id))
    and (
      hidden_at is null
      or user_id = (select auth.uid())::text
      or (owner_type = 'business'::text and can_manage_business_stories(owner_id))
      or (owner_type = 'provider'::text and exists (
        select 1 from providers p where p.id = stories.owner_id and p.user_id = (select auth.uid())::text
      ))
      or (select is_admin())
    )
  );

revoke all on function public.can_view_story(text) from public, anon, authenticated, service_role;
drop function if exists public.can_view_story(text);
drop table if exists public.story_audiences;
