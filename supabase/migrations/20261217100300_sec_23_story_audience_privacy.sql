-- SEC-23: Move story close-friends (allowed_user_ids) and hidden-from (hidden_user_ids)
-- audience lists out of public stories rows into author-only story_audiences, evaluated
-- server-side in stories_select via public.can_view_story().

create table if not exists public.story_audiences (
  story_id text primary key references public.stories(id) on delete cascade deferrable initially deferred,
  owner_type text not null,
  owner_id text not null,
  user_id text,
  allowed_user_ids text[] not null default '{}'::text[],
  hidden_user_ids text[] not null default '{}'::text[],
  updated_at timestamptz not null default now()
);

alter table public.story_audiences enable row level security;
revoke all on table public.story_audiences from public, anon, authenticated;
grant select, insert, update, delete on table public.story_audiences to authenticated, service_role;

drop policy if exists story_audiences_owner_all on public.story_audiences;
create policy story_audiences_owner_all on public.story_audiences
  for all to authenticated
  using (
    (user_id is not null and user_id = (select auth.uid())::text)
    or (owner_type = 'business' and public.can_manage_business_stories(owner_id))
    or (owner_type = 'provider' and exists (
      select 1 from public.providers p
       where p.id = story_audiences.owner_id and p.user_id = (select auth.uid())::text
    ))
    or public.is_admin()
  )
  with check (
    (user_id is not null and user_id = (select auth.uid())::text)
    or (owner_type = 'business' and public.can_manage_business_stories(owner_id))
    or (owner_type = 'provider' and exists (
      select 1 from public.providers p
       where p.id = story_audiences.owner_id and p.user_id = (select auth.uid())::text
    ))
    or public.is_admin()
  );

-- Backfill existing audience lists into story_audiences and wipe public columns on stories.
insert into public.story_audiences (story_id, owner_type, owner_id, user_id, allowed_user_ids, hidden_user_ids)
select s.id, s.owner_type, s.owner_id, s.user_id,
       coalesce(s.allowed_user_ids, '{}'::text[]),
       coalesce(s.hidden_user_ids, '{}'::text[])
  from public.stories s
 where cardinality(coalesce(s.allowed_user_ids, '{}'::text[])) > 0
    or cardinality(coalesce(s.hidden_user_ids, '{}'::text[])) > 0
on conflict (story_id) do update set
  allowed_user_ids = excluded.allowed_user_ids,
  hidden_user_ids = excluded.hidden_user_ids,
  updated_at = now();

update public.stories
   set allowed_user_ids = '{}'::text[],
       hidden_user_ids = '{}'::text[]
 where cardinality(coalesce(allowed_user_ids, '{}'::text[])) > 0
    or cardinality(coalesce(hidden_user_ids, '{}'::text[])) > 0;

create or replace function public.can_view_story(p_story_id text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
      from public.stories s
      left join public.story_audiences sa on sa.story_id = s.id
     where s.id = p_story_id
       and (
         (auth.uid() is not null and s.user_id is not null and s.user_id = auth.uid()::text)
         or (auth.uid() is not null and s.owner_type = 'business' and public.has_business_scope(s.owner_id, auth.uid()::text, 'stories'))
         or (auth.uid() is not null and s.owner_type = 'provider' and exists (
           select 1 from public.providers p where p.id = s.owner_id and p.user_id = auth.uid()::text
         ))
         or (auth.uid() is not null and public.is_admin(auth.uid()::text))
         or (
           s.visibility = 'everyone'
           and (
             auth.uid() is null
             or not (auth.uid()::text = any(coalesce(sa.hidden_user_ids, s.hidden_user_ids, '{}'::text[])))
           )
         )
         or (
           s.visibility = 'close_friends'
           and auth.uid() is not null
           and auth.uid()::text = any(coalesce(sa.allowed_user_ids, s.allowed_user_ids, '{}'::text[]))
         )
       )
  );
$$;
revoke all on function public.can_view_story(text) from public, anon;
grant execute on function public.can_view_story(text) to authenticated, service_role;

create or replace function private.isolate_story_audience()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_allowed text[] := coalesce(new.allowed_user_ids, '{}'::text[]);
  v_hidden  text[] := coalesce(new.hidden_user_ids, '{}'::text[]);
begin
  if cardinality(v_allowed) > 0 or cardinality(v_hidden) > 0 then
    insert into public.story_audiences (
      story_id, owner_type, owner_id, user_id, allowed_user_ids, hidden_user_ids, updated_at
    ) values (
      new.id, new.owner_type, new.owner_id, new.user_id, v_allowed, v_hidden, now()
    )
    on conflict (story_id) do update set
      owner_type = excluded.owner_type,
      owner_id = excluded.owner_id,
      user_id = excluded.user_id,
      allowed_user_ids = case
        when cardinality(excluded.allowed_user_ids) > 0 then excluded.allowed_user_ids
        else story_audiences.allowed_user_ids
      end,
      hidden_user_ids = case
        when cardinality(excluded.hidden_user_ids) > 0 then excluded.hidden_user_ids
        else story_audiences.hidden_user_ids
      end,
      updated_at = now();
  end if;

  new.allowed_user_ids := '{}'::text[];
  new.hidden_user_ids := '{}'::text[];
  return new;
end;
$$;
revoke all on function private.isolate_story_audience() from public, anon, authenticated;

drop trigger if exists aa_isolate_story_audience on public.stories;
create trigger aa_isolate_story_audience
  before insert or update on public.stories
  for each row execute function private.isolate_story_audience();

drop policy if exists stories_select on public.stories;
create policy stories_select on public.stories
  for select to authenticated
  using (
    public.can_view_story(id)
    and (
      expires_at > now()
      or is_highlighted
      or (user_id is not null and user_id = (select auth.uid())::text)
      or (owner_type = 'business' and public.can_manage_business_stories(owner_id))
      or (owner_type = 'provider' and exists (
        select 1 from public.providers p where p.id = stories.owner_id and p.user_id = (select auth.uid())::text
      ))
    )
    and (user_id is null or user_id = (select auth.uid())::text or not public.is_blocked_between(user_id))
    and (
      hidden_at is null
      or user_id = (select auth.uid())::text
      or (owner_type = 'business' and public.can_manage_business_stories(owner_id))
      or (owner_type = 'provider' and exists (
        select 1 from public.providers p where p.id = stories.owner_id and p.user_id = (select auth.uid())::text
      ))
      or (select public.is_admin())
    )
  );

drop policy if exists stories_select_anon on public.stories;
create policy stories_select_anon on public.stories
  for select to anon
  using (
    visibility = 'everyone'
    and (expires_at > now() or is_highlighted)
    and hidden_at is null
  );
