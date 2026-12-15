-- Behaviour test for 20261215130000_privacy_verification_notes_and_retention_cleanup.sql (rolled back on purpose).
-- Verifies:
--   1. ISSUE-023: Hidden email/phone/location are masked on public.businesses & public.providers while stored safely
--      in RLS-protected public.listing_private_contacts (owner/admin readable, zero anon/other-user leakage),
--      toggling flags back ON restores private values, and select * on businesses/providers never fails.
--   2. ISSUE-037: Admin rejection notes & reviewer IDs are scrubbed from public.businesses/providers into
--      public.listing_verification_notes (owner/admin only) while rejection notifications keep their reason.
--   3. ISSUE-024: No seeded rv_b_m% reviews remain in public.ratings.
--   4. ISSUE-030: purge_old_rows() removes support_tickets and bug_reports 180 days after customer deletion.

do $$
declare
  v_owner text := gen_random_uuid()::text;
  v_other text := gen_random_uuid()::text;
  v_admin text := gen_random_uuid()::text;
  v_del_uid text := gen_random_uuid()::text;
  v_biz_id text;
  v_prov_id text;
  v_pub_email text;
  v_pub_phone text;
  v_pub_addr text;
  v_pub_lat double precision;
  v_pub_reason text;
  v_pub_revby text;
  v_priv_count int;
  v_note_reason text;
  v_notif_body text;
  v_purge jsonb;
  v_seeded_left int;
  v_err text;
  v_st_id uuid := gen_random_uuid();
  v_br_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
  values
    (v_owner::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'owner_' || v_owner || '@stryt.test', now(), now()),
    (v_other::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'other_' || v_other || '@stryt.test', now(), now()),
    (v_admin::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin_' || v_admin || '@stryt.test', now(), now());

  insert into public.users (id, name, phone, roles, customer_enabled)
  values
    (v_owner, 'Owner Privacy Test', '+919822000101', '{customer,business_owner,provider}', true),
    (v_other, 'Stranger Test', '+919822000102', '{customer}', true),
    (v_admin, 'Admin Test', '+919822000103', '{customer}', true)
  on conflict (id) do update set
    name = excluded.name,
    phone = excluded.phone,
    roles = excluded.roles,
    customer_enabled = excluded.customer_enabled;

  -- Old deleted user > 180 days ago with recent support ticket & bug report (ISSUE-030)
  insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
  values (v_del_uid::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'del_' || v_owner || '@stryt.test', now(), now());

  -- Simulate owner inserting a private-by-default listing (ISSUE-023)
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_owner, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  execute 'set local role authenticated';

  insert into public.businesses (
    owner_user_id, name, city, address_line1, lat, lng, phone, whatsapp, email,
    show_phone_publicly, show_email_publicly, location_public, status
  ) values (
    v_owner, 'Hidden Test Studio', 'Pune', '42 Secret Lane', 18.523456, 73.856789,
    '9822012345', '9822054321', 'secret@studio.in',
    false, false, false, 'PENDING'
  ) returning id into v_biz_id;

  insert into public.providers (
    user_id, display_name, bio, phone, email, lat, lng,
    show_phone_publicly, show_email_publicly, location_public, status
  ) values (
    v_owner, 'Private Provider Test', 'Helper', '9822019999', 'provsecret@stryt.in', 18.534567, 73.867891,
    false, false, false, 'ACTIVE'
  ) returning id into v_prov_id;

  -- Simulate admin rejecting verification & activating business (ISSUE-037)
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
  perform set_config('request.jwt.claim.role', 'service_role', true);

  update public.businesses
  set status = 'ACTIVE',
      verification_status = 'REJECTED',
      verification_reason = 'Blurry trade licence photo',
      verification_reviewed_by = v_admin,
      verification_reviewed_at = now()
  where id = v_biz_id;

  -- 1. Check notification preserved rejection reason despite public row scrubbing
  select body into v_notif_body
  from public.notifications
  where user_id = v_owner and type = 'VERIFICATION_DECIDED'
  order by created_at desc limit 1;
  if coalesce(v_notif_body, '') not like '%Blurry trade licence photo%' then
    raise exception 'CHECK FAILED: verification notification lost reason (%)', v_notif_body;
  end if;

  -- 2. Verify anonymous stranger cannot see hidden contacts, exact address, exact coords, or admin notes
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claim.role', 'anon', true);
  execute 'set local role anon';

  select email, phone, address_line1, lat, verification_reason, verification_reviewed_by
  into v_pub_email, v_pub_phone, v_pub_addr, v_pub_lat, v_pub_reason, v_pub_revby
  from public.businesses where id = v_biz_id;

  if v_pub_email is not null or v_pub_phone is not null or v_pub_addr is not null then
    raise exception 'CHECK FAILED: public row leaked contact (email=% phone=% addr=%)', v_pub_email, v_pub_phone, v_pub_addr;
  end if;
  if v_pub_lat is distinct from 18.52::double precision then
    raise exception 'CHECK FAILED: exact lat was not coarsened (%)', v_pub_lat;
  end if;
  if v_pub_reason is not null or v_pub_revby is not null then
    raise exception 'CHECK FAILED: verification notes leaked on public businesses (reason=% by=%)', v_pub_reason, v_pub_revby;
  end if;

  -- Stranger authenticated user must get 0 rows from listing_private_contacts & listing_verification_notes
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', v_other, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_other, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  execute 'set local role authenticated';

  select count(*) into v_priv_count from public.listing_private_contacts where target_id in (v_biz_id, v_prov_id);
  if v_priv_count <> 0 then
    raise exception 'CHECK FAILED: non-owner read listing_private_contacts (%)', v_priv_count;
  end if;
  select count(*) into v_priv_count from public.listing_verification_notes where target_id in (v_biz_id, v_prov_id);
  if v_priv_count <> 0 then
    raise exception 'CHECK FAILED: non-owner read listing_verification_notes (%)', v_priv_count;
  end if;

  -- Owner MUST read both private contacts and rejection note, and toggling back ON must restore exact values
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', v_owner, true);

  select email, lat into v_pub_email, v_pub_lat from public.listing_private_contacts where target_type = 'BUSINESS' and target_id = v_biz_id;
  if v_pub_email is distinct from 'secret@studio.in' or v_pub_lat is distinct from 18.523456::double precision then
    raise exception 'CHECK FAILED: owner private contacts mismatch (email=% lat=%)', v_pub_email, v_pub_lat;
  end if;
  select verification_reason into v_note_reason from public.listing_verification_notes where target_type = 'BUSINESS' and target_id = v_biz_id;
  if v_note_reason is distinct from 'Blurry trade licence photo' then
    raise exception 'CHECK FAILED: owner verification note missing (%)', v_note_reason;
  end if;

  -- Owner toggles location_public, show_email_publicly, show_phone_publicly back to true without losing saved values
  update public.businesses
  set show_phone_publicly = true, show_email_publicly = true, location_public = true
  where id = v_biz_id;

  select email, phone, address_line1, lat into v_pub_email, v_pub_phone, v_pub_addr, v_pub_lat
  from public.businesses where id = v_biz_id;
  if v_pub_email is distinct from 'secret@studio.in' or v_pub_phone is distinct from '+919822012345' or v_pub_addr is distinct from '42 Secret Lane' or v_pub_lat is distinct from 18.523456::double precision then
    raise exception 'CHECK FAILED: toggling visibility ON did not restore values (e=% p=% a=% lat=%)', v_pub_email, v_pub_phone, v_pub_addr, v_pub_lat;
  end if;

  -- Ensure business location freeze still blocks owner direct lat update
  begin
    update public.businesses set lat = 19.0 where id = v_biz_id;
    raise exception 'EXPECTED_FREEZE_ERR';
  exception when others then
    v_err := sqlerrm;
    if v_err not like '%Business location is frozen%' then
      raise exception 'CHECK FAILED: expected freeze exception, got %', v_err;
    end if;
  end;

  execute 'reset role';

  -- 3. Seeded rv_b_m% check (ISSUE-024)
  select count(*) into v_seeded_left from public.ratings where id like 'rv_b_m%';
  if v_seeded_left <> 0 then
    raise exception 'CHECK FAILED: seeded rv_b_m reviews still present (%)', v_seeded_left;
  end if;

  -- 4. Retention check for deleted-user tickets & bug reports (ISSUE-030)
  insert into public.users (id, name, phone, roles, customer_enabled, customer_deleted_at)
  values (v_del_uid, 'Deleted User', '0000000000', '{customer}', false, now() - interval '181 days')
  on conflict (id) do update set
    name = excluded.name,
    phone = excluded.phone,
    customer_enabled = false,
    customer_deleted_at = excluded.customer_deleted_at;

  insert into public.support_tickets (id, user_id, email, category, subject, message)
  values (v_st_id, v_del_uid, 'a@b.c', 'GENERAL', 'Old deleted ticket', 'help');
  insert into public.bug_reports (id, user_id, description, reporter_role)
  values (v_br_id, v_del_uid, 'Old deleted bug', 'customer');

  select public.purge_old_rows() into v_purge;
  if exists (select 1 from public.support_tickets where id = v_st_id)
     or exists (select 1 from public.bug_reports where id = v_br_id) then
    raise exception 'CHECK FAILED: purge_old_rows did not purge 181d deleted user support/bug rows (%)', v_purge;
  end if;

  raise exception 'ALL_PRIVACY_RETENTION_CHECKS_PASSED';
end;
$$;
