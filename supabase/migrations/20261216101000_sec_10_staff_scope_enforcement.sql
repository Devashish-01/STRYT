-- SEC-10: Replace unscoped has_business_access() / can_manage_business() checks on financial,
-- address, token, and story mutations with explicit scope-checked has_business_scope() / can_manage_business_stories().

-- 1. Confirming / rejecting bulk deal deposits requires 'money' scope (or owner / FULL access).
create or replace function public.bulk_deal_pledge_confirm_deposit(p_deal_id text, p_pledger_user_id text)
returns bulk_deal_pledges
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_deal public.bulk_deals%rowtype;
  v_pledge public.bulk_deal_pledges%rowtype;
  v_paid_qty integer;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_deal from public.bulk_deals where id = p_deal_id;
  if not found then raise exception 'DEAL_NOT_FOUND'; end if;
  if not public.has_business_scope(v_deal.business_id, v_uid, 'money') then
    raise exception 'NOT_AUTHORIZED';
  end if;

  select * into v_pledge from public.bulk_deal_pledges where deal_id = p_deal_id and user_id = p_pledger_user_id for update;
  if not found then raise exception 'PLEDGE_NOT_FOUND'; end if;
  if v_pledge.deposit_status <> 'PENDING_CONFIRM' then raise exception 'INVALID_TRANSITION'; end if;

  update public.bulk_deal_pledges set deposit_status = 'PAID'
   where deal_id = p_deal_id and user_id = p_pledger_user_id
  returning * into v_pledge;

  select coalesce(sum(quantity), 0) into v_paid_qty
    from public.bulk_deal_pledges
   where deal_id = p_deal_id and deposit_status = 'PAID';

  begin
    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (
      p_pledger_user_id,
      'BULK_DEAL_DEPOSIT_CONFIRMED',
      'Deposit confirmed',
      'Your deposit for "' || left(v_deal.title, 60) || '" was confirmed.',
      '/business/' || v_deal.business_id,
      jsonb_build_object(
        'dealId', v_deal.id,
        'dealTitle', v_deal.title,
        'depositAmount', v_pledge.deposit_amount,
        'progressCurrent', v_paid_qty,
        'progressTarget', v_deal.moq,
        'targetId', v_deal.business_id,
        'targetType', 'BUSINESS',
        'statusPill', 'Deposit Paid',
        'tone', 'success',
        'actions', jsonb_build_array('VIEW_DEAL')
      )
    );
  exception when others then null;
  end;

  return v_pledge;
end;
$$;
revoke all on function public.bulk_deal_pledge_confirm_deposit(text, text) from public, anon;
grant execute on function public.bulk_deal_pledge_confirm_deposit(text, text) to authenticated, service_role;

create or replace function public.bulk_deal_pledge_reject_deposit(p_deal_id text, p_pledger_user_id text)
returns bulk_deal_pledges
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_deal public.bulk_deals%rowtype;
  v_pledge public.bulk_deal_pledges%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select * into v_deal from public.bulk_deals where id = p_deal_id;
  if not found then raise exception 'DEAL_NOT_FOUND'; end if;
  if not public.has_business_scope(v_deal.business_id, v_uid, 'money') then
    raise exception 'NOT_AUTHORIZED';
  end if;

  select * into v_pledge from public.bulk_deal_pledges where deal_id = p_deal_id and user_id = p_pledger_user_id for update;
  if not found then raise exception 'PLEDGE_NOT_FOUND'; end if;
  if v_pledge.deposit_status <> 'PENDING_CONFIRM' then raise exception 'INVALID_TRANSITION'; end if;

  update public.bulk_deal_pledges set deposit_status = 'REJECTED'
   where deal_id = p_deal_id and user_id = p_pledger_user_id
  returning * into v_pledge;

  begin
    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (
      p_pledger_user_id,
      'BULK_DEAL_DEPOSIT_REJECTED',
      'Couldn''t verify your deposit',
      'The business could not verify your deposit for "' || left(v_deal.title, 60) || '". You can try again.',
      '/business/' || v_deal.business_id,
      jsonb_build_object(
        'dealId', v_deal.id,
        'dealTitle', v_deal.title,
        'depositAmount', v_deal.deposit_amount,
        'targetId', v_deal.business_id,
        'targetType', 'BUSINESS',
        'statusPill', 'Deposit Rejected',
        'tone', 'danger',
        'actions', jsonb_build_array('VIEW_DEAL')
      )
    );
  exception when others then null;
  end;

  return v_pledge;
end;
$$;
revoke all on function public.bulk_deal_pledge_reject_deposit(text, text) from public, anon;
grant execute on function public.bulk_deal_pledge_reject_deposit(text, text) to authenticated, service_role;

-- 2. Listing redemption token codes requires 'catalog' or 'appointments' scope.
create or replace function public.bulk_deal_tokens_for_deal(p_deal_id text)
returns setof bulk_deal_tokens
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_deal public.bulk_deals%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select * into v_deal from public.bulk_deals where id = p_deal_id;
  if not found then raise exception 'DEAL_NOT_FOUND'; end if;
  if not (
    public.has_business_scope(v_deal.business_id, v_uid, 'catalog')
    or public.has_business_scope(v_deal.business_id, v_uid, 'appointments')
    or public.is_admin()
  ) then
    raise exception 'NOT_AUTHORIZED';
  end if;

  return query select * from public.bulk_deal_tokens where deal_id = p_deal_id order by created_at desc;
end;
$$;
revoke all on function public.bulk_deal_tokens_for_deal(text) from public, anon;
grant execute on function public.bulk_deal_tokens_for_deal(text) to authenticated, service_role;

-- 3. Reading pledges (which include delivery_address and payment_reference) and tokens require scoped access.
drop policy if exists read_bulk_deal_pledges on public.bulk_deal_pledges;
create policy read_bulk_deal_pledges on public.bulk_deal_pledges
  for select to authenticated
  using (
    (user_id = (select auth.uid())::text)
    or exists (
      select 1 from public.bulk_deals d
       where d.id = bulk_deal_pledges.deal_id
         and (
           public.has_business_scope(d.business_id, (select auth.uid())::text, 'catalog')
           or public.has_business_scope(d.business_id, (select auth.uid())::text, 'money')
         )
    )
    or public.is_admin((select auth.uid())::text)
  );

drop policy if exists read_bulk_deal_tokens on public.bulk_deal_tokens;
create policy read_bulk_deal_tokens on public.bulk_deal_tokens
  for select to authenticated
  using (
    (holder_user_id = (select auth.uid())::text)
    or (issuer_user_id = (select auth.uid())::text)
    or (
      business_id is not null
      and (
        public.has_business_scope(business_id, (select auth.uid())::text, 'catalog')
        or public.has_business_scope(business_id, (select auth.uid())::text, 'appointments')
      )
    )
    or public.is_admin((select auth.uid())::text)
  );

-- 4. Story writes for a business require story scopes ('leads' or 'catalog') via can_manage_business_stories(),
-- matching stories_select and keeping queue-only or delivery staff from posting/deleting shop stories.
drop policy if exists stories_delete_own on public.stories;
create policy stories_delete_own on public.stories
  for delete to authenticated
  using (
    (owner_type = 'user' and user_id = (select auth.uid())::text)
    or (owner_type = 'business' and public.can_manage_business_stories(owner_id))
    or (owner_type = 'provider' and exists (
      select 1 from public.providers p where p.id = stories.owner_id and p.user_id = (select auth.uid())::text
    ))
  );

drop policy if exists stories_insert_own on public.stories;
create policy stories_insert_own on public.stories
  for insert to authenticated
  with check (
    user_id = (select auth.uid())::text
    and (
      (owner_type = 'user' and owner_id = (select auth.uid())::text)
      or (owner_type = 'business' and public.can_manage_business_stories(owner_id))
      or (owner_type = 'provider' and exists (
        select 1 from public.providers p where p.id = stories.owner_id and p.user_id = (select auth.uid())::text
      ))
    )
  );

drop policy if exists stories_update_own on public.stories;
create policy stories_update_own on public.stories
  for update to authenticated
  using (
    (owner_type = 'user' and user_id = (select auth.uid())::text)
    or (owner_type = 'business' and public.can_manage_business_stories(owner_id))
    or (owner_type = 'provider' and exists (
      select 1 from public.providers p where p.id = stories.owner_id and p.user_id = (select auth.uid())::text
    ))
  )
  with check (
    (owner_type = 'user' and user_id = (select auth.uid())::text)
    or (owner_type = 'business' and public.can_manage_business_stories(owner_id))
    or (owner_type = 'provider' and exists (
      select 1 from public.providers p where p.id = stories.owner_id and p.user_id = (select auth.uid())::text
    ))
  );
