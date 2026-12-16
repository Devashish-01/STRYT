-- SEC-21: Never return an admin's email address to unauthenticated clients.
-- Move login_id -> email resolution strictly inside the admin-login Edge Function
-- (service_role only), adding IP rate limiting alongside per-login-id lockouts.

create table if not exists private.admin_login_ip_attempts (
  ip_hash text primary key,
  fail_count integer not null default 0,
  locked_until timestamptz,
  last_attempt_at timestamptz not null default now()
);
revoke all on table private.admin_login_ip_attempts from public, anon, authenticated;

revoke all on function public.resolve_admin_email(text) from public, anon, authenticated;
grant execute on function public.resolve_admin_email(text) to service_role;

create or replace function public.check_admin_ip_locked(p_ip_hash text)
returns boolean
language plpgsql
stable
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_row private.admin_login_ip_attempts%rowtype;
begin
  if coalesce(auth.role(), '') is distinct from 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED' using errcode = '42501';
  end if;
  if nullif(trim(coalesce(p_ip_hash, '')), '') is null then
    return false;
  end if;
  select * into v_row from private.admin_login_ip_attempts where ip_hash = p_ip_hash;
  return found and v_row.locked_until is not null and v_row.locked_until > now();
end;
$$;
revoke all on function public.check_admin_ip_locked(text) from public, anon, authenticated;
grant execute on function public.check_admin_ip_locked(text) to service_role;

create or replace function public.record_admin_login_failure(p_login_id text, p_ip_hash text)
returns void
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_key text := lower(trim(coalesce(p_login_id, '')));
  v_window constant interval := interval '15 minutes';
  v_id_max constant integer := 5;
  v_ip_max constant integer := 15;
begin
  if coalesce(auth.role(), '') is distinct from 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED' using errcode = '42501';
  end if;

  if v_key <> '' then
    insert into public.admin_login_resolve_attempts (login_id, fail_count, last_attempt_at, locked_until)
    values (v_key, 1, now(), null)
    on conflict (login_id) do update
      set fail_count = case
            when admin_login_resolve_attempts.last_attempt_at <= now() - v_window
              or admin_login_resolve_attempts.locked_until is not null
            then 1
            else admin_login_resolve_attempts.fail_count + 1
          end,
          last_attempt_at = now(),
          locked_until = case
            when (
              case
                when admin_login_resolve_attempts.last_attempt_at <= now() - v_window
                  or admin_login_resolve_attempts.locked_until is not null
                then 1
                else admin_login_resolve_attempts.fail_count + 1
              end
            ) >= v_id_max then now() + v_window
            else null
          end;
  end if;

  if nullif(trim(coalesce(p_ip_hash, '')), '') is not null then
    insert into private.admin_login_ip_attempts (ip_hash, fail_count, last_attempt_at, locked_until)
    values (p_ip_hash, 1, now(), null)
    on conflict (ip_hash) do update
      set fail_count = case
            when admin_login_ip_attempts.last_attempt_at <= now() - v_window
              or admin_login_ip_attempts.locked_until is not null
            then 1
            else admin_login_ip_attempts.fail_count + 1
          end,
          last_attempt_at = now(),
          locked_until = case
            when (
              case
                when admin_login_ip_attempts.last_attempt_at <= now() - v_window
                  or admin_login_ip_attempts.locked_until is not null
                then 1
                else admin_login_ip_attempts.fail_count + 1
              end
            ) >= v_ip_max then now() + v_window
            else null
          end;
  end if;
end;
$$;
revoke all on function public.record_admin_login_failure(text, text) from public, anon, authenticated;
grant execute on function public.record_admin_login_failure(text, text) to service_role;

create or replace function public.clear_admin_login_failures(p_login_id text, p_ip_hash text)
returns void
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_key text := lower(trim(coalesce(p_login_id, '')));
begin
  if coalesce(auth.role(), '') is distinct from 'service_role' then
    raise exception 'SERVICE_ROLE_REQUIRED' using errcode = '42501';
  end if;
  if v_key <> '' then
    delete from public.admin_login_resolve_attempts where login_id = v_key;
  end if;
  if nullif(trim(coalesce(p_ip_hash, '')), '') is not null then
    delete from private.admin_login_ip_attempts where ip_hash = p_ip_hash;
  end if;
end;
$$;
revoke all on function public.clear_admin_login_failures(text, text) from public, anon, authenticated;
grant execute on function public.clear_admin_login_failures(text, text) to service_role;
