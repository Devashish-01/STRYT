begin;

alter table public.profile_deletion_requests
  add column if not exists purge_lease_until timestamptz;

-- Route cancellation through the transaction below. Older clients fail before
-- restoring visibility if a purge has already taken ownership of the request.
revoke delete on public.profile_deletion_requests from public, anon, authenticated;

create policy customer_deletion_lease_insert_guard on public.profile_deletion_requests
  as restrictive for insert to authenticated
  with check (purge_lease_until is null and (target_type <> 'CUSTOMER' or status = 'PENDING'));

create policy customer_deletion_lease_update_guard on public.profile_deletion_requests
  as restrictive for update to authenticated
  using (purge_lease_until is null)
  with check (purge_lease_until is null);

create or replace function public.claim_customer_purge(p_request_id uuid)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_uid text;
begin
  select user_id into v_uid from public.profile_deletion_requests
    where id = p_request_id and target_type = 'CUSTOMER';
  if not found then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid, 587319));
  if exists (select 1 from public.profile_deletion_requests
    where user_id = v_uid and target_type = 'CUSTOMER'
      and status = 'REVIEWING' and purge_lease_until > now()) then
    return false;
  end if;
  update public.profile_deletion_requests
    set status = 'REVIEWING',
        purge_lease_until = now() + interval '20 minutes',
        updated_at = now()
    where id = p_request_id
      and target_type = 'CUSTOMER'
      and created_at <= now() - interval '720 hours'
      and (
        status = 'PENDING'
        or (status = 'REVIEWING' and purge_lease_until <= now())
      );
  return found;
end $$;
revoke all on function public.claim_customer_purge(uuid) from public, anon, authenticated;
grant execute on function public.claim_customer_purge(uuid) to service_role;

create or replace function public.cancel_customer_deletion()
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid text := auth.uid()::text;
  v_request public.profile_deletion_requests%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid, 587319));
  if exists (select 1 from public.profile_deletion_requests
    where user_id = v_uid and target_type = 'CUSTOMER'
      and status = 'REVIEWING' and purge_lease_until is not null) then
    raise exception 'ACCOUNT_DELETION_CANNOT_CANCEL';
  end if;
  select * into v_request from public.profile_deletion_requests
    where user_id = v_uid and target_type = 'CUSTOMER' and status = 'PENDING'
    order by created_at, id limit 1 for update;
  if not found or v_request.created_at <= now() - interval '720 hours' then
    raise exception 'ACCOUNT_DELETION_CANNOT_CANCEL';
  end if;
  delete from public.profile_deletion_requests
    where user_id = v_uid and target_type = 'CUSTOMER' and status = 'PENDING';
  update public.users
    set customer_enabled = coalesce((v_request.prev_visibility ->> 'customerEnabled')::boolean, true)
    where id = v_uid;
  update public.businesses b
    set owner_enabled = coalesce((v_request.prev_visibility -> 'businesses' ->> b.id)::boolean, true)
    where b.owner_user_id = v_uid
      and (v_request.prev_visibility is null or v_request.prev_visibility -> 'businesses' ? b.id);
  update public.providers p
    set owner_enabled = coalesce((v_request.prev_visibility -> 'providers' ->> p.id)::boolean, true)
    where p.user_id = v_uid
      and (v_request.prev_visibility is null or v_request.prev_visibility -> 'providers' ? p.id);
end $$;
revoke all on function public.cancel_customer_deletion() from public, anon, authenticated;
grant execute on function public.cancel_customer_deletion() to authenticated;

-- The runner removes files through Storage, never by deleting its metadata
-- in SQL. Keep every referenced document and allow a week for uploads that
-- have not yet been attached to a review.
create or replace function public.orphan_verification_files(p_limit integer default 200)
returns table(name text)
language sql stable security definer set search_path = public as $$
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
  order by o.created_at, o.name
  limit greatest(1, least(coalesce(p_limit, 200), 500));
$$;
revoke all on function public.orphan_verification_files(integer) from public, anon, authenticated;
grant execute on function public.orphan_verification_files(integer) to service_role;

commit;
