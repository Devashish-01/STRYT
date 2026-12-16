-- SEC-13: Isolate KYC verification_documents into RLS-protected listing_verification_docs
-- and validate every submitted storage path sits strictly under the listing owner's <uid>/ folder.

create table if not exists public.listing_verification_docs (
  target_type text not null check (target_type in ('BUSINESS', 'PROVIDER')),
  target_id text not null,
  owner_user_id text not null references public.users(id) on delete cascade,
  verification_documents text[] not null default '{}'::text[],
  verification_document_url text,
  updated_at timestamptz not null default now(),
  primary key (target_type, target_id)
);
alter table public.listing_verification_docs enable row level security;
revoke all on table public.listing_verification_docs from public, anon, authenticated;
grant select on table public.listing_verification_docs to authenticated, service_role;

drop policy if exists lvd_select_owner_or_admin on public.listing_verification_docs;
create policy lvd_select_owner_or_admin on public.listing_verification_docs
  for select to authenticated
  using (owner_user_id = (select auth.uid())::text or public.is_admin());

-- Backfill any pre-existing docs on businesses / providers and clear them from the public rows.
insert into public.listing_verification_docs (
  target_type, target_id, owner_user_id, verification_documents, verification_document_url
)
select 'BUSINESS', b.id, b.owner_user_id, coalesce(b.verification_documents, '{}'::text[]), b.verification_document_url
  from public.businesses b
 where b.owner_user_id is not null
   and (cardinality(b.verification_documents) > 0 or nullif(trim(coalesce(b.verification_document_url, '')), '') is not null)
on conflict (target_type, target_id) do update
   set owner_user_id = excluded.owner_user_id,
       verification_documents = excluded.verification_documents,
       verification_document_url = excluded.verification_document_url,
       updated_at = now();

insert into public.listing_verification_docs (
  target_type, target_id, owner_user_id, verification_documents, verification_document_url
)
select 'PROVIDER', p.id, p.user_id, coalesce(p.verification_documents, '{}'::text[]), p.verification_document_url
  from public.providers p
 where p.user_id is not null
   and (cardinality(p.verification_documents) > 0 or nullif(trim(coalesce(p.verification_document_url, '')), '') is not null)
on conflict (target_type, target_id) do update
   set owner_user_id = excluded.owner_user_id,
       verification_documents = excluded.verification_documents,
       verification_document_url = excluded.verification_document_url,
       updated_at = now();

update public.businesses
   set verification_documents = '{}'::text[],
       verification_document_url = null
 where cardinality(verification_documents) > 0 or verification_document_url is not null;

update public.providers
   set verification_documents = '{}'::text[],
       verification_document_url = null
 where cardinality(verification_documents) > 0 or verification_document_url is not null;

create or replace function private.is_owned_verification_doc_path(p_path text, p_owner_id text)
returns boolean
language sql
immutable
set search_path = public, pg_temp
as $$
  select p_path is not null
     and p_owner_id is not null
     and nullif(trim(p_owner_id), '') is not null
     and length(p_path) > length(p_owner_id) + 1
     and left(p_path, 1) <> '/'
     and position('..' in p_path) = 0
     and p_path !~ '[\s\x00-\x1f]'
     and left(p_path, length(p_owner_id) + 1) = p_owner_id || '/';
$$;
revoke all on function private.is_owned_verification_doc_path(text, text) from public, anon, authenticated;

-- 1. Validate path ownership on client INSERT/UPDATE before writing or syncing.
create or replace function private.validate_verification_docs()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_owner text;
  v_path text;
  v_check_client boolean;
begin
  v_check_client := (auth.uid() is not null or coalesce(auth.role(), '') in ('authenticated', 'anon'))
                    and coalesce(auth.role(), '') is distinct from 'service_role'
                    and not public.is_admin();
  if not v_check_client then
    return new;
  end if;

  -- Branch with IF: a CASE expression resolves both fields, and neither table has both.
  if tg_table_name = 'businesses' then
    v_owner := new.owner_user_id;
  else
    v_owner := new.user_id;
  end if;

  if new.verification_document_url is not null then
    if not private.is_owned_verification_doc_path(new.verification_document_url, v_owner) then
      raise exception 'INVALID_VERIFICATION_DOC_PATH' using errcode = '42501';
    end if;
  end if;

  if new.verification_documents is not null and cardinality(new.verification_documents) > 0 then
    foreach v_path in array new.verification_documents loop
      if not private.is_owned_verification_doc_path(v_path, v_owner) then
        raise exception 'INVALID_VERIFICATION_DOC_PATH' using errcode = '42501';
      end if;
    end loop;
  end if;

  return new;
end;
$$;
revoke all on function private.validate_verification_docs() from public, anon, authenticated;

-- 2. Mirror validated docs into listing_verification_docs and clear public columns before persisting row.
create or replace function private.sync_verification_docs()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_type text := case when tg_table_name = 'businesses' then 'BUSINESS' else 'PROVIDER' end;
  v_owner text;
begin
  -- Branch with IF: a CASE expression resolves both fields, and neither table has both.
  if tg_table_name = 'businesses' then
    v_owner := new.owner_user_id;
  else
    v_owner := new.user_id;
  end if;

  if cardinality(coalesce(new.verification_documents, '{}'::text[])) > 0
     or nullif(trim(coalesce(new.verification_document_url, '')), '') is not null then
    insert into public.listing_verification_docs (
      target_type, target_id, owner_user_id, verification_documents, verification_document_url, updated_at
    ) values (
      v_type, new.id, v_owner, coalesce(new.verification_documents, '{}'::text[]), new.verification_document_url, now()
    )
    on conflict (target_type, target_id) do update
       set owner_user_id = excluded.owner_user_id,
           verification_documents = excluded.verification_documents,
           verification_document_url = excluded.verification_document_url,
           updated_at = now();

    new.verification_documents := '{}'::text[];
    new.verification_document_url := null;
  end if;
  return new;
end;
$$;
revoke all on function private.sync_verification_docs() from public, anon, authenticated;

create or replace function private.cleanup_verification_docs_on_delete()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_type text := case when tg_table_name = 'businesses' then 'BUSINESS' else 'PROVIDER' end;
begin
  delete from public.listing_verification_docs where target_type = v_type and target_id = old.id;
  return old;
end;
$$;
revoke all on function private.cleanup_verification_docs_on_delete() from public, anon, authenticated;

drop trigger if exists aa_validate_verification_docs on public.businesses;
create trigger aa_validate_verification_docs
  before insert or update of verification_documents, verification_document_url on public.businesses
  for each row execute function private.validate_verification_docs();

drop trigger if exists aa_validate_verification_docs on public.providers;
create trigger aa_validate_verification_docs
  before insert or update of verification_documents, verification_document_url on public.providers
  for each row execute function private.validate_verification_docs();

drop trigger if exists zy_sync_verification_docs on public.businesses;
create trigger zy_sync_verification_docs
  before insert or update on public.businesses
  for each row execute function private.sync_verification_docs();

drop trigger if exists zy_sync_verification_docs on public.providers;
create trigger zy_sync_verification_docs
  before insert or update on public.providers
  for each row execute function private.sync_verification_docs();

drop trigger if exists zy_cleanup_verification_docs on public.businesses;
create trigger zy_cleanup_verification_docs
  after delete on public.businesses
  for each row execute function private.cleanup_verification_docs_on_delete();

drop trigger if exists zy_cleanup_verification_docs on public.providers;
create trigger zy_cleanup_verification_docs
  after delete on public.providers
  for each row execute function private.cleanup_verification_docs_on_delete();

-- Keep orphan_verification_files aware of listing_verification_docs so valid files are never purged.
create or replace function public.orphan_verification_files(p_limit integer default 200)
returns table(name text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select o.name from storage.objects o
  where o.bucket_id = 'verification-docs'
    and o.created_at < now() - interval '7 days'
    and not exists (
      select 1 from public.businesses b
      where o.name = b.verification_document_url or b.verification_documents @> array[o.name]
    )
    and not exists (
      select 1 from public.providers p
      where o.name = p.verification_document_url or p.verification_documents @> array[o.name]
    )
    and not exists (
      select 1 from public.listing_verification_docs d
      where o.name = d.verification_document_url or d.verification_documents @> array[o.name]
    )
  order by o.created_at, o.name
  limit greatest(1, least(coalesce(p_limit, 200), 500));
$$;
revoke all on function public.orphan_verification_files(integer) from public, anon, authenticated;
grant execute on function public.orphan_verification_files(integer) to service_role;
