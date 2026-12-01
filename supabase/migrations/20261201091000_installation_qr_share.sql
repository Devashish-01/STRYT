begin;

-- Conflicting legacy registrations have no reliable current owner. Wait for
-- the installation to register again before delivering more messages to it.
lock table public.fcm_tokens in share row exclusive mode;
delete from public.fcm_tokens
where token in (select token from public.fcm_tokens group by token having count(*) > 1);
create unique index if not exists fcm_tokens_token_key on public.fcm_tokens(token);

create or replace function public.bind_native_push_token(p_token text, p_platform text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_token is null or length(p_token) not between 16 and 4096
     or p_token ~ '[[:space:]]' or p_platform is distinct from 'android' then
    raise exception 'INVALID_PUSH_REGISTRATION';
  end if;
  insert into public.fcm_tokens(user_id, token, platform)
  values (v_uid, p_token, p_platform)
  on conflict (token) do update
     set user_id = excluded.user_id, platform = excluded.platform, created_at = now();
end $$;
revoke all on function public.bind_native_push_token(text, text) from public, anon, authenticated;
grant execute on function public.bind_native_push_token(text, text) to authenticated;

-- Store the object path, so the app builds its URL from the configured Storage
-- endpoint. Team roles without ownership cannot change who receives payments.
alter table public.businesses add column if not exists upi_qr_path text;

create or replace function public.guard_business_upi_qr_path()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_uid text := auth.uid()::text;
begin
  if tg_op = 'UPDATE' then
    if new.upi_qr_path is not distinct from old.upi_qr_path then return new; end if;
  elsif new.upi_qr_path is null then
    return new;
  end if;

  if v_uid is null or new.owner_user_id is distinct from v_uid
     or (tg_op = 'UPDATE' and old.owner_user_id is distinct from v_uid) then
    raise exception 'NOT_BUSINESS_OWNER';
  end if;
  if new.upi_qr_path is not null and (
    split_part(new.upi_qr_path, '/', 1) <> v_uid
    or new.upi_qr_path !~ '^[^/]+/business-payment-qr/[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$'
    or not exists (
      select 1 from storage.objects o where o.bucket_id = 'uploads' and o.name = new.upi_qr_path
    )
  ) then
    raise exception 'INVALID_PAYMENT_QR';
  end if;
  return new;
end $$;
revoke all on function public.guard_business_upi_qr_path() from public, anon, authenticated;
drop trigger if exists guard_business_upi_qr_path on public.businesses;
create trigger guard_business_upi_qr_path
before insert or update of upi_qr_path on public.businesses
for each row execute function public.guard_business_upi_qr_path();

-- Match the share and owner in the same statement that ends it. A delayed
-- stop for an earlier share is harmless, including after a retry.
create or replace function public.stop_live_share(p_share_id text)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid text := auth.uid()::text;
  v_ended text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  update public.live_shares
    set status = 'ENDED', ended_at = now()
    where id = p_share_id and sharer_user_id = v_uid and status = 'ACTIVE'
    returning id into v_ended;
  if not found then return; end if;
  update public.messages m
    set meta = coalesce(m.meta, '{}'::jsonb) || jsonb_build_object('status', 'ENDED')
    from public.live_share_recipients r
    where r.share_id = v_ended and r.message_id = m.id;
end $$;
revoke all on function public.stop_live_share(text) from public, anon, authenticated;
grant execute on function public.stop_live_share(text) to authenticated;

commit;
