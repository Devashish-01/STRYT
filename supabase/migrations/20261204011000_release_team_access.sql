-- Shop credentials grant access for the authenticated session that used them.
alter table public.business_access_sessions
  add column if not exists terminal_auth_session_id uuid;

-- A legacy shared grant cannot be attributed to a terminal. Re-authentication
-- with the shop credentials creates a bound grant; named grants are preserved.
update public.business_access_sessions
set status = 'EXPIRED', decided_at = coalesce(decided_at, now())
where source = 'SHARED_LOGIN' and terminal_auth_session_id is null
  and status in ('ACTIVE', 'PENDING');

drop index if exists public.business_access_sessions_one_current;
create unique index bas_open_named_grant_idx
  on public.business_access_sessions (business_id, grantee_user_id)
  where source = 'GRANT' and status in ('PENDING', 'ACTIVE');

create unique index if not exists bas_open_terminal_session_idx
  on public.business_access_sessions (business_id, grantee_user_id, terminal_auth_session_id)
  where source = 'SHARED_LOGIN' and status in ('PENDING', 'ACTIVE');

alter table public.business_access_sessions
  add constraint bas_open_shared_login_has_terminal
  check (source <> 'SHARED_LOGIN' or status not in ('PENDING', 'ACTIVE') or terminal_auth_session_id is not null);

create schema if not exists private;

create or replace function private.business_session_available(
  p_source text, p_auth_session_id uuid, p_grantee_user_id text
) returns boolean
language sql stable security definer set search_path = public
as $$
  select p_source = 'GRANT' or (
    p_auth_session_id is not null
    and (p_grantee_user_id is distinct from (select auth.uid())::text
      or p_auth_session_id::text = (select auth.jwt() ->> 'session_id'))
    and exists (
      select 1 from auth.sessions s
      where s.id = p_auth_session_id and s.user_id::text = p_grantee_user_id
    )
  );
$$;
revoke all on function private.business_session_available(text, uuid, text) from public, anon, authenticated;
grant usage on schema private to service_role;
grant execute on function private.business_session_available(text, uuid, text) to authenticated, service_role;

create or replace function public.has_business_access(p_business_id text, p_uid text)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.businesses b where b.id = p_business_id and b.owner_user_id = p_uid
  ) or exists (
    select 1 from public.business_access_sessions s
    where s.business_id = p_business_id and s.grantee_user_id = p_uid and s.status = 'ACTIVE'
      and (s.expires_at is null or s.expires_at > now())
      and private.business_session_available(s.source, s.terminal_auth_session_id, s.grantee_user_id)
  );
$$;

create or replace function public.has_business_scope(p_business_id text, p_uid text, p_scope text)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.businesses b where b.id = p_business_id and b.owner_user_id = p_uid
  ) or exists (
    select 1 from public.business_access_sessions s
    where s.business_id = p_business_id and s.grantee_user_id = p_uid and s.status = 'ACTIVE'
      and (s.expires_at is null or s.expires_at > now())
      and private.business_session_available(s.source, s.terminal_auth_session_id, s.grantee_user_id)
      and (p_scope = any(s.scopes) or (p_scope <> 'delivery' and s.access_level = 'FULL'))
  );
$$;

create or replace function public.my_delegated_businesses()
returns setof text language sql stable security definer set search_path = public
as $$
  select distinct s.business_id from public.business_access_sessions s
   where s.grantee_user_id = (select auth.uid())::text and s.status = 'ACTIVE'
     and (s.expires_at is null or s.expires_at > now())
     and private.business_session_available(s.source, s.terminal_auth_session_id, s.grantee_user_id);
$$;

create or replace function public.my_delegated_business_password_status()
returns table (business_id text, required boolean)
language sql stable security definer set search_path = public
as $$
  select s.business_id, bool_or(s.source = 'GRANT' and u.business_password_hash is not null)
  from public.business_access_sessions s
  join public.businesses b on b.id = s.business_id
  join public.users u on u.id = b.owner_user_id
  where s.grantee_user_id = (select auth.uid())::text and s.status = 'ACTIVE'
    and (s.expires_at is null or s.expires_at > now())
    and private.business_session_available(s.source, s.terminal_auth_session_id, s.grantee_user_id)
    and b.owner_user_id <> (select auth.uid())::text
  group by s.business_id;
$$;

create or replace function public.revoke_my_shared_login_sessions()
returns integer language plpgsql security definer set search_path = public
as $$
declare
  v_count integer;
begin
  if auth.uid() is null then raise exception 'UNAUTHENTICATED'; end if;
  update public.business_access_sessions
  set status = 'REVOKED', decided_at = now()
  where grantee_user_id = (select auth.uid())::text and source = 'SHARED_LOGIN'
    and status in ('ACTIVE', 'PENDING')
    and terminal_auth_session_id::text = (select auth.jwt() ->> 'session_id');
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function public.revoke_my_shared_login_sessions() from public, anon;
grant execute on function public.revoke_my_shared_login_sessions() to authenticated;

create or replace function public.business_delivery_team(p_business_id text)
returns table (user_id text, name text, avatar text, is_self boolean, on_duty boolean)
language sql stable security definer set search_path = public
as $$
  select u.id, coalesce(nullif(u.alias, ''), nullif(u.name, ''), 'Rider'),
         u.avatar, u.id = (select auth.uid())::text, coalesce(d.on_duty, false)
  from (
    select b.owner_user_id as user_id from public.businesses b where b.id = p_business_id
    union
    select s.grantee_user_id from public.business_access_sessions s
    where s.business_id = p_business_id and s.status = 'ACTIVE'
      and (s.expires_at is null or s.expires_at > now())
      and 'delivery' = any(s.scopes)
      and private.business_session_available(s.source, s.terminal_auth_session_id, s.grantee_user_id)
  ) roster
  join public.users u on u.id = roster.user_id
  left join public.delivery_agent_duty d on d.user_id = roster.user_id
  where public.has_business_scope(p_business_id, (select auth.uid())::text, 'appointments')
  order by 4 desc, 2, 1;
$$;
revoke all on function public.business_delivery_team(text) from public, anon;
grant execute on function public.business_delivery_team(text) to authenticated;

-- Restrict the grantee's own session list to this terminal. Owners still see
-- all requests and sessions they manage, including historical rows.
drop policy if exists read_bas on public.business_access_sessions;
create policy read_bas on public.business_access_sessions for select to authenticated
using (
  (grantee_user_id = (select auth.uid())::text
    and private.business_session_available(source, terminal_auth_session_id, grantee_user_id))
  or exists (
    select 1 from public.businesses b
    where b.id = business_id and b.owner_user_id = (select auth.uid())::text
  )
);

create or replace function public.business_login_attempt(p_login_id text, p_password text)
 returns table(status text, business_id text, session_id uuid, business_name text)
 language plpgsql
 security definer
 set search_path to 'public', 'extensions'
as $function$
declare
  v_uid text := auth.uid()::text;
  v_auth_session_id uuid := (auth.jwt() ->> 'session_id')::uuid;
  v_login_key text := lower(trim(coalesce(p_login_id, '')));
  v_attempt public.business_login_attempts%rowtype;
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

    if v_attempt.locked_until is not null then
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
    -- TMA-EXP-01: 24-hour expiration replaces the 30-second trap
    v_expires := now() + interval '24 hours';
  else
    v_status := 'ACTIVE';
    v_expires := now() + make_interval(hours => coalesce(v_cred.session_hours, 8));
  end if;

  -- TMA-SCOPE-01: Propagate owner-configured access_level and scopes to the session
  -- GAPS #53: tagged SHARED_LOGIN, so turning the shop login off can end exactly these sessions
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
end
$function$;

create or replace function public.assign_delivery(p_appointment_id text, p_agent_user_id text)
returns appointment_deliveries
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid text := auth.uid()::text;
  v_biz text;
  v_row public.appointment_deliveries%rowtype;
  v_code text;
  v_apt record;
  v_biz_name text;
  v_biz_address text;
  v_old_batch text;
  v_old_agent text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select a.id, a.target_id, a.customer_name, a.delivery_address_line, a.package_name, a.package_price, a.customer_user_id,
         a.status, a.fulfillment_type
    into v_apt from public.appointments a
   where a.id = p_appointment_id and a.target_type = 'BUSINESS';
  if v_apt.id is null then raise exception 'APPOINTMENT_NOT_FOUND'; end if;
  v_biz := v_apt.target_id;
  if not public.has_business_scope(v_biz, v_uid, 'appointments') then raise exception 'NOT_ALLOWED'; end if;
  if v_apt.fulfillment_type is distinct from 'DELIVERY' then raise exception 'NOT_A_DELIVERY_ORDER'; end if;
  if v_apt.status is distinct from 'ACCEPTED' then raise exception 'ORDER_NOT_ACCEPTED'; end if;
  if not public.has_business_scope(v_biz, p_agent_user_id, 'delivery') then raise exception 'AGENT_NOT_ELIGIBLE'; end if;

  select b.name, b.address_line1 into v_biz_name, v_biz_address from public.businesses b where b.id = v_biz;

  select * into v_row from public.appointment_deliveries
    where appointment_id = p_appointment_id and status in ('ASSIGNED','EN_ROUTE','ARRIVED') for update;
  if found then
    if v_row.agent_user_id is not distinct from p_agent_user_id then
      v_row.handoff_code := null;
      return v_row;
    end if;

    v_old_batch := v_row.batch_id;
    v_old_agent := v_row.agent_user_id;
    v_code := public.new_handoff_code();
    delete from public.handoff_attempts where delivery_id = v_row.id;
    update public.appointment_deliveries
       set agent_user_id = p_agent_user_id,
           status = 'ASSIGNED',
           handoff_verified = false,
           handoff_code = v_code,
           batch_id = null,
           stop_order = null,
           live_status = null,
           picked_up_at = null,
           started_at = null,
           arrived_at = null,
           lat = null, lng = null, heading = null, position_at = null,
           proof_photo_url = null, proof_note = null, proof_at = null
     where id = v_row.id returning * into v_row;

    if v_old_batch is not null and not exists (
      select 1 from public.appointment_deliveries d
       where d.batch_id = v_old_batch and d.status in ('ASSIGNED','EN_ROUTE','ARRIVED')
    ) then
      update public.delivery_batches set status = 'COMPLETED', completed_at = now()
       where id = v_old_batch and status in ('PENDING_ACCEPTANCE','ACCEPTED','IN_PROGRESS');
    end if;

    if v_old_agent is not null then
      begin
        insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
        values (
          v_old_agent, 'DELIVERY', 'Delivery reassigned — don''t deliver',
          coalesce(v_biz_name, 'The shop') || ' gave this delivery to someone else. You don''t need to deliver it.',
          '/delivery',
          jsonb_build_object('appointmentId', p_appointment_id, 'statusPill', 'Reassigned', 'tone', 'warning'),
          'DELIVERY', v_old_agent
        );
      exception when others then null; end;
    end if;
  else
    v_code := public.new_handoff_code();
    insert into public.appointment_deliveries (appointment_id, business_id, agent_user_id, status, handoff_code)
    values (p_appointment_id, v_biz, p_agent_user_id, 'ASSIGNED', v_code) returning * into v_row;

    begin
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        v_apt.customer_user_id, 'DELIVERY', 'Delivery partner assigned',
        coalesce(v_biz_name, 'The shop') || ' has arranged a delivery partner for your order.',
        '/appointments',
        jsonb_build_object('appointmentId', p_appointment_id, 'statusPill', 'Assigned', 'tone', 'brand'),
        'CUSTOMER', v_apt.customer_user_id
      );
    exception when others then null; end;
  end if;

  begin
    insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
    values (
      p_agent_user_id,
      'DELIVERY',
      'New delivery assigned',
      coalesce(v_biz_name, 'The business') || ' assigned you a delivery for ' || coalesce(v_apt.customer_name, 'a customer') || '.',
      '/delivery',
      jsonb_build_object(
        'deliveryId', v_row.id,
        'appointmentId', p_appointment_id,
        'pickupAddress', coalesce(v_biz_address, v_biz_name),
        'dropoffAddress', v_apt.delivery_address_line,
        'customerName', v_apt.customer_name,
        'amount', v_apt.package_price,
        'serviceName', v_apt.package_name,
        'statusPill', 'Assigned',
        'tone', 'brand',
        'actions', jsonb_build_array('ACCEPT_DELIVERY', 'DECLINE_DELIVERY')
      ),
      'DELIVERY',
      p_agent_user_id
    );
  exception when others then null; end;

  v_row.handoff_code := null;
  return v_row;
end $function$;

create or replace function public.assign_delivery_batch(p_appointment_ids text[], p_agent_user_id text)
returns delivery_batches
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid text := auth.uid()::text;
  v_biz text;
  v_count int;
  v_batch public.delivery_batches%rowtype;
  v_apt_id text;
  v_biz_name text;
  v_biz_address text;
  v_customer text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_appointment_ids is null or array_length(p_appointment_ids, 1) is null then
    raise exception 'NO_APPOINTMENTS_SELECTED';
  end if;

  select a.target_id into v_biz from public.appointments a
    where a.id = p_appointment_ids[1] and a.target_type = 'BUSINESS';
  if v_biz is null then raise exception 'APPOINTMENT_NOT_FOUND'; end if;
  if not public.has_business_scope(v_biz, v_uid, 'appointments') then raise exception 'NOT_ALLOWED'; end if;
  if not public.has_business_scope(v_biz, p_agent_user_id, 'delivery') then raise exception 'AGENT_NOT_ELIGIBLE'; end if;

  select count(*) into v_count
    from public.appointments a
    where a.id = any(p_appointment_ids)
      and a.target_type = 'BUSINESS' and a.target_id = v_biz
      and a.fulfillment_type = 'DELIVERY' and a.status = 'ACCEPTED'
      and not exists (
        select 1 from public.appointment_deliveries d
        where d.appointment_id = a.id and d.status in ('ASSIGNED','EN_ROUTE','ARRIVED')
      );
  if v_count <> array_length(p_appointment_ids, 1) then
    raise exception 'SOME_APPOINTMENTS_NOT_ELIGIBLE';
  end if;

  select b.name, b.address_line1 into v_biz_name, v_biz_address from public.businesses b where b.id = v_biz;

  insert into public.delivery_batches (business_id, agent_user_id)
    values (v_biz, p_agent_user_id) returning * into v_batch;

  foreach v_apt_id in array p_appointment_ids loop
    insert into public.appointment_deliveries (appointment_id, business_id, agent_user_id, status, handoff_code, batch_id)
    values (v_apt_id, v_biz, p_agent_user_id, 'ASSIGNED', public.new_handoff_code(), v_batch.id);

    begin
      select a.customer_user_id into v_customer from public.appointments a where a.id = v_apt_id;
      insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
      values (
        v_customer, 'DELIVERY', 'Delivery partner assigned',
        coalesce(v_biz_name, 'The shop') || ' has arranged a delivery partner for your order.',
        '/appointments',
        jsonb_build_object('appointmentId', v_apt_id, 'statusPill', 'Assigned', 'tone', 'brand'),
        'CUSTOMER', v_customer
      );
    exception when others then null; end;
  end loop;

  begin
    insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
    values (
      p_agent_user_id,
      'DELIVERY',
      'New delivery run',
      'You have ' || array_length(p_appointment_ids, 1) || ' deliveries to accept from ' || coalesce(v_biz_name, 'the store') || '.',
      '/delivery',
      jsonb_build_object(
        'batchId', v_batch.id,
        'stopCount', array_length(p_appointment_ids, 1),
        'pickupAddress', coalesce(v_biz_address, v_biz_name),
        'statusPill', 'Run Assigned',
        'tone', 'brand',
        'actions', jsonb_build_array('ACCEPT_DELIVERY', 'DECLINE_DELIVERY')
      ),
      'DELIVERY',
      p_agent_user_id
    );
  exception when others then null; end;

  return v_batch;
end $function$;

create or replace function public.my_business_access_scope(p_business_id text)
returns table (access_level text, scopes text[])
language sql security definer stable set search_path = public as $$
  select 'FULL'::text, '{}'::text[]
   where exists (select 1 from public.businesses b where b.id = p_business_id and b.owner_user_id = auth.uid()::text)
  union all
  select s.access_level, s.scopes
    from public.business_access_sessions s
   where s.business_id = p_business_id and s.grantee_user_id = auth.uid()::text
     and private.business_session_available(s.source, s.terminal_auth_session_id, s.grantee_user_id)
     and s.status = 'ACTIVE' and (s.expires_at is null or s.expires_at > now())
   limit 1;
$$;

create or replace function public.expire_stale_rows()
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_requests int; v_shares int; v_cleared int; v_grants int; v_gb int; v_bd int; v_gp int;
begin
  perform public.close_expired_business_sessions();
  update public.requests set status = 'EXPIRED'
   where status = 'OPEN' and expires_at is not null and expires_at < now();
  get diagnostics v_requests = row_count;

  update public.live_shares set status = 'ENDED', ended_at = expires_at,
         lat = null, lng = null, accuracy = null, heading = null
   where status = 'ACTIVE' and expires_at <= now();
  get diagnostics v_shares = row_count;

  -- a share stopped by hand (stop_live_share / last recipient revoked) keeps no position either
  update public.live_shares set lat = null, lng = null, accuracy = null, heading = null
   where status = 'ENDED' and (lat is not null or lng is not null);
  get diagnostics v_cleared = row_count;

  update public.location_share_grants set status = 'EXPIRED', updated_at = now()
   where status = 'APPROVED' and expires_at is not null and expires_at <= now();
  get diagnostics v_grants = row_count;

  update public.group_buy_tokens set status = 'EXPIRED'
   where status = 'ISSUED' and valid_until is not null and valid_until < now();
  get diagnostics v_gb = row_count;

  update public.bulk_deal_tokens set status = 'EXPIRED'
   where status = 'ISSUED' and valid_until is not null and valid_until < now();
  get diagnostics v_bd = row_count;

  update public.gate_passes set status = 'EXPIRED'
   where status = 'ACTIVE' and valid_until is not null and valid_until < now();
  get diagnostics v_gp = row_count;

  return jsonb_build_object('requests', v_requests, 'live_shares', v_shares, 'positions_cleared', v_cleared,
    'location_grants', v_grants, 'group_buy_tokens', v_gb, 'bulk_deal_tokens', v_bd, 'gate_passes', v_gp);
end
$function$;

create or replace function public.has_business_full_access(p_business_id text, p_uid text)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.businesses b where b.id = p_business_id and b.owner_user_id = p_uid)
      or exists (select 1 from public.business_access_sessions s
                  where s.business_id = p_business_id and s.grantee_user_id = p_uid
                    and s.status = 'ACTIVE' and (s.expires_at is null or s.expires_at > now())
                    and private.business_session_available(s.source, s.terminal_auth_session_id, s.grantee_user_id)
                    and s.access_level = 'FULL');
$$;

create or replace function public.update_team_member_scopes(p_session_id uuid, p_scopes text[])
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid text := auth.uid()::text;
  v_scopes text[] := coalesce((select array_agg(distinct s) from unnest(p_scopes) as s
                                 where s in ('appointments','queue','catalog','leads','delivery','money')), '{}');
  v_grantee text;
  v_biz_name text;
  v_biz_id text;
  v_meta jsonb;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  update public.business_access_sessions s
     set scopes = case when s.access_level = 'FULL'
       then array_remove(s.scopes, 'delivery') || case when 'delivery' = any(v_scopes) then array['delivery']::text[] else '{}'::text[] end
       else v_scopes end
    from public.businesses b
   where s.id = p_session_id and b.id = s.business_id and b.owner_user_id = v_uid
     and s.status = 'ACTIVE' and (s.expires_at is null or s.expires_at > now())
     and (s.access_level = 'FULL' or cardinality(v_scopes) > 0)
  returning s.grantee_user_id, b.name, b.id into v_grantee, v_biz_name, v_biz_id;
  if not found then raise exception 'NOT_ALLOWED'; end if;

  v_meta := jsonb_build_object(
    'businessId', v_biz_id,
    'businessName', coalesce(v_biz_name, 'a business'),
    'scopes', v_scopes,
    'statusPill', 'Access Updated',
    'tone', 'warning',
    'actions', jsonb_build_array('SWITCH_BUSINESS')
  );

  begin
    insert into public.notifications (
      user_id,
      type,
      title,
      body,
      deep_link,
      metadata,
      entity_type,
      entity_id
    ) values (
      v_grantee,
      'BUSINESS_ACCESS',
      'Access updated',
      'Your access to ' || coalesce(v_biz_name, 'a business') || ' was updated by the owner.',
      '/account/business-access',
      v_meta,
      'BUSINESS',
      v_biz_id
    );
  exception when others then null; end;
end $function$;

create or replace function public.can_manage_business(p_business_id text)
returns boolean language sql stable security definer set search_path = public
as $$
  select public.has_business_access(p_business_id, (select auth.uid())::text);
$$;

create or replace function public.can_manage_business_stories(p_business_id text)
returns boolean language sql stable security definer set search_path = public
as $$
  select public.has_business_scope(p_business_id, (select auth.uid())::text, 'leads')
    or public.has_business_scope(p_business_id, (select auth.uid())::text, 'catalog');
$$;
revoke all on function public.can_manage_business_stories(text) from public;
grant execute on function public.can_manage_business_stories(text) to anon, authenticated;

drop policy if exists stories_select on public.stories;
create policy stories_select on public.stories
  for select
  using (
    (
      (
        (visibility = 'everyone' and not coalesce(((select auth.uid())::text = any (hidden_user_ids)), false))
        or (visibility = 'close_friends' and coalesce(((select auth.uid())::text = any (allowed_user_ids)), false))
        or (user_id is not null and user_id = (select auth.uid())::text)
        or ((select auth.uid()) is not null and owner_type = 'business' and public.can_manage_business_stories(owner_id))
      )
      -- NEW: an expired story is only for its owner/managers — unless it was saved as a Highlight.
      and (
        expires_at > now()
        or is_highlighted
        or (user_id is not null and user_id = (select auth.uid())::text)
        or ((select auth.uid()) is not null and owner_type = 'business' and public.can_manage_business_stories(owner_id))
        or (owner_type = 'provider' and exists (
              select 1 from public.providers p
              where p.id = stories.owner_id and p.user_id = (select auth.uid())::text))
      )
      -- NEW: no story between two people who have blocked each other (either direction). The poster always
      -- sees their own; is_blocked_between answers false for a guest, so signed-out browsing is unchanged.
      and (
        user_id is null
        or user_id = (select auth.uid())::text
        or not public.is_blocked_between(user_id)
      )
    )
    and (
      hidden_at is null
      or user_id = (select auth.uid())::text
      or (owner_type = 'business' and public.can_manage_business_stories(owner_id))
      or (owner_type = 'provider' and exists (
            select 1 from public.providers p
            where p.id = stories.owner_id and p.user_id = (select auth.uid())::text))
      or (select public.is_admin())
    )
  );

-- ── 1. Who can read story views ──────────────────────────────
drop policy if exists read_story_views_owner on public.story_views;
drop policy if exists read_story_views on public.story_views;
create policy read_story_views on public.story_views
  for select
  using (
    viewer_user_id = (select auth.uid())::text
    or exists (
      select 1 from public.stories s
      where s.id = story_views.story_id
        and (
          s.user_id = (select auth.uid())::text
          or (s.owner_type = 'business' and public.can_manage_business_stories(s.owner_id))
          or (s.owner_type = 'provider' and exists (
                select 1 from public.providers p
                where p.id = s.owner_id and p.user_id = (select auth.uid())::text))
        )
    )
    or exists (
      select 1 from public.users u
      where u.id = (select auth.uid())::text and 'admin' = any (u.roles)
    )
  );


revoke all on function public.my_delegated_businesses() from public, anon;
grant execute on function public.my_delegated_businesses() to authenticated;

revoke all on function public.my_delegated_business_password_status() from public, anon;
grant execute on function public.my_delegated_business_password_status() to authenticated;

revoke all on function public.business_login_attempt(text, text) from public, anon;
grant execute on function public.business_login_attempt(text, text) to authenticated;

revoke all on function public.assign_delivery(text, text) from public, anon;
grant execute on function public.assign_delivery(text, text) to authenticated;

revoke all on function public.assign_delivery_batch(text[], text) from public, anon;
grant execute on function public.assign_delivery_batch(text[], text) to authenticated;

revoke all on function public.my_business_access_scope(text) from public, anon;
grant execute on function public.my_business_access_scope(text) to authenticated;

revoke all on function public.update_team_member_scopes(uuid, text[]) from public, anon;
grant execute on function public.update_team_member_scopes(uuid, text[]) to authenticated;

revoke all on function public.expire_stale_rows() from public, anon, authenticated;
revoke all on function public.has_business_full_access(text, text) from public, anon;

create or replace function public.get_delivery_duty()
returns boolean language plpgsql security definer set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  return coalesce((select d.on_duty from public.delivery_agent_duty d where d.user_id = v_uid), false);
end;
$$;
revoke all on function public.get_delivery_duty() from public, anon;
grant execute on function public.get_delivery_duty() to authenticated;

-- Named grants use their own index and never repurpose a terminal session.
revoke all on function public.grant_business_access(text, text) from public, anon;
revoke all on function public.grant_team_access(text, text, text[]) from public, anon;
revoke all on function public.grant_team_member_access(text, text, text[]) from public, anon;
grant execute on function public.grant_business_access(text, text) to authenticated;
grant execute on function public.grant_team_access(text, text, text[]) to authenticated;
grant execute on function public.grant_team_member_access(text, text, text[]) to authenticated;

create or replace function public.grant_business_access(p_business_id text, p_identifier text)
 returns table(session_id uuid, grantee_name text)
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid      text := auth.uid()::text;
  v_target   text;
  v_name     text;
  v_ident    text := trim(p_identifier);
  v_digits   text := regexp_replace(v_ident, '\D', '', 'g');
  v_biz_name text;
  v_session_id uuid;
begin
  if v_uid is null then raise exception 'Sign in to your STRYT account first.'; end if;

  select b.name into v_biz_name from public.businesses b
   where b.id = p_business_id and b.owner_user_id = v_uid;
  if v_biz_name is null then raise exception 'Only the business owner can grant access.'; end if;

  if v_ident ~ '@.*\.' then
    select id, name into v_target, v_name from public.users where lower(email) = lower(v_ident) limit 1;
  elsif regexp_replace(v_ident, '[\s\-+]', '', 'g') ~ '^\d{6,}$' then
    select id, name into v_target, v_name from public.users
     where regexp_replace(coalesce(phone, ''), '\D', '', 'g') like '%' || right(v_digits, 10)
     limit 1;
  else
    select id, name into v_target, v_name from public.users
     where lower(alias) = lower(ltrim(v_ident, '@'))
     limit 1;
  end if;

  if v_target is null then
    raise exception 'No STRYT account found for that mobile number, email, or username.';
  end if;
  if v_target = v_uid then
    raise exception 'You already own this business.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_business_id || ':' || v_target, 0));

  insert into public.business_access_sessions
    (business_id, grantee_user_id, status, decided_at, expires_at, access_level, scopes, source)
  values (p_business_id, v_target, 'ACTIVE', now(), null, 'FULL', '{}', 'GRANT')
  on conflict (business_id, grantee_user_id) where source = 'GRANT' and status in ('PENDING', 'ACTIVE')
  do update set status = 'ACTIVE', decided_at = now(), expires_at = null,
    access_level = excluded.access_level, scopes = excluded.scopes
  returning id into v_session_id;

  begin
    insert into public.notifications (user_id, type, title, body, deep_link, entity_type, entity_id)
    values (v_target, 'BUSINESS_ACCESS', 'Business access granted',
            'You can now manage ' || coalesce(v_biz_name, 'a business') || ' from Switch account.',
            '/account/business-access', 'BUSINESS', p_business_id);
  exception when others then null; end;

  session_id := v_session_id;
  grantee_name := coalesce(v_name, 'User');
  return next;
end $function$;

create or replace function public.grant_team_access(p_business_id text, p_identifier text, p_scopes text[])
 returns table(session_id uuid, grantee_name text)
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid text := auth.uid()::text;
  v_target text;
  v_name text;
  v_biz_name text;
  v_scopes text[] := coalesce((select array_agg(distinct s) from unnest(p_scopes) as s
                                 where s in ('appointments','queue','catalog','leads','delivery','money')), '{}');
  v_session_id uuid;
  v_meta jsonb;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if not exists (select 1 from public.businesses where id = p_business_id and owner_user_id = v_uid) then
    raise exception 'NOT_ALLOWED';
  end if;

  select name into v_biz_name from public.businesses where id = p_business_id;

  select id, coalesce(name, alias, 'User')
    into v_target, v_name
    from public.users
   where lower(phone) = lower(p_identifier)
      or lower(alias) = lower(p_identifier)
      or id = p_identifier
   limit 1;

  if v_target is null then raise exception 'USER_NOT_FOUND'; end if;
  if v_target = v_uid then raise exception 'CANNOT_GRANT_TO_SELF'; end if;
  if array_length(v_scopes, 1) is null then raise exception 'Pick at least one section to grant access to.'; end if;

  perform pg_advisory_xact_lock(hashtextextended(p_business_id || ':' || v_target, 0));

  insert into public.business_access_sessions
    (business_id, grantee_user_id, status, decided_at, expires_at, access_level, scopes, source)
  values (p_business_id, v_target, 'ACTIVE', now(), null, 'SCOPED', v_scopes, 'GRANT')
  on conflict (business_id, grantee_user_id) where source = 'GRANT' and status in ('PENDING', 'ACTIVE')
  do update set status = 'ACTIVE', decided_at = now(), expires_at = null,
    access_level = excluded.access_level, scopes = excluded.scopes
  returning id into v_session_id;

  v_meta := jsonb_build_object(
    'businessId', p_business_id,
    'businessName', coalesce(v_biz_name, 'a business'),
    'scopes', v_scopes,
    'statusPill', 'Team Access',
    'tone', 'brand',
    'actions', jsonb_build_array('SWITCH_BUSINESS')
  );

  begin
    insert into public.notifications (
      user_id,
      type,
      title,
      body,
      deep_link,
      metadata,
      entity_type,
      entity_id
    ) values (
      v_target,
      'BUSINESS_ACCESS',
      'Team access granted',
      'You can now help manage ' || coalesce(v_biz_name, 'a business') || ' from Switch account.',
      '/account/business-access',
      v_meta,
      'BUSINESS',
      p_business_id
    );
  exception when others then null; end;

  session_id := v_session_id;
  grantee_name := coalesce(v_name, 'User');
  return next;
end $function$;

create or replace function public.grant_team_member_access(p_business_id text, p_identifier text, p_scopes text[])
 returns table(session_id uuid, grantee_name text)
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid      text := auth.uid()::text;
  v_target   text;
  v_name     text;
  v_ident    text := trim(p_identifier);
  v_digits   text := regexp_replace(v_ident, '\D', '', 'g');
  v_biz_name text;
  v_session_id uuid;
  v_scopes   text[] := coalesce((select array_agg(distinct s) from unnest(p_scopes) as s
                                   where s in ('appointments','queue','catalog','leads','delivery','money')), '{}');
begin
  if v_uid is null then raise exception 'Sign in to your STRYT account first.'; end if;
  if array_length(v_scopes, 1) is null then raise exception 'Pick at least one section to grant access to.'; end if;

  select b.name into v_biz_name from public.businesses b
   where b.id = p_business_id and b.owner_user_id = v_uid;
  if v_biz_name is null then raise exception 'Only the business owner can add team members.'; end if;

  if v_ident ~ '@.*\.' then
    select id, name into v_target, v_name from public.users where lower(email) = lower(v_ident) limit 1;
  elsif regexp_replace(v_ident, '[\s\-+]', '', 'g') ~ '^\d{6,}$' then
    select id, name into v_target, v_name from public.users
     where regexp_replace(coalesce(phone, ''), '\D', '', 'g') like '%' || right(v_digits, 10)
     limit 1;
  else
    select id, name into v_target, v_name from public.users
     where lower(alias) = lower(ltrim(v_ident, '@'))
     limit 1;
  end if;

  if v_target is null then
    raise exception 'No STRYT account found for that mobile number, email, or username.';
  end if;
  if v_target = v_uid then
    raise exception 'You already own this business.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_business_id || ':' || v_target, 0));

  insert into public.business_access_sessions
    (business_id, grantee_user_id, status, decided_at, expires_at, access_level, scopes, source)
  values (p_business_id, v_target, 'ACTIVE', now(), null, 'SCOPED', v_scopes, 'GRANT')
  on conflict (business_id, grantee_user_id) where source = 'GRANT' and status in ('PENDING', 'ACTIVE')
  do update set status = 'ACTIVE', decided_at = now(), expires_at = null,
    access_level = excluded.access_level, scopes = excluded.scopes
  returning id into v_session_id;

  begin
    insert into public.notifications (user_id, type, title, body, deep_link, entity_type, entity_id)
    values (v_target, 'BUSINESS_ACCESS', 'Team access granted',
            'You can now help manage ' || coalesce(v_biz_name, 'a business') || ' from Switch account.',
            '/account/business-access', 'BUSINESS', p_business_id);
  exception when others then null; end;

  session_id := v_session_id;
  grantee_name := coalesce(v_name, 'User');
  return next;
end $function$;
