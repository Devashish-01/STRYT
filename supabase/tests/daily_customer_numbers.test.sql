-- Behaviour test for 20261209010000_daily_customer_numbers.sql. Run AFTER the migration is applied.
-- Runs entirely inside one transaction that ends in an error, so nothing is saved.
-- Passing looks like:  ERROR: ALL_DAILY_NUMBER_CHECKS_PASSED
create or replace function pg_temp.as_user(p_uid text) returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_uid, true);
end $f$;

create or replace function pg_temp.chk(p_ok boolean, p_msg text) returns void language plpgsql as $f$
begin
  if p_ok is not true then raise exception 'CHECK FAILED: %', p_msg; end if;
end $f$;

create or replace function pg_temp.err(p_sql text) returns text language plpgsql as $f$
begin
  execute p_sql;
  return null;
exception when others then
  return sqlerrm;
end $f$;

do $test$
declare
  v_biz text;
  v_owner text; v_cust text; v_other text;
  -- A day far enough out that no real order sits on it; noon IST so it cannot straddle midnight.
  v_when timestamptz := (date_trunc('day', now() at time zone 'Asia/Kolkata') + interval '40 days 12 hours') at time zone 'Asia/Kolkata';
  v_day date;
  v_a1 text; v_a2 text; v_b1 text; v_w1 text; v_next text; v_q text;
  n_a1 int; n_a2 int; n_b1 int; n_w1 int; n_next int; n_q int;
  v_code text; v_e text; v_cnt int;
begin
  -- Works on any database: an active shop that takes bookings and queue tokens (or has not
  -- configured seller features, which allows everything), its owner, and two other accounts.
  select b.id, b.owner_user_id into v_biz, v_owner
    from public.businesses b
   where b.status = 'ACTIVE' and b.owner_user_id is not null
     and (not coalesce(b.features_configured, false) or b.enabled_features @> array['bookings', 'queue'])
   order by b.created_at limit 1;
  select id::text into v_cust  from public.users where id::text <> v_owner order by created_at limit 1;
  select id::text into v_other from public.users where id::text not in (v_owner, v_cust) order by created_at limit 1;
  perform pg_temp.chk(v_biz is not null and v_cust is not null and v_other is not null, 'a shop and two customer accounts exist');
  v_day := public.stryt_business_date(v_when);

  -- Cancelled rows: they skip slot capacity and the daily booking limit, which are not under test.
  insert into public.appointments (target_type, target_id, target_owner_user_id, customer_user_id, scheduled_for, status)
  values ('BUSINESS', v_biz, v_owner, v_cust, v_when, 'CANCELLED') returning id, day_no into v_a1, n_a1;
  insert into public.appointments (target_type, target_id, target_owner_user_id, customer_user_id, scheduled_for, status)
  values ('BUSINESS', v_biz, v_owner, v_cust, v_when + interval '1 hour', 'CANCELLED') returning id, day_no into v_a2, n_a2;
  insert into public.appointments (target_type, target_id, target_owner_user_id, customer_user_id, scheduled_for, status)
  values ('BUSINESS', v_biz, v_owner, v_other, v_when, 'CANCELLED') returning id, day_no into v_b1, n_b1;
  -- A walk-in the shop records is stored under the shop user's id: it must not share a number.
  insert into public.appointments (target_type, target_id, target_owner_user_id, customer_user_id, scheduled_for, status, is_walk_in)
  values ('BUSINESS', v_biz, v_owner, v_owner, v_when, 'CANCELLED', true) returning id, day_no into v_w1, n_w1;

  perform pg_temp.chk(n_a1 is not null and n_a1 >= 1, 'a number was assigned');
  perform pg_temp.chk(n_a2 = n_a1, 'the same customer keeps one number all day');
  perform pg_temp.chk(n_b1 = n_a1 + 1, 'the next customer gets the next number');
  perform pg_temp.chk(n_w1 = n_b1 + 1, 'a walk-in gets its own number');
  perform pg_temp.chk((select day_seq from public.appointments where id = v_a2) = 2, 'second order of the day is counted as #2');
  perform pg_temp.chk((select business_date from public.appointments where id = v_a1) = v_day, 'business date is the India-time day');

  select order_code into v_code from public.appointments where id = v_a1;
  perform pg_temp.chk(v_code ~ '^ST-[0-9A-HJKMNP-TV-Z]{6}$', 'order code format (' || coalesce(v_code, 'null') || ')');
  select count(distinct order_code) into v_cnt from public.appointments where id in (v_a1, v_a2, v_b1, v_w1);
  perform pg_temp.chk(v_cnt = 4, 'every order has its own permanent code');

  -- The next day starts again at 1 (for a shop with nothing booked that day).
  insert into public.appointments (target_type, target_id, target_owner_user_id, customer_user_id, scheduled_for, status)
  values ('BUSINESS', v_biz, v_owner, v_cust, v_when + interval '1 day', 'CANCELLED') returning id, day_no into v_next, n_next;
  perform pg_temp.chk(n_next = 1 or exists (select 1 from public.appointments where target_id = v_biz and business_date = v_day + 1 and id <> v_next),
    'a new day starts again from #1');

  -- Clients supply their own numbers: ignored.
  insert into public.appointments (target_type, target_id, target_owner_user_id, customer_user_id, scheduled_for, status, day_no, order_code)
  values ('BUSINESS', v_biz, v_owner, v_cust, v_when + interval '2 hours', 'CANCELLED', 999, 'ST-HACKED') returning day_no, order_code into n_q, v_code;
  perform pg_temp.chk(n_q = n_a1 and v_code <> 'ST-HACKED', 'insert-time numbers come from the database, not the client');

  -- The shop cannot rewrite a number or code from the app.
  execute 'set local role authenticated';
  perform pg_temp.as_user(v_owner);
  v_e := pg_temp.err(format('update public.appointments set day_no = 1 where id = %L', v_b1));
  perform pg_temp.chk(v_e = 'ORDER_NUMBER_IMMUTABLE', 'day_no is read-only (' || coalesce(v_e, 'it worked') || ')');
  v_e := pg_temp.err(format('update public.appointments set order_code = ''ST-000000'' where id = %L', v_b1));
  perform pg_temp.chk(v_e = 'ORDER_NUMBER_IMMUTABLE', 'order_code is read-only (' || coalesce(v_e, 'it worked') || ')');

  -- The pay screen's number equals the number the customer's order then gets today.
  perform pg_temp.as_user(v_cust);
  n_q := public.my_day_no_at(v_biz);
  perform pg_temp.chk(n_q = public.my_day_no_at(v_biz), 'my_day_no_at is stable within the day');
  v_e := pg_temp.err('select public.my_day_no_at(''no-such-listing'')');
  perform pg_temp.chk(v_e = 'TARGET_NOT_FOUND', 'my_day_no_at refuses unknown listings (' || coalesce(v_e, 'it worked') || ')');
  v_e := pg_temp.err('select count(*) from public.daily_customer_numbers');
  perform pg_temp.chk(v_e is not null, 'the number table is not readable from the app');
  execute 'reset role';

  -- Queue tokens share the customer's number for the day.
  insert into public.queue_settings (business_id, is_open) values (v_biz, true)
    on conflict (business_id) do update set is_open = true;
  insert into public.queue_tokens (business_id, customer_user_id, customer_name) values (v_biz, v_cust, 'Test')
    returning id, day_no into v_q, n_q;
  perform pg_temp.chk(n_q = public.assign_daily_customer_number(v_biz, public.stryt_business_date(now()), v_cust),
    'a queue token gets the customer''s number for today');

  raise exception 'ALL_DAILY_NUMBER_CHECKS_PASSED';
end $test$;
