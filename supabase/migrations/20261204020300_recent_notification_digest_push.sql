alter table public.users add column if not exists notif_digest_push boolean not null default false;
alter table private.notification_digest_state
  add column if not exists pending_push_id uuid,
  add column if not exists pending_push_from timestamptz,
  add column if not exists pending_push_through timestamptz,
  add column if not exists pending_push_started_at timestamptz,
  add column if not exists next_push_attempt_at timestamptz,
  add column if not exists push_attempt_window_at timestamptz,
  add column if not exists push_attempts integer not null default 0;

create or replace function private.digest_push_quiet(p_timezone text)
returns boolean language sql stable set search_path = public
as $$
  select extract(hour from now() at time zone coalesce(
    (select z.name from pg_catalog.pg_timezone_names z where z.name = p_timezone limit 1),
    'Asia/Kolkata'
  )) not between 7 and 21;
$$;
revoke all on function private.digest_push_quiet(text) from public, anon, authenticated;

-- Use the inbox's current access checks for both the automatic summary and
-- the optional push reminder, including legacy seller and delivery routes.
create or replace function private.recent_digest_candidates(p_user_id text, p_from timestamptz, p_through timestamptz)
returns table (n public.notifications, scope text, entity_id text)
language sql stable set search_path = public
as $$
  with classified as (
    select n,
      case
        when n.entity_type = 'DELIVERY' or n.deep_link ~ '^/delivery([/?#]|$)' then 'DELIVERY'
        when n.type in ('NEW_BUSINESS', 'NEW_PROVIDER', 'NEW_PLACE', 'OFFER') or n.entity_type = 'PLACE' then 'CUSTOMER'
        when n.entity_type in ('BUSINESS', 'PROVIDER') and n.entity_id is not null then n.entity_type
        when n.entity_type is null and n.deep_link ~ '^/(business|provider)/[^/?#]+/manage([/?#]|$)'
          then upper(split_part(n.deep_link, '/', 2))
        when n.entity_type = 'bulk_deal' and (n.metadata->>'businessId') is not null then 'BUSINESS'
        else 'CUSTOMER'
      end as scope,
      case
        when n.entity_type = 'bulk_deal' then n.metadata->>'businessId'
        when n.entity_type is null and n.deep_link ~ '^/(business|provider)/[^/?#]+/manage([/?#]|$)'
          then split_part(n.deep_link, '/', 3)
        else n.entity_id
      end as entity_id
    from public.notifications n
    where n.user_id = p_user_id and n.is_read is false and n.created_at > p_from and n.created_at <= p_through
  ), visible as (
    select c.n, c.scope, case when c.scope in ('BUSINESS','PROVIDER') then c.entity_id end as entity_id
    from classified c
    where (c.scope <> 'BUSINESS' or (
        (c.n).type in ('BUSINESS_ACCESS', 'NEW_BUSINESS', 'NEW_PROVIDER', 'OFFER')
        or case
          when private.notification_business_scope((c.n).type, (c.n).deep_link, (c.n).metadata) is null
            then public.has_business_access(c.entity_id, p_user_id)
          else public.has_business_scope(c.entity_id, p_user_id,
            private.notification_business_scope((c.n).type, (c.n).deep_link, (c.n).metadata))
        end
      ))
      and (c.scope <> 'PROVIDER' or exists (
        select 1 from public.providers p where p.id = c.entity_id and p.user_id = p_user_id
      ))
  )
  select v.n, v.scope, v.entity_id from visible v;
$$;
revoke all on function private.recent_digest_candidates(text, timestamptz, timestamptz) from public, anon, authenticated;

create or replace function public.claim_recent_notification_digest()
returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  v_user text := auth.uid()::text;
  v_state private.notification_digest_state%rowtype;
  v_now timestamptz;
  v_from timestamptz;
  v_groups jsonb;
begin
  if v_user is null then raise exception 'UNAUTHENTICATED'; end if;

  insert into private.notification_digest_state(user_id)
  values (v_user) on conflict (user_id) do nothing;
  select s.* into v_state from private.notification_digest_state s
    where s.user_id = v_user for update;

  v_now := clock_timestamp();
  update private.notification_digest_state set last_foreground_at = v_now where user_id = v_user;
  if v_state.last_presented_at > v_now - interval '4 hours' then return null; end if;
  if v_state.pending_push_id is not null
    and v_state.pending_push_started_at > v_now - interval '2 minutes' then
    return jsonb_build_object('retryAfterSeconds', 5);
  end if;

  -- If Android has not started sending, the in-app summary gets this turn.
  update private.notification_digest_state
    set pending_push_id = null, pending_push_started_at = null
    where user_id = v_user and pending_push_id is not null;
  v_from := greatest(v_state.last_presented_at, v_now - interval '12 hours');

  with visible as (
    select * from private.recent_digest_candidates(v_user, v_from, v_now)
  ), ranked as (
    select v.*, count(*) over (partition by v.scope, v.entity_id) as unread,
      row_number() over (partition by v.scope, v.entity_id order by (v.n).created_at desc, (v.n).id desc) as preview_rank
    from visible v
  ), grouped as (
    select r.scope, r.entity_id, r.unread, max((r.n).created_at) as latest,
      jsonb_agg(to_jsonb(r.n) order by r.preview_rank) as items
    from ranked r
    where r.preview_rank <= 5
    group by r.scope, r.entity_id, r.unread
  )
  select jsonb_agg(jsonb_build_object('scope', g.scope, 'entityId', g.entity_id, 'unread', g.unread, 'items', g.items)
                   order by g.latest desc, g.scope, g.entity_id)
    into v_groups from grouped g;

  if v_groups is null then return null; end if;

  update private.notification_digest_state set last_presented_at = v_now where user_id = v_user;
  return jsonb_build_object('groups', v_groups, 'from', v_from, 'through', v_now);
end;
$$;
revoke all on function public.claim_recent_notification_digest() from public, anon, authenticated;
grant execute on function public.claim_recent_notification_digest() to authenticated;

create or replace function public.enqueue_recent_notification_digest_pushes()
returns integer language plpgsql security definer set search_path = public
as $$
declare
  v_url text;
  v_key text;
  v_user text;
  v_now timestamptz := clock_timestamp();
  v_claim uuid;
  v_state private.notification_digest_state%rowtype;
  v_count integer := 0;
begin
  -- Activate only after the single-device send-push worker is deployed and
  -- verified. Ordinary transactional pushes use their existing configuration.
  if not exists (select 1 from vault.decrypted_secrets
                 where name = 'notification_digest_dispatch_v1' and decrypted_secret = 'enabled') then
    return 0;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'functions_url';
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'service_role_key';
  if nullif(v_url, '') is null or nullif(v_key, '') is null then return 0; end if;

  for v_user in
    select u.id from public.users u
    left join private.notification_digest_state s on s.user_id = u.id
    where u.notif_digest_push and (not coalesce(u.notif_quiet_hours, false) or not private.digest_push_quiet(u.timezone))
      and greatest(s.last_presented_at, s.last_foreground_at, '-infinity'::timestamptz) <= v_now - interval '4 hours'
      and exists (select 1 from public.fcm_tokens f where f.user_id = u.id and f.platform = 'android')
      and (s.next_push_attempt_at is null or s.next_push_attempt_at <= v_now)
      and (s.push_attempt_window_at is null or s.push_attempt_window_at <= v_now - interval '12 hours' or s.push_attempts < 3)
      and exists (select 1 from private.recent_digest_candidates(u.id, greatest(s.last_presented_at, v_now - interval '12 hours'), v_now))
    order by s.last_presented_at nulls first, u.id limit 100
  loop
    insert into private.notification_digest_state(user_id)
    values (v_user) on conflict (user_id) do nothing;
    select s.* into v_state from private.notification_digest_state s
      where s.user_id = v_user for update skip locked;
    if not found or greatest(v_state.last_foreground_at, v_state.last_presented_at, '-infinity'::timestamptz)
      > v_now - interval '4 hours' or v_state.next_push_attempt_at > v_now then
      continue;
    end if;

    v_claim := gen_random_uuid();
    update private.notification_digest_state
    set pending_push_id = v_claim, pending_push_started_at = null, pending_push_through = v_now,
        pending_push_from = greatest(v_state.last_presented_at, v_now - interval '12 hours'),
        next_push_attempt_at = v_now + interval '15 minutes',
        push_attempts = case when v_state.push_attempt_window_at > v_now - interval '12 hours'
          then v_state.push_attempts + 1 else 1 end,
        push_attempt_window_at = case when v_state.push_attempt_window_at > v_now - interval '12 hours'
          then v_state.push_attempt_window_at else v_now end
    where user_id = v_user;
    perform net.http_post(
      url := v_url || '/send-push',
      headers := jsonb_build_object('Content-Type', 'application/json', 'apikey', v_key),
      body := jsonb_build_object('userId', v_user, 'type', 'RECENT_DIGEST', 'digestClaimId', v_claim)
    );
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
revoke all on function public.enqueue_recent_notification_digest_pushes() from public, anon, authenticated;

create or replace function public.consume_recent_notification_digest_push(p_user_id text, p_claim_id uuid)
returns text language plpgsql security definer set search_path = public
as $$
declare
  v_token text;
  v_state private.notification_digest_state%rowtype;
begin
  select s.* into v_state from private.notification_digest_state s
    where s.user_id = p_user_id and s.pending_push_id = p_claim_id
      and s.pending_push_started_at is null and s.pending_push_through > now() - interval '10 minutes'
    for update;
  if not found or v_state.last_foreground_at > v_state.pending_push_through or not exists (
    select 1 from public.users u where u.id = p_user_id and u.notif_digest_push
      and (not coalesce(u.notif_quiet_hours, false) or not private.digest_push_quiet(u.timezone))
  ) or not exists (
    select 1 from private.recent_digest_candidates(p_user_id, v_state.pending_push_from, v_state.pending_push_through)
  ) then
    return null;
  end if;

  select f.token into v_token from public.fcm_tokens f
    where f.user_id = p_user_id and f.platform = 'android'
    order by f.created_at desc nulls last, f.token limit 1;
  if v_token is not null then
    -- Retrying an uncertain send early could display a second OS reminder.
    -- A known failure can finish the claim and opt into the shorter retry.
    update private.notification_digest_state
      set pending_push_started_at = now(), next_push_attempt_at = now() + interval '4 hours'
      where user_id = p_user_id;
  end if;
  return v_token;
end;
$$;
revoke all on function public.consume_recent_notification_digest_push(text, uuid) from public, anon, authenticated;
grant execute on function public.consume_recent_notification_digest_push(text, uuid) to service_role;

create or replace function public.finish_recent_notification_digest_push(p_user_id text, p_claim_id uuid, p_sent boolean)
returns void language sql security definer set search_path = public
as $$
  update private.notification_digest_state s
  set last_presented_at = case when p_sent then greatest(s.last_presented_at, s.pending_push_through) else s.last_presented_at end,
      pending_push_id = null, pending_push_started_at = null,
      next_push_attempt_at = now() + case when p_sent then interval '4 hours' else interval '30 minutes' end
  where s.user_id = p_user_id and s.pending_push_id = p_claim_id and s.pending_push_started_at is not null;
$$;
revoke all on function public.finish_recent_notification_digest_push(text, uuid, boolean) from public, anon, authenticated;
grant execute on function public.finish_recent_notification_digest_push(text, uuid, boolean) to service_role;

do $$
begin
  if to_regnamespace('cron') is not null then
    perform cron.schedule('stryt-recent-digest-push', '*/15 * * * *', 'select public.enqueue_recent_notification_digest_pushes()');
  end if;
end;
$$;
