-- Blocking someone now ends everything they could still do to you, and nobody can send notices out of nowhere.
-- Apply after 20261214120000 (uses private.person_label). Each function below that is not rewritten is copied from
-- the live definition with only the marked change.
--
-- Found by auditing the live database:
--  * request_location_share failed on every call: it wrote location_share_grants.requested_at, which does not exist
--    (since 20260945). Its notice also linked to /settings (which only redirects) and, for a business owner, was
--    filed under the business, so the personal inbox never showed it.
--  * Someone you blocked could still read your location and your emergency live share, comment on your posts, and
--    reach you with like, reaction, "me too", story-reaction, "resolved" and new-request notices.
--  * A blocked emergency contact with no earlier chat made the whole live share fail for everyone.
--  * respond_location_share and revoke_location_share notified the other person even when there was no request.
--
-- metadata.suppressPush = true means "show in the inbox, do not push": used when someone asks again within an hour.

-- One notice per person pair and kind per hour: asking again must not buzz the other person again.
create table if not exists private.notice_cooldowns (
  sender_user_id text not null references public.users(id) on delete cascade,
  recipient_user_id text not null references public.users(id) on delete cascade,
  kind text not null,
  last_at timestamptz not null default now(),
  primary key (sender_user_id, recipient_user_id, kind)
);
create index if not exists notice_cooldowns_recipient_idx on private.notice_cooldowns (recipient_user_id);
alter table private.notice_cooldowns enable row level security;
revoke all on private.notice_cooldowns from public, anon, authenticated;

create or replace function private.notice_allowed(p_sender text, p_recipient text, p_kind text)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into private.notice_cooldowns as c (sender_user_id, recipient_user_id, kind)
  values (p_sender, p_recipient, p_kind)
  on conflict (sender_user_id, recipient_user_id, kind) do update set last_at = now()
    where c.last_at < now() - interval '1 hour';
  return found;
end $$;
revoke all on function private.notice_allowed(text, text, text) from public, anon, authenticated;

create or replace function public.request_location_share(p_owner text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid text := auth.uid()::text;
  v_status text;
  v_expires timestamptz;
  v_name text;
  v_avatar text;
  v_quiet boolean;
begin
  if v_uid is null or p_owner is null or v_uid = p_owner then return; end if;
  -- A blocked pair gets the same quiet answer as a request nobody reads.
  if public._user_blocks_exists(v_uid, p_owner) then return; end if;

  select status, expires_at into v_status, v_expires from public.location_share_grants
   where owner_user_id = p_owner and requester_user_id = v_uid for update;
  if v_status = 'PENDING' or (v_status = 'APPROVED' and (v_expires is null or v_expires > now())) then return; end if;
  v_quiet := not private.notice_allowed(v_uid, p_owner, 'LOCATION_REQUEST');

  insert into public.location_share_grants (owner_user_id, requester_user_id, status)
  values (p_owner, v_uid, 'PENDING')
  on conflict (owner_user_id, requester_user_id) do update
    set status = 'PENDING', expires_at = null, updated_at = now();

  v_name := private.person_label(v_uid);
  select avatar into v_avatar from public.users where id = v_uid;
  -- One open request per person in the inbox.
  delete from public.notifications
   where user_id = p_owner and type = 'LOCATION_REQUEST' and metadata->>'requesterUserId' = v_uid;
  insert into public.notifications (user_id, type, title, body, deep_link, entity_type, entity_id, metadata)
  values (p_owner, 'LOCATION_REQUEST', 'Location request',
    v_name || ' wants to see your exact location for 24 hours', '/settings/location', 'CUSTOMER', p_owner,
    jsonb_build_object('avatarUrl', v_avatar, 'actorName', v_name, 'requesterUserId', v_uid,
      'statusPill', 'Pending Approval', 'tone', 'warning', 'suppressPush', v_quiet,
      'actions', jsonb_build_array('APPROVE_LOCATION', 'DECLINE_LOCATION')));
end $$;

-- Requests are made only through the function above, which checks blocks and limits repeats. A direct insert skipped
-- both and still appeared in the owner's inbox.
drop policy if exists lsg_insert on public.location_share_grants;
revoke all on function public.request_location_share(text) from public, anon;
grant execute on function public.request_location_share(text) to authenticated;

-- Answering and ending a share.
create or replace function public.respond_location_share(p_requester text, p_approve boolean)
returns void language plpgsql security definer set search_path = public as $fn$
declare
  v_uid text := auth.uid()::text;
  v_owner_name text;
  v_owner_avatar text;
begin
  if v_uid is null or p_approve is null or public._user_blocks_exists(v_uid, p_requester) then return; end if;

  update public.location_share_grants
    set status = case when p_approve then 'APPROVED' else 'DENIED' end,
        expires_at = case when p_approve then now() + interval '24 hours' else null end,
        updated_at = now()
  where owner_user_id = v_uid and requester_user_id = p_requester
    and (status is distinct from case when p_approve then 'APPROVED' else 'DENIED' end
         or (p_approve and expires_at <= now()));
  -- Nothing was waiting for this answer, so there is nobody to tell. Without this, anyone could send anyone an
  -- "approved your location request" notice.
  if not found then return; end if;

  select avatar into v_owner_avatar from public.users where id = v_uid;
  v_owner_name := private.person_label(v_uid);

  if p_approve then
    begin
      insert into public.notifications (user_id, type, title, body, deep_link, metadata)
      values (
        p_requester,
        'LOCATION_APPROVED',
        'Location shared',
        coalesce(v_owner_name, 'They') || ' approved your location request for 24 hours.',
        '/u/' || v_uid,
        jsonb_build_object(
          'avatarUrl', v_owner_avatar,
          'actorName', v_owner_name,
          'ownerUserId', v_uid,
          'statusPill', 'Approved (24h)',
          'tone', 'success',
          'actions', jsonb_build_array('VIEW_ON_MAP')
        )
      );
    exception when others then null;
    end;
  else
    begin
      insert into public.notifications (user_id, type, title, body, deep_link, metadata)
      values (
        p_requester,
        'LOCATION_DENIED',
        'Location request declined',
        coalesce(v_owner_name, 'They') || ' didn''t approve your location request',
        '/u/' || v_uid,
        jsonb_build_object(
          'avatarUrl', v_owner_avatar,
          'actorName', v_owner_name,
          'ownerUserId', v_uid,
          'statusPill', 'Declined',
          'tone', 'neutral',
          'actions', jsonb_build_array()
        )
      );
    exception when others then null;
    end;
  end if;
end $fn$;
revoke all on function public.respond_location_share(text, boolean) from public, anon;
grant execute on function public.respond_location_share(text, boolean) to authenticated;

create or replace function public.revoke_location_share(p_requester text)
returns void language plpgsql security definer set search_path = public as $fn$
declare
  v_uid text := auth.uid()::text;
  v_owner_name text;
  v_owner_avatar text;
  v_previous text;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;

  select status into v_previous from public.location_share_grants
   where owner_user_id = v_uid and requester_user_id = p_requester for update;
  if v_previous is null or v_previous not in ('APPROVED', 'PENDING') then return; end if;
  update public.location_share_grants
    set status = 'REVOKED', updated_at = now()
  where owner_user_id = v_uid and requester_user_id = p_requester;
  -- Only someone who could see the location is told that it ended.
  if v_previous <> 'APPROVED' or public._user_blocks_exists(v_uid, p_requester) then return; end if;

  select avatar into v_owner_avatar from public.users where id = v_uid;
  v_owner_name := private.person_label(v_uid);
  begin
    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    values (
      p_requester,
      'LOCATION_REVOKED',
      'Location access ended',
      coalesce(v_owner_name, 'Someone') || ' stopped sharing their exact location with you',
      '/u/' || v_uid,
      jsonb_build_object(
        'avatarUrl', v_owner_avatar,
        'actorName', v_owner_name,
        'ownerUserId', v_uid,
        'statusPill', 'Access Ended',
        'tone', 'neutral',
        'actions', jsonb_build_array()
      )
    );
  exception when others then null;
  end;
end $fn$;
revoke all on function public.revoke_location_share(text) from public, anon;
grant execute on function public.revoke_location_share(text) to authenticated;

-- Reading a location.
create or replace function public.get_shared_location(p_target text)
returns table(lat double precision, lng double precision)
language plpgsql stable security definer set search_path = public as $fn$
declare
  v_uid text := auth.uid()::text;
begin
  return query
    select u.lat, u.lng
    from public.users u
    where u.id = p_target
      and (
        u.id = v_uid
        or exists (select 1 from public.users a where a.id = v_uid and 'admin' = any(a.roles))
        or (
          -- A block ends access both ways, including to a location the person had made public.
          not public._user_blocks_exists(v_uid, u.id)
          and (
            coalesce(u.location_public, false)
            or exists (
              select 1 from public.location_share_grants g
              where g.owner_user_id = p_target
                and g.requester_user_id = v_uid
                and g.status = 'APPROVED'
                and (g.expires_at is null or g.expires_at > now())
            )
          )
        )
      );
end $fn$;
revoke all on function public.get_shared_location(text) from public, anon;
grant execute on function public.get_shared_location(text) to authenticated;

create or replace function public.get_live_share(p_share_id text)
returns table(id text, sharer_user_id text, sharer_name text, sharer_avatar text, status text,
  lat double precision, lng double precision, accuracy double precision, heading double precision,
  updated_at timestamptz, started_at timestamptz, ended_at timestamptz)
language plpgsql security definer set search_path = public as $fn$
declare
  v_uid text := auth.uid()::text;
  v_is_recipient boolean := false;
  v_is_sharer    boolean := false;
begin
  if v_uid is null then return; end if;

  select exists (
    select 1 from public.live_shares s
    where s.id = p_share_id and s.sharer_user_id = v_uid
  ) into v_is_sharer;

  if not v_is_sharer then
    select exists (
      select 1 from public.live_share_recipients r
      join public.live_shares s on s.id = r.share_id
      where r.share_id = p_share_id and r.recipient_user_id = v_uid
        and not public._user_blocks_exists(v_uid, s.sharer_user_id)
    ) into v_is_recipient;
  end if;

  if not v_is_sharer and not v_is_recipient then
    return;
  end if;

  -- A position is only ever handed out while the share is live.
  return query
  select
    s.id,
    s.sharer_user_id,
    u.name as sharer_name,
    u.avatar as sharer_avatar,
    case when s.status = 'ACTIVE' and s.expires_at > now() then 'ACTIVE' else 'ENDED' end as status,
    case when s.status = 'ACTIVE' and s.expires_at > now() then s.lat end as lat,
    case when s.status = 'ACTIVE' and s.expires_at > now() then s.lng end as lng,
    case when s.status = 'ACTIVE' and s.expires_at > now() then s.accuracy end as accuracy,
    case when s.status = 'ACTIVE' and s.expires_at > now() then s.heading end as heading,
    s.updated_at,
    s.started_at,
    case when s.status = 'ACTIVE' and s.expires_at <= now() then s.expires_at else s.ended_at end as ended_at
  from public.live_shares s
  left join public.users u on u.id = s.sharer_user_id
  where s.id = p_share_id;
end $fn$;
revoke all on function public.get_live_share(text) from public, anon;
grant execute on function public.get_live_share(text) to authenticated;

create or replace function public.start_live_share(p_lat double precision, p_lng double precision)
returns text language plpgsql security definer set search_path = public as $fn$
declare
  v_uid   text := auth.uid()::text;
  v_share text;
  v_name  text;
  v_avatar text;
  v_pa    text;
  v_pb    text;
  v_conv  text;
  v_msg   text;
  r       record;
begin
  if v_uid is null then return null; end if;

  -- LOC-3: Reject Null Island coordinates
  if (p_lat = 0 and p_lng = 0) or p_lat is null or p_lng is null then
    raise exception 'INVALID_COORDINATES';
  end if;

  -- ECON-2: Guard against broadcasting to zero contacts
  -- A contact in a block relationship is never told where you are, and no longer makes the whole share fail
  -- (the new-chat block guard raised for them, so nobody got the location).
  if not exists (select 1 from public.emergency_contacts where owner_user_id = v_uid
                   and not public._user_blocks_exists(v_uid, contact_user_id)) then
    raise exception 'NO_EMERGENCY_CONTACTS';
  end if;

  -- Expire old sessions that exceeded their time window
  update public.live_shares
    set status = 'ENDED', ended_at = now()
    where sharer_user_id = v_uid and status = 'ACTIVE' and expires_at <= now();

  -- Resume an active unexpired session if one exists
  select id into v_share from public.live_shares
    where sharer_user_id = v_uid and status = 'ACTIVE' and expires_at > now();

  if v_share is not null then
    update public.live_shares
      set lat = p_lat, lng = p_lng, updated_at = now()
      where id = v_share;
    return v_share;
  end if;

  insert into public.live_shares (sharer_user_id, lat, lng, expires_at)
    values (v_uid, p_lat, p_lng, now() + interval '8 hours')
    returning id into v_share;

  select name, avatar into v_name, v_avatar from public.users where id = v_uid;

  for r in
    select contact_user_id from public.emergency_contacts where owner_user_id = v_uid
      and not public._user_blocks_exists(v_uid, contact_user_id)
  loop
    v_pa := least(v_uid, r.contact_user_id);
    v_pb := greatest(v_uid, r.contact_user_id);
    select id into v_conv from public.conversations
      where participant_a = v_pa and participant_b = v_pb and subject_id is null
      limit 1;
    if v_conv is null then
      insert into public.conversations (participant_a, participant_b)
        values (v_pa, v_pb) returning id into v_conv;
    end if;

    insert into public.messages (conversation_id, sender_id, body, kind, meta)
      values (v_conv, v_uid, '📍 Live location', 'LIVE_LOCATION',
              jsonb_build_object('share_id', v_share, 'status', 'ACTIVE'))
      returning id into v_msg;

    update public.conversations set
      last_message_at = now(),
      last_message_preview = '📍 Live location',
      has_unread_a = (v_pa <> v_uid),
      has_unread_b = (v_pb <> v_uid)
      where id = v_conv;

    insert into public.live_share_recipients (share_id, recipient_user_id, conversation_id, message_id)
      values (v_share, r.contact_user_id, v_conv, v_msg);

    begin
      insert into public.notifications (user_id, type, title, body, deep_link, metadata)
      values (
        r.contact_user_id,
        'LIVE_LOCATION',
        coalesce(v_name, 'Someone') || ' is sharing live location',
        'Tap to follow their live location in real time',
        '/chat/' || v_conv,
        jsonb_build_object(
          'shareId', v_share,
          'conversationId', v_conv,
          'actorName', v_name,
          'avatarUrl', v_avatar,
          'lat', p_lat,
          'lng', p_lng,
          'statusPill', 'Live Now',
          'tone', 'success',
          'actions', jsonb_build_array('TRACK_LIVE', 'OPEN_CHAT')
        )
      );
    exception when others then null;
    end;
  end loop;

  return v_share;
end $fn$;
revoke all on function public.start_live_share(double precision, double precision) from public, anon;
grant execute on function public.start_live_share(double precision, double precision) to authenticated;

-- What blocking cleans up.
create or replace function private.remove_blocked_follows()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $fn$
declare
  v_gone record;
begin
  perform private.lock_follow_pair(new.blocker_user_id, new.blocked_user_id);
  delete from public.follow_requests r
  where (r.requester_user_id = new.blocker_user_id and r.target_user_id = new.blocked_user_id)
     or (r.requester_user_id = new.blocked_user_id and r.target_user_id = new.blocker_user_id);
  perform private.remove_follow_request_notice(new.blocker_user_id, new.blocked_user_id);
  perform private.remove_follow_request_notice(new.blocked_user_id, new.blocker_user_id);
  delete from public.follows f
  where (f.follower_user_id = new.blocker_user_id
         and private.follow_target_owner(f.target_type, f.target_id) = new.blocked_user_id)
     or (f.follower_user_id = new.blocked_user_id
         and private.follow_target_owner(f.target_type, f.target_id) = new.blocker_user_id);
  -- A block ends location access both ways, not only following.
  delete from public.location_share_grants g
  where (g.owner_user_id = new.blocker_user_id and g.requester_user_id = new.blocked_user_id)
     or (g.owner_user_id = new.blocked_user_id and g.requester_user_id = new.blocker_user_id);
  delete from public.notifications n
  where n.type = 'LOCATION_REQUEST'
    and ((n.user_id = new.blocker_user_id and n.metadata->>'requesterUserId' = new.blocked_user_id)
      or (n.user_id = new.blocked_user_id and n.metadata->>'requesterUserId' = new.blocker_user_id));
  -- Emergency live shares between the two stop reaching them; a share with nobody left ends, as when the sharer
  -- removes the last recipient.
  for v_gone in
    select r.share_id, r.recipient_user_id, r.message_id
      from public.live_share_recipients r join public.live_shares ls on ls.id = r.share_id
     where (ls.sharer_user_id = new.blocker_user_id and r.recipient_user_id = new.blocked_user_id)
        or (ls.sharer_user_id = new.blocked_user_id and r.recipient_user_id = new.blocker_user_id)
  loop
    delete from public.live_share_recipients where share_id = v_gone.share_id and recipient_user_id = v_gone.recipient_user_id;
    update public.messages set meta = coalesce(meta, '{}'::jsonb) || jsonb_build_object('status', 'ENDED')
     where id = v_gone.message_id;
    update public.live_shares set status = 'ENDED', ended_at = now()
     where id = v_gone.share_id and status = 'ACTIVE'
       and not exists (select 1 from public.live_share_recipients where share_id = v_gone.share_id);
  end loop;
  return new;
end;
$fn$;

-- A blocked pair cannot comment on each other's posts or reply to each other.
create or replace function private.guard_blocked_comment()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform private.assert_not_blocked(new.author_user_id,
    (select p.author_user_id from public.community_posts p where p.id = new.post_id));
  perform private.assert_not_blocked(new.author_user_id,
    (select c.author_user_id from public.post_comments c where c.id = new.parent_id));
  return new;
end $$;
revoke all on function private.guard_blocked_comment() from public, anon, authenticated;
create or replace trigger guard_blocked_comment before insert on public.post_comments
  for each row execute function private.guard_blocked_comment();

-- No notices from someone you block.
create or replace function public.notify_on_post_like()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare
  v_post        public.community_posts%rowtype;
  v_actor       text;
  v_avatar      text;
  v_entity_type text;
  v_entity_id   text;
begin
  select * into v_post from public.community_posts where id = new.post_id;
  if not found or v_post.author_user_id is null or v_post.author_user_id = new.user_id
     or public._user_blocks_exists(v_post.author_user_id, new.user_id) then
    return new;
  end if;

  select coalesce(nullif(alias, ''), 'A neighbour'), avatar
    into v_actor, v_avatar
    from public.users where id = new.user_id;

  if v_post.author_type = 'business' and v_post.author_ref_id is not null then
    v_entity_type := 'BUSINESS';
    v_entity_id   := v_post.author_ref_id;
  elsif v_post.author_type = 'provider' and v_post.author_ref_id is not null then
    v_entity_type := 'PROVIDER';
    v_entity_id   := v_post.author_ref_id;
  end if;

  insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
  values (
    v_post.author_user_id,
    'COMMUNITY_LIKE',
    'Someone liked your post',
    coalesce(v_actor, 'A neighbour') || ' liked "' || left(v_post.title, 50) || '"',
    '/community/' || new.post_id,
    jsonb_build_object(
      'postId', new.post_id,
      'actorName', v_actor,
      'avatarUrl', v_avatar,
      'tone', 'brand',
      'actions', jsonb_build_array('VIEW_POST')
    ),
    v_entity_type,
    v_entity_id
  );
  return new;
end
$fn$;
revoke all on function public.notify_on_post_like() from public, anon;

create or replace function public.notify_on_comment_reaction()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare
  v_comment public.post_comments%rowtype;
begin
  select * into v_comment from public.post_comments where id = new.comment_id;
  if not found or v_comment.author_user_id is null then return new; end if;
  -- Reacting to your own comment is not news.
  if v_comment.author_user_id = new.user_id then return new; end if;
  if public._user_blocks_exists(v_comment.author_user_id, new.user_id) then return new; end if;

  insert into public.notifications (user_id, type, title, body, deep_link, metadata)
  values (
    v_comment.author_user_id,
    'COMMUNITY_COMMENT_REACTION',
    new.emoji || ' on your comment',
    'Someone reacted ' || new.emoji || ' to: "' || left(v_comment.body, 60) || '"',
    '/community/' || v_comment.post_id,
    jsonb_build_object('tone', 'brand')
  );
  return new;
end $fn$;
revoke all on function public.notify_on_comment_reaction() from public, anon;

create or replace function public.sync_request_me_too()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare
  req_owner text;
  req_title text;
  req_is_group_buy boolean;
  req_group_target int;
  new_count int;
  v_joiner record;
begin
  if tg_op = 'INSERT' then
    update public.requests
       set me_too_count = coalesce(me_too_count, 0) + 1
     where id = new.request_id
    returning requester_user_id, title, is_group_buy, group_buy_target, me_too_count
      into req_owner, req_title, req_is_group_buy, req_group_target, new_count;

    if req_owner is not null and req_owner <> new.user_id
       and not public._user_blocks_exists(req_owner, new.user_id) then
      insert into public.notifications (user_id, type, title, body, deep_link, metadata)
      values (
        req_owner, 'ME_TOO', 'Someone said "me too"',
        'A neighbor needs "' || coalesce(left(req_title, 60), 'your request') || '" too.',
        '/request/' || new.request_id,
        case when req_is_group_buy and req_group_target is not null
          then jsonb_build_object(
            'dealTitle', req_title,
            'progressCurrent', new_count,
            'progressTarget', req_group_target,
            'tone', 'brand',
            'actions', jsonb_build_array('VIEW_DEAL')
          )
          else null end
      );
    end if;

    if req_is_group_buy and req_group_target is not null and new_count = req_group_target then
      if req_owner is not null then
        -- Notify request owner
        insert into public.notifications (user_id, type, title, body, deep_link, metadata)
        values (
          req_owner, 'GROUP_BUY_UNLOCKED', 'Group buy unlocked!',
          req_group_target || ' neighbors joined "' || coalesce(left(req_title, 60), 'your request') || '" — bulk price unlocked.',
          '/request/' || new.request_id,
          jsonb_build_object(
            'dealTitle', req_title,
            'progressCurrent', new_count,
            'progressTarget', req_group_target,
            'statusPill', 'Unlocked',
            'tone', 'success',
            'actions', jsonb_build_array('VIEW_DEAL', 'SHARE_DEAL')
          )
        );
      end if;

      -- Notify all me_too participants who helped unlock the group buy
      for v_joiner in
        select distinct user_id from public.request_me_toos
        where request_id = new.request_id and user_id is distinct from req_owner
      loop
        begin
          insert into public.notifications (user_id, type, title, body, deep_link, metadata)
          values (
            v_joiner.user_id, 'GROUP_BUY_UNLOCKED', 'Group buy unlocked!',
            'The group buy target of ' || req_group_target || ' was reached for "' || coalesce(left(req_title, 60), 'the request') || '" — bulk price unlocked.',
            '/request/' || new.request_id,
            jsonb_build_object(
              'dealTitle', req_title,
              'progressCurrent', new_count,
              'progressTarget', req_group_target,
              'statusPill', 'Unlocked',
              'tone', 'success',
              'actions', jsonb_build_array('VIEW_DEAL', 'SHARE_DEAL')
            )
          );
        exception when others then null;
        end;
      end loop;
    end if;
    return new;

  elsif tg_op = 'DELETE' then
    update public.requests
       set me_too_count = greatest(0, coalesce(me_too_count, 0) - 1)
     where id = old.request_id;
    return old;
  end if;
  return null;
end;
$fn$;
revoke all on function public.sync_request_me_too() from public, anon;

create or replace function public.notify_on_post_resolved()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare
  v_title text := left(new.title, 50);
begin
  if coalesce(new.resolved, false) = coalesce(old.resolved, false) or not coalesce(new.resolved, false) then
    return new;
  end if;

  insert into public.notifications (user_id, type, title, body, deep_link, metadata)
  select
    u.uid,
    'COMMUNITY_RESOLVED',
    case when new.type = 'LOST_FOUND' then 'Good news — it was found' else 'That alert is over' end,
    '"' || v_title || '" was marked resolved',
    '/community/' || new.id,
    jsonb_build_object(
      'postId', new.id,
      'tone', 'success',
      'statusPill', 'Resolved',
      'actions', jsonb_build_array('VIEW_POST')
    )
  from (
    select author_user_id as uid from public.post_comments where post_id = new.id
    union
    select user_id as uid from public.post_likes where post_id = new.id
  ) u
  where u.uid is not null
    and u.uid <> coalesce(new.author_user_id, '')
    and not public._user_blocks_exists(u.uid, new.author_user_id);
  return new;
end
$fn$;
revoke all on function public.notify_on_post_resolved() from public, anon;

create or replace function public.notify_on_story_reaction()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare
  v_story_owner   text;
  v_story_image   text;
  v_story_type    text;
  v_story_entity  text;
  v_viewer_name   text;
  v_viewer_avatar text;
  v_entity_type   text;
begin
  if new.reaction is null then
    return new;
  end if;
  if TG_OP = 'UPDATE' and old.reaction is not distinct from new.reaction then
    return new;
  end if;

  select user_id, image_url, owner_type, owner_id into v_story_owner, v_story_image, v_story_type, v_story_entity
    from public.stories where id = new.story_id;

  if v_story_owner is null or v_story_owner = new.viewer_user_id
     or public._user_blocks_exists(v_story_owner, new.viewer_user_id) then
    return new;
  end if;

  select coalesce(nullif(alias, ''), 'A neighbour'), avatar
    into v_viewer_name, v_viewer_avatar
    from public.users where id = new.viewer_user_id;

  -- Seller stories are owned by the business/provider (owner_type/owner_id); user stories have no entity.
  v_entity_type := case v_story_type when 'business' then 'BUSINESS' when 'provider' then 'PROVIDER' end;
  if v_entity_type is null then
    v_story_entity := null;
  end if;

  insert into public.notifications (user_id, type, title, body, deep_link, metadata, entity_type, entity_id)
  values (
    v_story_owner,
    'STORY_REACTION',
    coalesce(v_viewer_name, 'A neighbour') || ' reacted ' || new.reaction,
    'Reacted ' || new.reaction || ' to your story',
    '/stories',
    jsonb_build_object(
      'storyId', new.story_id,
      'actorName', v_viewer_name,
      'avatarUrl', v_viewer_avatar,
      'imageUrl', v_story_image,
      'emoji', new.reaction,
      'tone', 'brand'
    ),
    v_entity_type,
    v_story_entity
  );
  return new;
end $fn$;
revoke all on function public.notify_on_story_reaction() from public, anon;

create or replace function public.notify_on_request()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare
  delta double precision;
  v_meta jsonb;
  v_req_parent text;
  v_req_root text;
begin
  if new.lat is null or new.lng is null then
    return new;
  end if;
  delta := coalesce(new.radius_km, 5) / 111.0;

  v_meta := jsonb_build_object(
    'requestId', new.id,
    'category', new.category_name,
    'imageUrl', new.photos[1],
    'amount', new.budget_max,
    'amountLabel', case when new.budget_min is not null and new.budget_max is not null
                        and new.budget_min <> new.budget_max
                     then '₹' || new.budget_min::text || '–' || new.budget_max::text
                     else 'Budget' end,
    'statusPill', case when coalesce(new.is_urgent, false) then 'Urgent' else null end,
    'tone', case when coalesce(new.is_urgent, false) then 'warning' else 'info' end
  );


  if new.category_id is not null then
    -- Requests carry a top-level group (c-home); shops and providers pick a speciality (c-home-plumb). Match on the
    -- group, or the exact speciality when both sides are specialities (same rule as src/lib/categoryMatch.ts).
    select c.parent_id into v_req_parent from public.categories c where c.id = new.category_id;
    v_req_root := coalesce(v_req_parent, new.category_id);

    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    select b.owner_user_id, 'NEARBY_REQUEST',
           'New ' || coalesce(new.category_name, 'request') || ' request',
           left(coalesce(new.title, new.description, 'A customer nearby needs help'), 80),
           '/business/' || b.id || '/manage/requests',
           v_meta
      from public.businesses b
      left join public.categories bc on bc.id = b.category_id
     where (b.category_id = new.category_id
            or ((bc.parent_id is null or v_req_parent is null) and coalesce(bc.parent_id, b.category_id) = v_req_root))
       and b.status = 'ACTIVE'
       and coalesce(b.owner_user_id, '') <> new.requester_user_id
       and not public._user_blocks_exists(b.owner_user_id, new.requester_user_id)
       and b.lat is not null and b.lng is not null
       and b.lat between new.lat - delta and new.lat + delta
       and b.lng between new.lng - delta and new.lng + delta
     limit 200;

    insert into public.notifications (user_id, type, title, body, deep_link, metadata)
    select p.user_id, 'NEARBY_REQUEST',
           'New ' || coalesce(new.category_name, 'request') || ' request',
           left(coalesce(new.title, new.description, 'A customer nearby needs help'), 80),
           '/provider/' || p.id || '/manage/find-work',
           v_meta
      from public.providers p
      left join public.categories pc on pc.id = p.category_id
     where (p.category_id = new.category_id
            or ((pc.parent_id is null or v_req_parent is null) and coalesce(pc.parent_id, p.category_id) = v_req_root))
       and p.status = 'ACTIVE'
       and coalesce(p.user_id, '') <> new.requester_user_id
       and not public._user_blocks_exists(p.user_id, new.requester_user_id)
       and p.lat is not null and p.lng is not null
       and p.lat between new.lat - delta and new.lat + delta
       and p.lng between new.lng - delta and new.lng + delta
     limit 200;
  end if;

  -- Everyone else nearby.
  insert into public.notifications (user_id, type, title, body, deep_link, metadata)
  select u.id, 'NEARBY_REQUEST',
         'New request near you',
         coalesce(new.category_name, 'Someone') || ' needs help: "' || left(coalesce(new.title, new.description, 'a request'), 60) || '"',
         '/request/' || new.id,
         v_meta
    from public.users u
   where u.id <> new.requester_user_id
     and not public._user_blocks_exists(u.id, new.requester_user_id)
     and u.lat is not null and u.lng is not null
     -- Shops and providers already told about this request by the targeted inserts above don't get it twice.
     and not exists (
       select 1 from public.notifications n
        where n.user_id = u.id and n.type = 'NEARBY_REQUEST' and n.metadata->>'requestId' = new.id
     )
     and u.lat between new.lat - delta and new.lat + delta
     and u.lng between new.lng - delta and new.lng + delta
   limit 200;

  return new;
end $fn$;
revoke all on function public.notify_on_request() from public, anon;

-- A repeat request lands in the inbox without a push.
create or replace function public.push_on_notification_insert()
returns trigger language plpgsql security definer set search_path = public as $fn$
declare
  v_url text;
  v_key text;
  v_seller boolean := new.entity_type in ('BUSINESS', 'PROVIDER');
begin
  if new.metadata->>'suppressPush' = 'true' then return new; end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'functions_url';
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'service_role_key';

  if v_url is null or v_url = '' or v_key is null or v_key = '' then
    return new;
  end if;

  perform net.http_post(
    url     := v_url || '/send-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', v_key
    ),
    body    := jsonb_build_object(
      'userId', new.user_id,
      'title', case when v_seller then 'STRYT activity' else new.title end,
      'body', case when v_seller then 'Open STRYT to view this update.' else new.body end,
      'deepLink', coalesce(new.deep_link, '/'),
      'type', new.type,
      'notificationId', new.id,
      'entityType', new.entity_type,
      'entityId', new.entity_id,
      'imageUrl', case when not coalesce(v_seller, false) then coalesce(new.metadata->>'imageUrl', new.metadata->>'avatarUrl') end
    )
  );

  return new;
exception
  when others then
    return new;
end
$fn$;
revoke all on function public.push_on_notification_insert() from public, anon;

-- Follow requests: the same repeat limit.
create or replace function public.set_personal_follow(p_target_user_id text, p_follow boolean)
returns text language plpgsql security definer set search_path = public, pg_temp as $fn$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null or p_target_user_id is null or p_target_user_id = v_uid or p_follow is null then
    raise exception 'This follow is unavailable.' using errcode = '42501';
  end if;
  perform private.lock_follow_pair(v_uid, p_target_user_id);
  if not p_follow then
    delete from public.follow_requests where requester_user_id = v_uid and target_user_id = p_target_user_id;
    perform private.remove_follow_request_notice(v_uid, p_target_user_id);
    delete from public.follows where follower_user_id = v_uid and target_id = p_target_user_id
      and target_type in ('USER', 'user');
    return 'NONE';
  end if;

  if not private.lock_active_personal_follow_parties(v_uid, p_target_user_id) then
    raise exception 'This follow is unavailable.' using errcode = '42501';
  end if;
  perform private.assert_not_blocked(v_uid, p_target_user_id);
  if exists (
    select 1 from public.follows f where f.follower_user_id = v_uid and f.target_id = p_target_user_id
      and f.target_type in ('USER', 'user')
  ) then return 'FOLLOWING'; end if;
  insert into public.follow_requests (requester_user_id, target_user_id)
  values (v_uid, p_target_user_id) on conflict do nothing;
  if found then
    insert into public.notifications (user_id, type, title, body, deep_link, entity_type, entity_id, metadata)
    values (p_target_user_id, 'SYSTEM', 'New follow request',
      private.person_label(v_uid) || ' wants to follow you.',
      '/followers', 'CUSTOMER', p_target_user_id,
      -- Withdrawing and asking again within an hour updates the inbox without buzzing the phone again.
      jsonb_build_object('followRequesterId', v_uid,
        'suppressPush', not private.notice_allowed(v_uid, p_target_user_id, 'FOLLOW_REQUEST')));
  end if;
  return 'REQUESTED';
end;
$fn$;
revoke all on function public.set_personal_follow(text, boolean) from public, anon;
grant execute on function public.set_personal_follow(text, boolean) to authenticated;
