-- Run after the release notification migrations. The test creates its own
-- fixtures and rolls back both the data and any queued push requests.
begin;

do $$
declare
  v_shop constant text := 'b_' || replace(gen_random_uuid()::text, '-', '');
  v_owner text := gen_random_uuid()::text;
  v_customer text := gen_random_uuid()::text;
  v_staff text := gen_random_uuid()::text;
  v_initial text;
  v_replacement text;
  v_digest jsonb;
  v_last_presented timestamptz;
  v_claim uuid := gen_random_uuid();
  v_token text := 'digest-fixture-' || gen_random_uuid()::text;
begin
  insert into auth.users(id, email, raw_user_meta_data) values
    (v_owner::uuid, 'fixture-' || v_owner || '@example.invalid', '{"name":"Fixture seller"}'),
    (v_customer::uuid, 'fixture-' || v_customer || '@example.invalid', '{"name":"Fixture customer"}'),
    (v_staff::uuid, 'fixture-' || v_staff || '@example.invalid', '{"name":"Fixture staff"}');
  insert into public.users (id, name) values
    (v_owner, 'Fixture seller'), (v_customer, 'Fixture customer'), (v_staff, 'Fixture staff')
  on conflict (id) do nothing;
  insert into public.businesses (id, name, owner_user_id, status, enabled_features, features_configured, bookings_enabled)
  values (v_shop, 'Fixture shop', v_owner, 'ACTIVE', array['bookings', 'team'], true, true);

  insert into public.business_access_sessions (business_id, grantee_user_id, status, access_level, scopes)
  values (v_shop, v_staff, 'ACTIVE', 'SCOPED', array['appointments']);

  perform set_config('request.jwt.claim.sub', v_customer, true);
  insert into public.appointments
    (target_type, target_id, target_owner_user_id, customer_user_id, status, fulfillment_type, scheduled_for)
  values ('BUSINESS', v_shop, v_owner, v_customer, 'PENDING', 'IN_STORE', now() + interval '1 day')
  returning id into v_initial;

  if (select count(*) from public.notifications where metadata->>'appointmentId' = v_initial
      and user_id = v_customer and metadata->>'statusPill' = 'Submitted') <> 1 then
    raise exception 'Creation must notify the customer once';
  end if;
  if (select count(*) from public.notifications where metadata->>'appointmentId' = v_initial
      and user_id in (v_owner, v_staff) and metadata->>'statusPill' = 'Pending') <> 2 then
    raise exception 'Creation must keep one alert for the owner and one for authorized staff';
  end if;

  perform set_config('request.jwt.claim.sub', v_owner, true);
  perform public.appointment_transition(v_initial, 'ACCEPTED');
  if (select count(*) from public.notifications where metadata->>'appointmentId' = v_initial
      and user_id in (v_customer, v_staff) and metadata->>'statusPill' = 'Confirmed') <> 2 then
    raise exception 'Acceptance must keep the customer alert and add one for authorized staff';
  end if;

  perform set_config('request.jwt.claim.sub', v_customer, true);
  select id into v_replacement from public.reschedule_appointment(v_initial, now() + interval '2 days', 'Test day', 'Test time');
  if exists (select 1 from public.notifications where metadata->>'appointmentId' = v_initial
      and metadata->>'statusPill' = 'Cancelled') then
    raise exception 'The old row of a reschedule must not create separate cancellation alerts';
  end if;
  if (select count(*) from public.notifications where metadata->>'appointmentId' = v_replacement
      and metadata->>'statusPill' = 'Rescheduled' and user_id in (v_owner, v_customer, v_staff)) <> 3 then
    raise exception 'The reschedule must create one alert per recipient';
  end if;

  delete from private.notification_digest_state where user_id = v_customer;
  select public.claim_recent_notification_digest() into v_digest;
  if v_digest is null or public.claim_recent_notification_digest() is not null then
    raise exception 'The account must claim its recent activity only once within four hours';
  end if;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_customer, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  execute 'set local role authenticated';
  update public.users set notif_digest_push = true, notif_quiet_hours = false where id = v_customer;
  execute 'reset role';
  if not (select notif_digest_push from public.users where id = v_customer) then
    raise exception 'The signed-in customer cannot save the digest setting';
  end if;
  insert into public.fcm_tokens(user_id, platform, token, created_at)
  values (v_customer, 'android', v_token, clock_timestamp());
  update private.notification_digest_state set pending_push_id = v_claim,
    pending_push_from = now() - interval '12 hours', pending_push_through = clock_timestamp()
  where user_id = v_customer
  returning last_presented_at into v_last_presented;
  if public.consume_recent_notification_digest_push(v_customer, v_claim) is distinct from v_token
    or public.consume_recent_notification_digest_push(v_customer, v_claim) is not null then
    raise exception 'A digest push must authorize one device and consume the claim once';
  end if;
  perform public.finish_recent_notification_digest_push(v_customer, v_claim, false);
  if (select last_presented_at from private.notification_digest_state where user_id = v_customer)
      is distinct from v_last_presented then
    raise exception 'Failed push delivery must leave unread activity available for the next digest';
  end if;
  update public.users set customer_deleted_at = clock_timestamp(), notif_digest_push = true where id = v_customer;
  if (select notif_digest_push from public.users where id = v_customer)
      or exists (select 1 from private.notification_digest_state where user_id = v_customer)
      or public.claim_recent_notification_digest() is not null
      or exists (select 1 from private.notification_digest_state where user_id = v_customer) then
    raise exception 'Finalized deletion must clear and keep digest state disabled';
  end if;
  raise exception using message = 'Rollback successful fixture', errcode = 'P0501';
exception when sqlstate 'P0501' then
  null;
end;
$$;

select 'transactional receipts, reschedule, digest cooldown, failed push recovery and account deletion passed' as result;
rollback;
