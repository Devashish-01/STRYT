-- Customer deletion can preserve the shared user row for a seller. Personal
-- contact information and consent must not survive that anonymization.
create or replace function private.clear_deleted_customer_whatsapp()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if new.customer_deleted_at is not null then
    new.whatsapp := null;
    new.show_whatsapp_publicly := false;
    new.notif_digest_push := false;
  end if;
  return new;
end;
$$;
revoke all on function private.clear_deleted_customer_whatsapp() from public, anon, authenticated;
create trigger clear_deleted_customer_whatsapp
  before update of customer_deleted_at, whatsapp, show_whatsapp_publicly, notif_digest_push on public.users
  for each row execute function private.clear_deleted_customer_whatsapp();

update public.users set whatsapp = null, show_whatsapp_publicly = false, notif_digest_push = false
where customer_deleted_at is not null and (whatsapp is not null or show_whatsapp_publicly or notif_digest_push);

create or replace function private.remove_deleted_customer_follow_requests()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_request record;
begin
  delete from private.notification_digest_state where user_id = new.id;
  for v_request in
    delete from public.follow_requests
    where requester_user_id = new.id or target_user_id = new.id
    returning requester_user_id, target_user_id
  loop
    perform private.remove_follow_request_notice(v_request.requester_user_id, v_request.target_user_id);
  end loop;
  return new;
end;
$$;
revoke all on function private.remove_deleted_customer_follow_requests() from public, anon, authenticated;
create trigger remove_deleted_customer_follow_requests after update of customer_deleted_at on public.users
  for each row when (old.customer_deleted_at is null and new.customer_deleted_at is not null)
  execute function private.remove_deleted_customer_follow_requests();

delete from private.notification_digest_state s using public.users u
where u.id = s.user_id and u.customer_deleted_at is not null;

-- Prevent the Android scheduler from recreating state if a queued job was
-- selected immediately before anonymization cleared the account opt-in.
create or replace function private.skip_deleted_customer_digest_state()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform 1 from public.users where id = new.user_id and customer_deleted_at is null for share;
  if not found then return null; end if;
  return new;
end;
$$;
revoke all on function private.skip_deleted_customer_digest_state() from public, anon, authenticated;
create trigger skip_deleted_customer_digest_state before insert on private.notification_digest_state
  for each row execute function private.skip_deleted_customer_digest_state();

-- A signed-in seller can still use their manual inbox after removing the
-- personal profile. Automatic presentation must not restore deleted state.
alter function public.claim_recent_notification_digest() set schema private;
revoke all on function private.claim_recent_notification_digest() from public, anon, authenticated;

create function public.claim_recent_notification_digest()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  perform 1 from public.users where id = v_uid and customer_deleted_at is null for share;
  if not found then return null; end if;
  return private.claim_recent_notification_digest();
end;
$$;
revoke all on function public.claim_recent_notification_digest() from public, anon, authenticated;
grant execute on function public.claim_recent_notification_digest() to authenticated;

notify pgrst, 'reload schema';
