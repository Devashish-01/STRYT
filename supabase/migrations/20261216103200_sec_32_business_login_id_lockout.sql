-- SEC-32: Enforce global per-login_id brute-force lockout across caller accounts
-- in business_login_attempt alongside existing per-(login_id, attempted_by) throttling.

create table if not exists private.business_login_id_attempts (
  login_id text primary key,
  fail_count integer not null default 0,
  locked_until timestamptz,
  last_attempt_at timestamptz not null default now()
);
revoke all on table private.business_login_id_attempts from public, anon, authenticated;

create or replace function public.business_login_attempt(p_login_id text, p_password text)
returns table(status text, business_id text, session_id uuid, business_name text)
language plpgsql
security definer
set search_path = public, private, extensions, pg_temp
as $$
declare
  v_uid text := auth.uid()::text;
  v_auth_session_id uuid := (auth.jwt() ->> 'session_id')::uuid;
  v_login_key text := lower(trim(coalesce(p_login_id, '')));
  v_attempt public.business_login_attempts%rowtype;
  v_global_attempt private.business_login_id_attempts%rowtype;
  v_cred public.business_login_credentials%rowtype;
  v_owner text;
  v_name text;
  v_grantee text;
  v_existing public.business_access_sessions%rowtype;
  v_status text;
  v_expires timestamptz;
  v_id uuid;
  v_hash text;
  v_password_matches boolean;
  v_max_attempts constant integer := 5;
  v_global_max_attempts constant integer := 10;
  v_window constant interval := interval '15 minutes';
  v_dummy_hash constant text := '$2a$10$CXSUxhkNpnbyeflgDI/sMei3m6s9krMAI2wx72jT.YBXr.Agkk6H2';
begin
  if v_uid is null then
    raise exception 'Not authenticated';
  end if;

  if not exists (select 1 from auth.sessions s where s.id = v_auth_session_id and s.user_id::text = v_uid) then
    raise exception 'UNAUTHENTICATED';
  end if;

  if v_login_key = '' then
    return query select 'INVALID_CREDENTIALS'::text, null::text, null::uuid,
      'Invalid login id or password'::text;
    return;
  end if;

  select * into v_global_attempt
  from private.business_login_id_attempts
  where login_id = v_login_key
  for update;

  if v_global_attempt.locked_until is not null and v_global_attempt.locked_until > now() then
    return query select 'LOCKED'::text, null::text, null::uuid,
      ('Too many failed attempts. Try again in ' ||
       greatest(1, ceil(extract(epoch from (v_global_attempt.locked_until - now())) / 60)::integer) ||
       ' minute(s).')::text;
    return;
  end if;

  select * into v_attempt
  from public.business_login_attempts
  where login_id = v_login_key and attempted_by = v_uid
  for update;

  if v_attempt.locked_until is not null and v_attempt.locked_until > now() then
    return query select 'LOCKED'::text, null::text, null::uuid,
      ('Too many failed attempts. Try again in ' ||
       greatest(1, ceil(extract(epoch from (v_attempt.locked_until - now())) / 60)::integer) ||
       ' minute(s).')::text;
    return;
  end if;

  select * into v_cred
  from public.business_login_credentials c
  where lower(trim(c.login_id)) = v_login_key and c.is_enabled = true
  for share;

  v_hash := coalesce(nullif(v_cred.password_hash, ''), v_dummy_hash);
  v_password_matches := crypt(coalesce(p_password, ''), v_hash) = v_hash;

  if v_cred.business_id is null or p_password is null or not v_password_matches then
    insert into public.business_login_attempts
      (login_id, attempted_by, fail_count, last_attempt_at, locked_until)
    values (v_login_key, v_uid, 1, now(), null)
    on conflict (login_id, attempted_by) do update
    set fail_count = case
          when business_login_attempts.last_attempt_at <= now() - v_window
            or business_login_attempts.locked_until is not null
          then 1 else business_login_attempts.fail_count + 1 end,
        last_attempt_at = now(),
        locked_until = case
          when (case
            when business_login_attempts.last_attempt_at <= now() - v_window
              or business_login_attempts.locked_until is not null
            then 1 else business_login_attempts.fail_count + 1 end) >= v_max_attempts
          then now() + v_window else null end
    returning * into v_attempt;

    insert into private.business_login_id_attempts
      (login_id, fail_count, last_attempt_at, locked_until)
    values (v_login_key, 1, now(), null)
    on conflict (login_id) do update
    set fail_count = case
          when business_login_id_attempts.last_attempt_at <= now() - v_window
            or business_login_id_attempts.locked_until is not null
          then 1 else business_login_id_attempts.fail_count + 1 end,
        last_attempt_at = now(),
        locked_until = case
          when (case
            when business_login_id_attempts.last_attempt_at <= now() - v_window
              or business_login_id_attempts.locked_until is not null
            then 1 else business_login_id_attempts.fail_count + 1 end) >= v_global_max_attempts
          then now() + v_window else null end
    returning * into v_global_attempt;

    if v_attempt.locked_until is not null or v_global_attempt.locked_until is not null then
      return query select 'LOCKED'::text, null::text, null::uuid,
        'Too many failed attempts. Try again in 15 minutes.'::text;
    else
      return query select 'INVALID_CREDENTIALS'::text, null::text, null::uuid,
        'Invalid login id or password'::text;
    end if;
    return;
  end if;

  delete from public.business_login_attempts
  where login_id = v_login_key and attempted_by = v_uid;
  delete from private.business_login_id_attempts
  where login_id = v_login_key;

  select b.owner_user_id, b.name into v_owner, v_name
  from public.businesses b where b.id = v_cred.business_id;
  if v_owner = v_uid then
    raise exception 'You already own this business';
  end if;

  select coalesce(nullif(trim(u.alias), ''), u.name, 'Someone') into v_grantee
  from public.users u where u.id = v_uid;

  perform pg_advisory_xact_lock(hashtextextended(v_cred.business_id || ':' || v_uid, 0));

  update public.business_access_sessions s
  set status = 'EXPIRED', decided_at = coalesce(s.decided_at, now())
  where s.business_id = v_cred.business_id and s.grantee_user_id = v_uid
    and s.source = 'SHARED_LOGIN' and s.terminal_auth_session_id = v_auth_session_id
    and s.status in ('PENDING', 'ACTIVE') and s.expires_at <= now();

  select * into v_existing
  from public.business_access_sessions s
  where s.business_id = v_cred.business_id and s.grantee_user_id = v_uid
    and s.status in ('PENDING', 'ACTIVE')
    and (s.source = 'GRANT' or s.terminal_auth_session_id = v_auth_session_id)
    and (s.expires_at is null or s.expires_at > now())
  order by s.requested_at desc limit 1;

  if v_existing.id is not null then
    return query select v_existing.status, v_existing.business_id, v_existing.id, v_name;
    return;
  end if;

  if v_cred.require_approval then
    v_status := 'PENDING';
    v_expires := now() + interval '24 hours';
  else
    v_status := 'ACTIVE';
    v_expires := now() + make_interval(hours => coalesce(v_cred.session_hours, 8));
  end if;

  insert into public.business_access_sessions
    (business_id, grantee_user_id, status, decided_at, expires_at, access_level, scopes, source, terminal_auth_session_id)
  values (
    v_cred.business_id, v_uid, v_status,
    case when v_status = 'ACTIVE' then now() else null end,
    v_expires,
    coalesce(v_cred.access_level, 'SCOPED'),
    coalesce(v_cred.scopes, '{"appointments","queue","catalog","leads"}'),
    'SHARED_LOGIN', v_auth_session_id
  )
  returning id into v_id;

  begin
    insert into public.notifications (user_id, type, title, body, deep_link, entity_type, entity_id)
    values (
      v_owner, 'BUSINESS_ACCESS',
      case when v_status = 'PENDING' then 'Access request' else 'Business login' end,
      v_grantee || case when v_status = 'PENDING'
        then ' wants to manage ' || coalesce(v_name, 'your business') || '. Review in Team & access.'
        else ' logged in to manage ' || coalesce(v_name, 'your business') || '.' end,
      '/account/business-access', 'BUSINESS', v_cred.business_id
    );
  exception when others then null;
  end;

  return query select v_status, v_cred.business_id, v_id, v_name;
end;
$$;
revoke all on function public.business_login_attempt(text, text) from public, anon;
grant execute on function public.business_login_attempt(text, text) to authenticated, service_role;
