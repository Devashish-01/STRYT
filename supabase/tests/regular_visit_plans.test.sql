-- Behaviour test for 20261218100000_regular_visit_plans.sql (ISSUE-050). Run on staging after 20261218132000_release_visit_integrity.sql.
-- Everything happens inside one transaction that is rolled back, so nothing is saved.
-- Passing looks like:  ERROR: ALL_REGULAR_VISIT_CHECKS_PASSED
begin;

create or replace function pg_temp.as_user(p_uid text) returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_uid, true);
end $f$;

create or replace function pg_temp.chk(p_ok boolean, p_msg text) returns void language plpgsql as $f$
begin
  if p_ok is not true then raise exception 'CHECK FAILED: %', p_msg; end if;
end $f$;

do $test$
declare
  v_owner constant text := '00000000-0000-0000-0000-000000005001';
  v_cust constant text := '00000000-0000-0000-0000-000000005002';
  v_other constant text := '00000000-0000-0000-0000-000000005003';
  v_prov constant text := 'p_regular_visit_probe';
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_cat text;
  v_plan public.visit_plans;
  v_err text;
  v_n integer;
  v_before integer;
  v_skip text;
  v_paid text;
  v_pending text;
  v_move public.appointments;
  v_moved public.appointments;
begin
  -- Seed a provider, its owner, a customer and a stranger.
  set local role service_role;
  select id into v_cat from public.categories limit 1;
  insert into public.users (id, name, phone) values
    (v_owner, 'Visit Owner', '+919900005001'), (v_cust, 'Visit Customer', '+919900005002'), (v_other, 'Visit Other', '+919900005003')
  on conflict (id) do nothing;
  insert into public.providers (id, user_id, display_name, category_id, category_name, phone, status, owner_enabled, is_open_now)
  values (v_prov, v_owner, 'Visit Cook', v_cat, 'Cook', '+919900005001', 'ACTIVE', true, true);
  reset role;

  -- 1. A seller that has not turned regular visits on cannot be asked.
  set local role authenticated; perform pg_temp.as_user(v_cust);
  begin
    perform public.visit_plan_request('PROVIDER', v_prov, array[0,1,2,3,4,5,6], '08:00', v_today + 1);
    v_err := null;
  exception when others then v_err := sqlerrm; end;
  perform pg_temp.chk(v_err = 'REGULAR_VISITS_OFF', 'request refused while regular visits are off (' || coalesce(v_err, 'no error') || ')');

  -- 2. Only the owner can turn them on.
  begin
    perform public.visit_plan_settings_save('PROVIDER', v_prov, true, null);
    v_err := null;
  exception when others then v_err := sqlerrm; end;
  perform pg_temp.chk(v_err = 'NOT_ALLOWED', 'a customer cannot change the seller''s settings');
  perform pg_temp.as_user(v_owner);
  perform public.visit_plan_settings_save('PROVIDER', v_prov, true, 'Monthly plans welcome');

  -- 3. The owner cannot ask its own listing; the customer can.
  begin
    perform public.visit_plan_request('PROVIDER', v_prov, array[1], '08:00', v_today + 1);
    v_err := null;
  exception when others then v_err := sqlerrm; end;
  perform pg_temp.chk(v_err = 'OWN_LISTING', 'the owner cannot request its own listing');

  perform pg_temp.as_user(v_cust);
  v_plan := public.visit_plan_request('PROVIDER', v_prov, array[0,1,2,3,4,5,6,6], '08:00', v_today + 1, null, null, 'Lunch and dinner');
  perform pg_temp.chk(v_plan.status = 'PENDING' and v_plan.weekdays = array[0,1,2,3,4,5,6]::smallint[],
    'the plan starts PENDING with de-duplicated days');
  begin
    perform public.visit_plan_request('PROVIDER', v_prov, array[1], '09:00', v_today + 2);
    v_err := null;
  exception when others then v_err := sqlerrm; end;
  perform pg_temp.chk(v_err = 'PLAN_EXISTS', 'one open plan per seller');
  reset role;
  perform pg_temp.chk((select count(*) from public.notifications where user_id = v_owner
    and metadata->>'visitPlanId' = v_plan.id and title = 'New regular visit request') = 1, 'the seller hears about the request once');

  -- 4. A stranger can neither see nor answer the plan.
  set local role authenticated; perform pg_temp.as_user(v_other);
  perform pg_temp.chk((select count(*) from public.visit_plans) = 0, 'a stranger sees no plans');
  begin
    perform public.visit_plan_respond(v_plan.id, true, 300);
    v_err := null;
  exception when others then v_err := sqlerrm; end;
  perform pg_temp.chk(v_err = 'NOT_ALLOWED', 'a stranger cannot accept the plan');
  perform pg_temp.as_user(v_cust);
  perform pg_temp.chk((select count(*) from public.visit_plans) = 1, 'the customer sees the plan');

  -- 5. The owner accepts at ₹300 a visit: 6 visits are booked (tomorrow to day 6), already confirmed.
  perform pg_temp.as_user(v_owner);
  perform pg_temp.chk((select count(*) from public.visit_plans) = 1, 'the owner sees the plan');
  v_plan := public.visit_plan_respond(v_plan.id, true, 300, null);
  reset role;
  perform pg_temp.chk(v_plan.status = 'ACTIVE', 'accepted plan is ACTIVE');
  select count(*) into v_n from public.appointments
   where visit_plan_id = v_plan.id and status = 'ACCEPTED' and package_price = 300 and time_label = '8:00 AM';
  perform pg_temp.chk(v_n = 6, 'six confirmed visits at 8:00 AM, ₹300 each (got ' || v_n || ')');
  perform pg_temp.chk((select bool_and(date_label = to_char((scheduled_for at time zone 'Asia/Kolkata')::date, 'Dy, Mon FMDD')
      and (scheduled_for at time zone 'Asia/Kolkata')::time = '08:00')
    from public.appointments where visit_plan_id = v_plan.id), 'visits are at 8:00 India time with the app''s date label');
  perform pg_temp.chk((select count(*) from public.notifications n
    where n.metadata->>'appointmentId' in (select id from public.appointments where visit_plan_id = v_plan.id)) = 0,
    'no per-visit "new booking" or "confirmed" messages');
  perform pg_temp.chk((select count(*) from public.notifications where user_id = v_cust
    and metadata->>'visitPlanId' = v_plan.id and title = 'Regular visits confirmed') = 1, 'the customer gets one confirmation');

  -- Another package cannot book the same person at the same time.
  begin
    insert into public.appointments (target_type, target_id, target_owner_user_id, customer_user_id,
                                    scheduled_for, time_label, date_label, package_id, status)
      select target_type, target_id, target_owner_user_id, v_other, scheduled_for, time_label, date_label,
             'other_package', 'ACCEPTED' from public.appointments where visit_plan_id = v_plan.id limit 1;
    raise exception 'Cross-service provider overbooking allowed';
  exception when raise_exception then
    if sqlerrm <> 'SLOT_FULL' then raise; end if;
  end;

  -- 6. Skipping one visit is the normal cancel and tells the seller; the daily job does not bring it back.
  select id into v_skip from public.appointments where visit_plan_id = v_plan.id order by scheduled_for limit 1;
  set local role authenticated; perform pg_temp.as_user(v_cust);
  perform public.appointment_transition(v_skip, 'CANCELLED', 'Not needed tomorrow');
  reset role;
  perform pg_temp.chk((select count(*) from public.notifications where user_id = v_owner
    and metadata->>'appointmentId' = v_skip) >= 1, 'the seller is told about a skipped visit');
  perform private.visit_plan_generate(v_plan.id, 7);
  perform pg_temp.chk((select count(*) from public.appointments where visit_plan_id = v_plan.id
    and status = 'ACCEPTED') = 5, 'the skipped visit is not re-created');

  -- 7. Pausing cancels the future visits with one message, not one per visit.
  -- Every row in this transaction shares one created_at, so count messages before and after instead.
  select count(*) into v_before from public.notifications where user_id in (v_owner, v_cust);
  set local role authenticated; perform pg_temp.as_user(v_cust);
  v_plan := public.visit_plan_set_status(v_plan.id, 'PAUSE', 'Travelling');
  reset role;
  perform pg_temp.chk(v_plan.status = 'PAUSED' and v_plan.paused_by = 'CUSTOMER', 'customer paused the plan');
  perform pg_temp.chk((select count(*) from public.appointments where visit_plan_id = v_plan.id
    and status = 'ACCEPTED') = 0, 'pausing cancels every future visit');
  perform pg_temp.chk((select count(*) from public.notifications where user_id in (v_owner, v_cust)) - v_before = 1,
    'pausing sends exactly one message (to the seller)');

  -- 8. Only the side that paused can resume; resuming books the visits again.
  set local role authenticated; perform pg_temp.as_user(v_owner);
  begin
    perform public.visit_plan_set_status(v_plan.id, 'RESUME');
    v_err := null;
  exception when others then v_err := sqlerrm; end;
  perform pg_temp.chk(v_err = 'INVALID_TRANSITION', 'the seller cannot resume a customer''s pause');
  perform pg_temp.as_user(v_cust);
  v_plan := public.visit_plan_set_status(v_plan.id, 'RESUME');
  reset role;
  perform pg_temp.chk(v_plan.status = 'ACTIVE' and (select count(*) from public.appointments
    where visit_plan_id = v_plan.id and status = 'ACCEPTED') = 5, 'resuming restores only unskipped visits');
  perform pg_temp.chk((select count(*) from public.appointments where visit_plan_id = v_plan.id) = 6,
    'the original rows are restored, including the decision to skip');

  -- 9. A blocked date is enforced on the server (bug fix) and the visit is skipped with a message.
  insert into public.blocked_slots (target_type, target_id, target_owner_user_id, date, recurring, reason)
  values ('PROVIDER', v_prov, v_owner, v_today + 3, false, 'Holiday');
  set local role authenticated; perform pg_temp.as_user(v_cust);
  v_plan := public.visit_plan_update(v_plan.id, array[0,1,2,3,4,5,6], '08:00', null, 'Lunch and dinner');
  perform pg_temp.chk(v_plan.status = 'PENDING', 'a change goes back to the seller');
  perform pg_temp.as_user(v_owner);
  v_plan := public.visit_plan_respond(v_plan.id, true, 300, null);
  reset role;
  perform pg_temp.chk((select count(*) from public.appointments where visit_plan_id = v_plan.id and status = 'ACCEPTED'
    and (scheduled_for at time zone 'Asia/Kolkata')::date = v_today + 3) = 0, 'no visit on the blocked date');
  perform pg_temp.chk((select count(*) from public.appointments where visit_plan_id = v_plan.id and status = 'ACCEPTED') = 4,
    'four visits remain after one manual skip and one blocked date');
  perform pg_temp.chk((select count(*) from public.notifications where user_id = v_cust
    and metadata->>'visitPlanId' = v_plan.id and title = 'Visit not booked') = 1, 'the customer hears about the blocked day');

  -- 9b. A move belongs to the plan. Pause and resume preserve the move and both kinds of payment.
  select * into v_move from public.appointments where visit_plan_id = v_plan.id and status = 'ACCEPTED'
    order by scheduled_for desc limit 1;
  set local role authenticated; perform pg_temp.as_user(v_cust);
  v_moved := public.reschedule_appointment(v_move.id, v_move.scheduled_for + interval '1 hour', v_move.date_label, '9:00 AM');
  reset role;
  perform pg_temp.chk(v_moved.visit_plan_id = v_plan.id, 'reschedule preserves plan identity');
  select id into v_paid from public.appointments where visit_plan_id = v_plan.id and status = 'ACCEPTED'
    order by scheduled_for limit 1;
  select id into v_pending from public.appointments where visit_plan_id = v_plan.id and status = 'ACCEPTED'
    and id <> v_paid order by scheduled_for limit 1;
  update public.appointments set payment_status = 'PAID', payment_reference = 'TEST-PAID' where id = v_paid;
  update public.appointments set payment_status = 'PENDING_CONFIRM', payment_reference = 'TEST-CLAIM' where id = v_pending;
  set local role authenticated; perform pg_temp.as_user(v_cust);
  perform public.visit_plan_set_status(v_plan.id, 'PAUSE');
  perform pg_temp.chk((select count(*) from public.appointments where id in (v_paid, v_pending) and status = 'ACCEPTED') = 2,
    'payments keep their bookings during a pause');
  perform pg_temp.chk((select status from public.appointments where id = v_moved.id) = 'CANCELLED', 'moved visit pauses');
  perform public.visit_plan_set_status(v_plan.id, 'RESUME');
  reset role;
  perform pg_temp.chk((select status from public.appointments where id = v_moved.id) = v_moved.status,
    'the moved booking resumes at the new time');
  perform pg_temp.chk(not exists (select 1 from public.appointments where visit_plan_id = v_plan.id
    and scheduled_for = v_move.scheduled_for and status in ('PENDING','ACCEPTED')), 'original slot stays empty');
  perform pg_temp.chk((select count(*) from public.appointments where id in (v_paid, v_pending)
    and payment_reference in ('TEST-PAID', 'TEST-CLAIM') and payment_status in ('PAID','PENDING_CONFIRM')) = 2,
    'both payment records survive');
  perform pg_temp.chk((select count(*) from public.appointments where visit_plan_id = v_plan.id
    and status in ('PENDING','ACCEPTED')) = 4, 'no duplicate unpaid visits');

  -- 10. A reminder goes out about an hour before a visit, once.
  update public.appointments set scheduled_for = now() + interval '40 minutes'
   where id = (select id from public.appointments where visit_plan_id = v_plan.id and status = 'ACCEPTED'
                order by scheduled_for limit 1);
  perform pg_temp.chk(private.visit_plan_send_reminders() = 1, 'one reminder is sent');
  perform pg_temp.chk(private.visit_plan_send_reminders() = 0, 'the reminder is not repeated');

  -- 11. The seller's morning summary counts today's visits.
  perform pg_temp.chk(private.visit_plan_morning_summary() >= 1, 'the seller gets a morning summary');

  -- 12. Cancelling ends the plan and its future visits.
  set local role authenticated; perform pg_temp.as_user(v_owner);
  v_plan := public.visit_plan_set_status(v_plan.id, 'CANCEL', 'Moving away');
  reset role;
  perform pg_temp.chk(v_plan.status = 'CANCELLED' and v_plan.cancelled_by = 'OWNER', 'the seller cancelled the plan');
  perform pg_temp.chk((select count(*) from public.appointments where visit_plan_id = v_plan.id
    and status in ('ACCEPTED','PENDING') and scheduled_for > now() and id not in (v_paid, v_pending)) = 0,
    'end cancels unpaid visits, including the moved one');
  perform pg_temp.chk((select count(*) from public.appointments where id in (v_paid, v_pending)
    and status = 'ACCEPTED') = 2, 'ending the plan preserves payment commitments');

  raise exception 'ALL_REGULAR_VISIT_CHECKS_PASSED';
end $test$;

rollback;
