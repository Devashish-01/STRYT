-- Behaviour test for 20261214160000_client_write_guards.sql. Run AFTER the migration.
-- Runs entirely inside one transaction that ends in an error, so nothing is saved (queued pushes roll back too).
-- Passing looks like:  ERROR: ALL_CLIENT_WRITE_CHECKS_PASSED
create or replace function pg_temp.as_user(p_uid text) returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_uid, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
end $f$;

-- Back to the server: the claims would otherwise stay on whoever acted last.
create or replace function pg_temp.as_server() returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', '', true);
end $f$;

create or replace function pg_temp.chk(p_ok boolean, p_msg text) returns void language plpgsql as $f$
begin
  if p_ok is not true then raise exception 'CHECK FAILED: %', p_msg; end if;
end $f$;

create or replace function pg_temp.refused(p_sql text) returns boolean language plpgsql as $f$
begin
  execute p_sql;
  return false;
exception when insufficient_privilege or unique_violation then
  return true;
end $f$;

create or replace function pg_temp.refused_or_self_vouch(p_sql text) returns boolean language plpgsql as $f$
begin
  execute p_sql;
  return false;
exception
  when insufficient_privilege then return true;
  when raise_exception then return sqlerrm = 'CANNOT_VOUCH_FOR_SELF';
end $f$;

do $$
declare
  s text := substr(md5(random()::text), 1, 8);
  a text; b text; c text;
  v_biz text; v_token uuid; v_apt text; v_rating text; v_request text; v_job text; v_society uuid; v_provider text;
begin
  a := gen_random_uuid()::text; b := gen_random_uuid()::text; c := gen_random_uuid()::text;
  insert into public.users (id, name, alias, show_name_publicly, customer_enabled, lat, lng) values
    (a, 'Asha Rao', 'asha_' || s, false, true, 0.51, -31.51),
    (b, 'Bela Shah', 'bela_' || s, false, true, 0.51, -31.51),
    (c, 'Chetan Jain', 'chetan_' || s, false, true, 0.51, -31.51);
  insert into public.businesses (name, owner_user_id, status, package_key, features_configured, enabled_features)
    values ('Bela Salon ' || s, b, 'ACTIVE', 'salon', true, array['queue', 'bookings', 'payments']) returning id into v_biz;
  insert into public.queue_settings (business_id, is_open) values (v_biz, true);

  -- ── Orders ──
  perform pg_temp.chk(not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'appointments'
    and policyname = 'appt_insert'), 'direct order insert policy is gone');
  perform pg_temp.as_user(a);
  set local role authenticated;
  perform pg_temp.chk(pg_temp.refused(format(
    'insert into public.appointments (target_type, target_id, target_owner_user_id, customer_user_id, scheduled_for, status, payment_status)
     values (''BUSINESS'', %L, %L, %L, now() + interval ''1 day'', ''COMPLETED'', ''PAID'')', v_biz, b, a)),
    'a customer cannot insert an order');
  reset role;
  perform pg_temp.as_server();

  insert into public.appointments (target_type, target_id, target_owner_user_id, customer_user_id, scheduled_for, status)
    values ('BUSINESS', v_biz, b, a, now() + interval '2 days', 'PENDING') returning id into v_apt;
  perform pg_temp.as_user(b);
  set local role authenticated;
  perform pg_temp.chk(pg_temp.refused(format('update public.appointments set cash_outstanding_amount = 500 where id = %L', v_apt)),
    'the shop cannot invent money owed');
  perform pg_temp.chk(pg_temp.refused(format('update public.appointments set customer_user_id = %L where id = %L', c, v_apt)),
    'the shop cannot move an order to someone else');
  update public.appointments set response_note = 'See you then' where id = v_apt;
  reset role;
  perform pg_temp.as_server();
  perform pg_temp.chk((select response_note from public.appointments where id = v_apt) = 'See you then', 'a note can still be written');

  -- ── Places in line ──
  perform pg_temp.as_user(a);
  set local role authenticated;
  insert into public.queue_tokens (business_id, customer_user_id, customer_name, status, payment_status, payment_amount, created_at)
    values (v_biz, a, 'asha_' || s, 'SERVED', 'PAID', 9999, now() - interval '2 days') returning id into v_token;
  update public.queue_tokens set created_at = now() - interval '3 days' where id = v_token;
  reset role;
  perform pg_temp.as_server();
  perform pg_temp.chk((select status = 'WAITING' and payment_status = 'UNPAID' and payment_amount is null
      and created_at > now() - interval '1 minute' from public.queue_tokens where id = v_token),
    'a join starts waiting, unpaid and now');

  -- ── Reviews ──
  perform pg_temp.as_user(b);
  set local role authenticated;
  perform pg_temp.chk(pg_temp.refused(format(
    'insert into public.ratings (rater_user_id, ratee_type, ratee_id, rating) values (%L, ''BUSINESS'', %L, 5)', b, v_biz)),
    'no reviews of your own shop');
  reset role;
  perform pg_temp.as_server();

  perform pg_temp.as_user(a);
  set local role authenticated;
  insert into public.ratings (rater_user_id, ratee_type, ratee_id, rating, is_verified_booking)
    values (a, 'BUSINESS', v_biz, 4, true) returning id into v_rating;
  perform pg_temp.chk(not (select is_verified_booking from public.ratings where id = v_rating), 'no visit, no verified mark');
  perform pg_temp.chk(pg_temp.refused(format(
    'insert into public.ratings (rater_user_id, ratee_type, ratee_id, rating) values (%L, ''BUSINESS'', %L, 5)', a, v_biz)),
    'one review per shop');
  perform pg_temp.chk(pg_temp.refused(format('update public.ratings set owner_reply = ''We agree'' where id = %L', v_rating)),
    'the writer cannot add an owner reply');
  perform pg_temp.chk(pg_temp.refused(format('update public.ratings set ratee_id = ''x'' where id = %L', v_rating)),
    'a review cannot move');
  perform pg_temp.chk(pg_temp.refused(format(
    'insert into public.ratings (rater_user_id, ratee_type, ratee_id, rating) values (%L, ''USER'', %L, 1)', a, c)),
    'a person cannot be rated without a job');
  reset role;
  perform pg_temp.as_server();

  insert into public.appointments (target_type, target_id, target_owner_user_id, customer_user_id, scheduled_for, status)
    values ('BUSINESS', v_biz, b, a, now() - interval '1 day', 'COMPLETED');
  perform pg_temp.as_user(a);
  set local role authenticated;
  update public.ratings set rating = 5, comment = 'Good cut' where id = v_rating;
  reset role;
  perform pg_temp.as_server();
  perform pg_temp.chk((select is_verified_booking from public.ratings where id = v_rating), 'a completed visit verifies');
  perform pg_temp.chk((select rating_count = 1 and rating_avg = 5 from public.businesses where id = v_biz), 'totals follow the reviews');

  insert into public.agreements (requester_user_id, responder_user_id, agreed_price, status, responder_type, responder_entity_id)
    values (c, b, 500, 'COMPLETED', 'business', v_biz) returning id into v_job;
  perform pg_temp.as_user(c);
  set local role authenticated;
  perform pg_temp.chk(pg_temp.refused(format(
    'insert into public.ratings (rater_user_id, ratee_type, ratee_id, rating, agreement_id) values (%L, ''USER'', %L, 1, %L)', c, a, v_job)),
    'a job review only rates the other side');
  insert into public.ratings (rater_user_id, ratee_type, ratee_id, rating, agreement_id) values (c, 'BUSINESS', v_biz, 5, v_job);
  reset role;
  perform pg_temp.as_server();
  perform pg_temp.as_user(b);
  set local role authenticated;
  insert into public.ratings (rater_user_id, ratee_type, ratee_id, rating, agreement_id) values (b, 'USER', c, 5, v_job);
  reset role;
  perform pg_temp.as_server();

  -- ── Numbers the server keeps ──
  perform pg_temp.as_user(b);
  set local role authenticated;
  update public.businesses set rating_avg = 5, rating_count = 999, view_count = 5000, is_boosted = true,
    is_featured = true, lead_credits = 100, pro_until = now() + interval '1 year', description = 'New paint' where id = v_biz;
  perform pg_temp.chk(pg_temp.refused(format(
    'insert into public.boosts (target_type, target_id, boost_type) values (''business'', %L, ''FEATURED'')', v_biz)),
    'no free boosts');
  reset role;
  perform pg_temp.as_server();
  perform pg_temp.chk((select rating_count = 2 and view_count = 0 and not is_boosted and not is_featured
      and lead_credits = 0 and pro_until is null and description = 'New paint' from public.businesses where id = v_biz),
    'owner edits keep the server numbers');

  perform pg_temp.as_user(a);
  set local role authenticated;
  update public.users set rating_avg = 5, rating_count = 1000, city = 'Indore' where id = a;
  insert into public.requests (requester_user_id, title, is_boosted, me_too_count, view_count)
    values (a, 'Tap repair ' || s, true, 50, 99) returning id into v_request;
  reset role;
  perform pg_temp.as_server();
  perform pg_temp.chk((select coalesce(rating_count, 0) = 0 and coalesce(rating_avg, 0) = 0 and city = 'Indore'
      from public.users where id = a), 'nobody sets their own rating');
  perform pg_temp.chk((select not is_boosted and me_too_count = 0 and view_count = 0 from public.requests where id = v_request),
    'a new request starts at zero');

  -- ── Rewards, societies, vouching ──
  insert into public.societies (name, admin_user_id) values ('Green Park ' || s, b) returning id into v_society;
  insert into public.providers (user_id, display_name, status) values (b, 'Bela Repairs ' || s, 'ACTIVE') returning id into v_provider;
  perform pg_temp.as_user(a);
  set local role authenticated;
  perform pg_temp.chk(pg_temp.refused(format(
    'insert into public.society_members (society_id, user_id, role, approved) values (%L, %L, ''ADMIN'', true)', v_society, a)),
    'nobody approves themselves into a society');
  perform pg_temp.chk(pg_temp.refused(format(
    'insert into public.leaderboard_points (user_id, points) values (%L, 100000)', a)), 'no self-awarded points');
  insert into public.vouches (from_user_id, provider_id) values (a, v_provider);
  reset role;
  perform pg_temp.as_server();
  perform pg_temp.as_user(b);
  set local role authenticated;
  perform pg_temp.chk((select pg_temp.refused_or_self_vouch(format(
    'insert into public.vouches (from_user_id, provider_id) values (%L, %L)', b, v_provider))), 'no vouching for yourself');
  reset role;
  perform pg_temp.as_server();

  -- The server itself still changes these.
  update public.businesses set is_featured = true where id = v_biz;
  perform pg_temp.chk((select is_featured from public.businesses where id = v_biz), 'server changes still apply');

  raise exception 'ALL_CLIENT_WRITE_CHECKS_PASSED';
end $$;
