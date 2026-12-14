-- Behaviour test for 20261214180000. Run AFTER the migration.
-- Runs entirely inside one transaction that ends in an error, so nothing is saved.
-- Passing looks like:  ERROR: ALL_IDENTIFIER_CHECKS_PASSED
do $test$
declare
  s text := substr(md5(random()::text), 1, 8);
  n text := lpad((floor(random() * 1e8))::bigint::text, 8, '0');
  owner_id uuid := gen_random_uuid();
  staff_id uuid := gen_random_uuid();
  impostor_id uuid := gen_random_uuid();
  v_phone text;
  v_biz text;
  v_got text;
  v_ctl_id uuid;
  v_ctl_days int;
  refused boolean := false;
begin
  v_phone := '+9198' || n;
  insert into auth.users (id, aud, role, email, email_confirmed_at, phone, phone_confirmed_at) values
    (owner_id, 'authenticated', 'authenticated', 'owner_' || s || '@example.com', now(), null, null),
    (staff_id, 'authenticated', 'authenticated', 'staff_' || s || '@example.com', now(), ltrim(v_phone, '+'), now()),
    (impostor_id, 'authenticated', 'authenticated', 'impostor_' || s || '@example.com', now(), null, null);
  -- The impostor types the staff member's number and email into their own profile.
  update public.users set phone = v_phone, email = 'staff_' || s || '@example.com', alias = 'imp_' || s where id = impostor_id::text;
  update public.users set alias = 'staff_' || s where id = staff_id::text;
  insert into public.businesses (name, owner_user_id, status, package_key) values ('Lookup Shop ' || s, owner_id::text, 'ACTIVE', 'salon') returning id into v_biz;
  select current_id, duration_days into v_ctl_id, v_ctl_days from stryt_plans.control;
  if v_ctl_id is not null then
    perform set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', owner_id::text, true);
    perform public.seller_select_plan('business', v_biz, 'pro', v_ctl_id, v_ctl_days);
  end if;

  perform set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  set local role authenticated;

  -- By number and by email, only the account that verified them.
  select contact_user_id into v_got from public.emergency_contact_add_by_identifier(v_phone);
  if v_got is distinct from staff_id::text then reset role; raise exception 'FAILED: number picked the wrong account'; end if;
  select contact_user_id into v_got from public.emergency_contact_add_by_identifier('staff_' || s || '@example.com');
  if v_got is distinct from staff_id::text then reset role; raise exception 'FAILED: email picked the wrong account'; end if;
  perform public.grant_team_member_access(v_biz, v_phone, array['queue']);

  -- Part of a number matches nobody.
  begin
    perform public.grant_business_access(v_biz, right(v_phone, 6));
  exception when raise_exception then
    refused := true;
  end;
  reset role;
  if not refused then raise exception 'FAILED: a partial number granted access'; end if;
  if not exists (select 1 from public.business_access_sessions where business_id = v_biz and grantee_user_id = staff_id::text and status = 'ACTIVE') then
    raise exception 'FAILED: the verified number did not get access';
  end if;
  if exists (select 1 from public.business_access_sessions where business_id = v_biz and grantee_user_id = impostor_id::text) then
    raise exception 'FAILED: the impostor got access';
  end if;

  -- A blocked person cannot be added.
  insert into public.user_blocks (blocker_user_id, blocked_user_id) values (impostor_id::text, owner_id::text);
  refused := false;
  set local role authenticated;
  begin
    perform public.emergency_contact_add_by_identifier('imp_' || s);
  exception when raise_exception then
    refused := true;
  end;
  reset role;
  if not refused then raise exception 'FAILED: a blocked person was added'; end if;

  raise exception 'ALL_IDENTIFIER_CHECKS_PASSED';
end $test$;
