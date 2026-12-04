-- Run after 20261204031000 and 20261204032000. Every fixture is rolled back.
begin;

create function pg_temp.as_actor(p_user_id text) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user_id, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
end;
$$;

do $$
declare
  v_a text := gen_random_uuid()::text;
  v_b text := gen_random_uuid()::text;
  v_c text := gen_random_uuid()::text;
  v_shop text;
  v_booking text;
  v_time timestamptz := date_trunc('day', now() + interval '7 days') + interval '10 hours';
  v_numbers text := (floor(random() * 90000000)::integer + 10000000)::text;
  v_phone text := '+9191' || v_numbers;
  v_whatsapp text := '+9181' || v_numbers;
begin
  select b.id, b.owner_user_id into v_shop, v_b from public.businesses b
  join public.users u on u.id = b.owner_user_id where u.customer_enabled and u.customer_deleted_at is null
    and (not b.features_configured or 'bookings' = any(b.enabled_features))
  order by b.id limit 1;
  if v_shop is null then raise exception 'A staging business fixture is required'; end if;

  insert into public.users (id, name, phone, customer_enabled)
  values (v_a, 'Follow requester fixture', v_phone, true), (v_c, 'Unrelated viewer fixture', null, true);
  insert into public.appointments (target_type, target_id, target_owner_user_id, customer_user_id,
    scheduled_for, date_label, time_label, status, fulfillment_type)
  values ('BUSINESS', v_shop, v_b, v_a, v_time, 'Test date', '10:00', 'PENDING', 'IN_STORE')
  returning id into v_booking;

  execute 'set local role authenticated';
  perform pg_temp.as_actor(v_a);
  if public.set_personal_follow(v_b, true) <> 'REQUESTED'
     or public.set_personal_follow(v_b, true) <> 'REQUESTED' then
    raise exception 'Personal follow must create an idempotent request';
  end if;
  if exists (select 1 from public.follows where follower_user_id = v_a and target_id = v_b) then
    raise exception 'An unapproved follow became active';
  end if;
  begin
    insert into public.follows (follower_user_id, target_type, target_id) values (v_a, 'USER', v_b);
    raise exception 'Direct personal follow unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
  insert into public.follows (follower_user_id, target_type, target_id) values (v_a, 'BUSINESS', v_shop);
  begin
    insert into public.leads (business_id, provider_id, from_user_id, kind)
    values (v_shop, 'ambiguous-lead-fixture', v_a, 'contact');
    raise exception 'A new lead with multiple seller targets unexpectedly succeeded';
  exception when invalid_parameter_value then null;
  end;

  perform pg_temp.as_actor(v_c);
  if exists (select 1 from public.follow_requests where requester_user_id = v_a and target_user_id = v_b) then
    raise exception 'An unrelated user could read a request';
  end if;
  perform public.respond_to_follow_request(v_a, true);

  perform pg_temp.as_actor(v_b);
  if (select count(*) from public.notifications where user_id = v_b and deep_link = '/followers'
    and metadata->>'followRequesterId' = v_a) <> 1 then
    raise exception 'The target should receive exactly one request notice';
  end if;
  perform public.respond_to_follow_request(v_a, true);
  if not exists (select 1 from public.follows where follower_user_id = v_a and target_id = v_b
      and target_type in ('USER', 'user'))
     or exists (select 1 from public.follow_requests where requester_user_id = v_a and target_user_id = v_b)
     or exists (select 1 from public.notifications where user_id = v_b and metadata->>'followRequesterId' = v_a) then
    raise exception 'Approval did not create the follow and clear the request and its notice';
  end if;

  perform pg_temp.as_actor(v_a);
  perform public.set_personal_follow(v_c, true);
  execute 'reset role';
  update public.users set customer_enabled = false where id = v_a;
  execute 'set local role authenticated';
  perform pg_temp.as_actor(v_c);
  begin
    perform public.respond_to_follow_request(v_a, true);
    raise exception 'A request from a suspended personal profile was accepted';
  exception when insufficient_privilege then null;
  end;
  perform public.respond_to_follow_request(v_a, false);
  if exists (select 1 from public.follow_requests where requester_user_id = v_a and target_user_id = v_c) then
    raise exception 'A request from a suspended personal profile could not be declined';
  end if;
  execute 'reset role';
  update public.users set customer_enabled = true where id = v_a;
  execute 'set local role authenticated';
  perform pg_temp.as_actor(v_a);
  if has_column_privilege('authenticated', 'public.users', 'phone', 'SELECT')
     or has_column_privilege('authenticated', 'public.users', 'whatsapp', 'SELECT')
     or (select phone from public.get_own_profile()) is distinct from v_phone then
    raise exception 'Phone and WhatsApp grants did not preserve private own-profile access';
  end if;
  update public.users set phone = v_phone where id = v_a;
  begin
    update public.users set phone = v_whatsapp where id = v_a;
    raise exception 'Login phone unexpectedly changed';
  exception when insufficient_privilege then null;
  end;
  update public.users set whatsapp = v_whatsapp where id = v_a;
  if (select whatsapp from public.get_own_profile()) is distinct from v_whatsapp
     or public.get_public_whatsapp(v_a) is not null
     or (select phone from public.get_public_profile(v_a)) is not null then
    raise exception 'Private contact leaked or could not be read by its owner';
  end if;
  update public.users set show_whatsapp_publicly = true where id = v_a;
  perform pg_temp.as_actor(v_b);
  if public.get_public_whatsapp(v_a) is distinct from v_whatsapp then
    raise exception 'Explicitly shared WhatsApp is unavailable';
  end if;

  insert into public.user_blocks (blocker_user_id, blocked_user_id) values (v_b, v_a);
  if public.get_public_whatsapp(v_a) is not null then raise exception 'Blocked WhatsApp contact leaked'; end if;
  perform pg_temp.as_actor(v_a);
  if exists (select 1 from public.follows where follower_user_id = v_a and target_id in (v_b, v_shop)) then
    raise exception 'A block left an active personal or seller follow';
  end if;
  begin
    perform public.set_personal_follow(v_b, true);
    raise exception 'A blocked follow request unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.follows (follower_user_id, target_type, target_id) values (v_a, 'BUSINESS', v_shop);
    raise exception 'A blocked seller follow unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
  -- A different slot is a new request even when it replaces an existing
  -- booking. Failed rescheduling must roll back the original cancellation.
  begin
    perform public.reschedule_appointment(v_booking, v_time + interval '1 day', 'Test date', '10:00');
    raise exception 'A blocked reschedule unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;

  execute 'reset role';
  if (select status::text from public.appointments where id = v_booking) is distinct from 'PENDING' then
    raise exception 'The rejected replacement changed the original booking';
  end if;
  update public.users set notif_digest_push = true where id = v_a;
  insert into private.notification_digest_state (user_id) values (v_a) on conflict do nothing;
  update public.users set customer_deleted_at = now() where id = v_a;
  if exists (select 1 from public.users where id = v_a and
      (whatsapp is not null or show_whatsapp_publicly or notif_digest_push))
     or exists (select 1 from private.notification_digest_state where user_id = v_a) then
    raise exception 'Anonymization retained personal contact or digest data';
  end if;
  execute 'set local role authenticated';
  perform pg_temp.as_actor(v_a);
  if public.claim_recent_notification_digest() is not null then
    raise exception 'Automatic digest resumed after personal profile deletion';
  end if;
  begin
    perform public.set_personal_follow(v_c, true);
    raise exception 'A deleted personal profile created a new follow request';
  exception when insufficient_privilege then null;
  end;
  if public.set_personal_follow(v_c, false) <> 'NONE' then
    raise exception 'Withdrawal was unavailable to a deleted personal profile';
  end if;
  execute 'reset role';
  if exists (select 1 from private.notification_digest_state where user_id = v_a) then
    raise exception 'A new automatic claim recreated deleted digest state';
  end if;
  begin
    insert into public.appointments (target_type, target_id, target_owner_user_id, customer_user_id, scheduled_for)
    values ('BUSINESS', v_shop, v_b, v_a, now() + interval '1 day');
    raise exception 'A blocked new order unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
  raise notice 'PERSONAL_FOLLOW_PRIVACY_CHECKS_PASSED';
end;
$$;
rollback;
