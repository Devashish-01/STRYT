-- Behaviour test for 20261214100000_listing_idempotency_and_contact_guard.sql. Run AFTER the migration.
-- Runs entirely inside one transaction that ends in an error, so nothing is saved.
-- Passing looks like:  ERROR: ALL_LISTING_CONTACT_CHECKS_PASSED
create or replace function pg_temp.as_user(p_uid text) returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_uid, true);
end $f$;

create or replace function pg_temp.chk(p_ok boolean, p_msg text) returns void language plpgsql as $f$
begin
  if p_ok is not true then raise exception 'CHECK FAILED: %', p_msg; end if;
end $f$;

-- true when the statement is refused with the expected message
create or replace function pg_temp.refused(p_sql text, p_expected text) returns boolean language plpgsql as $f$
begin
  execute p_sql;
  return false;
exception when others then
  if sqlerrm = p_expected or (p_expected = 'unique_violation' and sqlstate = '23505') then return true; end if;
  raise;
end $f$;

do $test$
declare
  v_owner text := gen_random_uuid()::text;
  v_biz text := 'b_' || replace(gen_random_uuid()::text, '-', '');
  v_biz2 text := 'b_' || replace(gen_random_uuid()::text, '-', '');
  v_biz3 text := 'b_' || replace(gen_random_uuid()::text, '-', '');
  v_legacy text := 'b_' || replace(gen_random_uuid()::text, '-', '');
  v_prov text := 'p_' || replace(gen_random_uuid()::text, '-', '');
  v_submission uuid := gen_random_uuid();
  v_phone text;
  v_whatsapp text;
  r record;
begin
  -- ── normalisation (mirrors src/lib/phone.ts) ─────────────────
  for r in
    select * from (values
      ('98765 01234', '+919876501234'), ('+91 98765-01234', '+919876501234'), ('919876501234', '+919876501234'),
      ('09876501234', '+919876501234'), ('0731 401 2345', '+917314012345'), ('020 2612 3456', '+912026123456'),
      ('9876543210', null), ('9999999999', null), ('9898989898', null), ('9876598765', null),
      ('12345', null), ('+44 7911 123456', null), ('', null), (null, null)
    ) as t(input, expected)
  loop
    perform pg_temp.chk(private.normalize_contact_number(r.input) is not distinct from r.expected,
      format('normalize(%L) = %L, expected %L', r.input, private.normalize_contact_number(r.input), r.expected));
  end loop;

  insert into public.users (id, name, phone, customer_enabled) values (v_owner, 'Contact guard fixture', null, true);
  -- A listing created before the rule, as the service role would: a sample number and no WhatsApp.
  insert into public.businesses (id, name, owner_user_id, status, phone)
  values (v_legacy, 'Legacy fixture shop', v_owner, 'ACTIVE', '9876543210');

  execute 'set local role authenticated';
  perform pg_temp.as_user(v_owner);

  -- ── inserts ──────────────────────────────────────────────────
  perform pg_temp.chk(pg_temp.refused(format(
    'insert into public.businesses (id, name, owner_user_id, status) values (%L, ''No phone'', %L, ''PENDING'')',
    v_biz, v_owner), 'CONTACT_NUMBER_REQUIRED'), 'a business without a number is refused');
  perform pg_temp.chk(pg_temp.refused(format(
    'insert into public.businesses (id, name, owner_user_id, status, phone) values (%L, ''Sample'', %L, ''PENDING'', ''9876543210'')',
    v_biz, v_owner), 'CONTACT_NUMBER_INVALID'), 'a sample number is refused');
  perform pg_temp.chk(pg_temp.refused(format(
    'insert into public.businesses (id, name, owner_user_id, status, phone, whatsapp) values (%L, ''Bad WhatsApp'', %L, ''PENDING'', ''9876501234'', ''12345'')',
    v_biz, v_owner), 'CONTACT_NUMBER_INVALID'), 'an unreachable WhatsApp number is refused');

  insert into public.businesses (id, name, owner_user_id, status, phone, whatsapp, client_submission_id)
  values (v_biz, 'Contact guard shop', v_owner, 'PENDING', '98765 01234', '', v_submission);
  select phone, whatsapp into v_phone, v_whatsapp from public.businesses where id = v_biz;
  perform pg_temp.chk(v_phone = '+919876501234' and v_whatsapp is null, 'stored as +91, blank WhatsApp as null');

  -- ── one listing per registration attempt ─────────────────────
  perform pg_temp.chk(pg_temp.refused(format(
    'insert into public.businesses (id, name, owner_user_id, status, phone, client_submission_id) values (%L, ''Retry'', %L, ''PENDING'', ''9876501234'', %L)',
    v_biz2, v_owner, v_submission), 'unique_violation'), 'a retried attempt cannot create a second business');
  insert into public.businesses (id, name, owner_user_id, status, phone, client_submission_id)
  values (v_biz2, 'Second shop', v_owner, 'PENDING', '9988776655', gen_random_uuid());
  execute 'reset role';
  update public.businesses set status = 'DELETED' where id = v_biz;
  execute 'set local role authenticated';
  perform pg_temp.as_user(v_owner);
  insert into public.businesses (id, name, owner_user_id, status, phone, client_submission_id)
  values (v_biz3, 'After delete', v_owner, 'PENDING', '9876501234', v_submission);

  -- ── updates ──────────────────────────────────────────────────
  update public.businesses set description = 'Unrelated edit', phone = '9876543210' where id = v_legacy;
  update public.businesses set phone = '+91 98765 43210' where id = v_legacy;
  select phone into v_phone from public.businesses where id = v_legacy;
  perform pg_temp.chk(v_phone = '9876543210', 'reformatting a legacy number keeps it and does not block (' || v_phone || ')');
  perform pg_temp.chk(pg_temp.refused(format('update public.businesses set phone = '''' where id = %L', v_legacy),
    'CONTACT_NUMBER_REQUIRED'), 'a number cannot be removed');
  perform pg_temp.chk(pg_temp.refused(format('update public.businesses set phone = ''1234567890'' where id = %L', v_legacy),
    'CONTACT_NUMBER_INVALID'), 'a number cannot be replaced by a sample');
  update public.businesses set phone = '099887 76655', whatsapp = '0731 401 2345' where id = v_legacy;
  select phone, whatsapp into v_phone, v_whatsapp from public.businesses where id = v_legacy;
  perform pg_temp.chk(v_phone = '+919988776655' and v_whatsapp = '+917314012345', 'a new number is stored as +91');
  update public.businesses set whatsapp = '' where id = v_legacy;
  select whatsapp into v_whatsapp from public.businesses where id = v_legacy;
  perform pg_temp.chk(v_whatsapp is null, 'WhatsApp can be removed');

  -- ── providers ────────────────────────────────────────────────
  perform pg_temp.chk(pg_temp.refused(format(
    'insert into public.providers (id, user_id, display_name, status) values (%L, %L, ''No phone'', ''ACTIVE'')',
    v_prov, v_owner), 'CONTACT_NUMBER_REQUIRED'), 'a provider without a number is refused');
  insert into public.providers (id, user_id, display_name, status, phone)
  values (v_prov, v_owner, 'Contact guard provider', 'ACTIVE', '98765-01234');
  select phone into v_phone from public.providers where id = v_prov;
  perform pg_temp.chk(v_phone = '+919876501234', 'provider number stored as +91');
  perform pg_temp.chk(pg_temp.refused(format('update public.providers set phone = ''9999999999'' where id = %L', v_prov),
    'CONTACT_NUMBER_INVALID'), 'a provider cannot switch to a sample number');
  execute 'reset role';

  raise exception 'ALL_LISTING_CONTACT_CHECKS_PASSED';
end $test$;
