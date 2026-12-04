-- Run against the seeded test shop after the release notification migrations.
-- The transaction rolls back the fixture changes and all queued push requests.
begin;

do $$
declare
  v_shop constant text := 'b_deliverytest00000000000000000001';
  v_owner text;
  v_customer text;
  v_staff text;
  v_initial text;
  v_replacement text;
  v_digest jsonb;
  v_last_presented timestamptz;
  v_claim uuid := gen_random_uuid();
  v_token text := 'digest-fixture-' || gen_random_uuid()::text;
begin
  select id::text into v_owner from auth.users where phone = '919111111111';
  select id::text into v_customer from auth.users where phone = '919222222222';
  select id::text into v_staff from auth.users where phone = '919333333333';
  if v_owner is null or v_customer is null or v_staff is null then
    raise exception 'The release test accounts must exist';
  end if;

  delete from public.business_access_sessions where business_id = v_shop and grantee_user_id = v_staff;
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

  update public.users set notif_digest_push = true, notif_quiet_hours = false where id = v_customer;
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
end;
$$;

rollback;
