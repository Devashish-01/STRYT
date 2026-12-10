-- Behaviour test for 20261210020000_account_suspension.sql. Run AFTER the migration.
-- Runs entirely inside one transaction that ends in an error, so nothing is saved.
-- Passing looks like:  ERROR: ALL_ACCOUNT_SUSPENSION_CHECKS_PASSED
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
  v_admin text; v_other_admin text; v_target text; v_bystander text; v_e text; v_n int;
begin
  select id into v_admin from public.users where 'admin' = any(roles) order by created_at limit 1;
  select id into v_other_admin from public.users where 'admin' = any(roles) and id <> v_admin order by created_at limit 1;
  select u.id into v_target from public.users u join auth.users a on a.id::text = u.id
   where not (u.roles && array['admin', 'super_admin']::text[]) and a.banned_until is null
     and not exists (select 1 from public.account_suspensions s where s.user_id = u.id)
   order by u.created_at limit 1;
  select u.id into v_bystander from public.users u
   where not (u.roles && array['admin', 'super_admin']::text[]) and u.id <> v_target order by u.created_at limit 1;
  perform pg_temp.chk(v_admin is not null and v_target is not null and v_bystander is not null, 'fixtures exist');

  -- An open report about the target, so closing it can be checked.
  insert into public.reports (reporter_user_id, target_type, target_id, target_name, reason, status)
  values (v_bystander, 'USER', v_target, 'test target', 'test report', 'OPEN');

  -- Not an admin: refused.
  perform pg_temp.as_user(v_bystander);
  v_e := pg_temp.err(format('select public.admin_suspend_user(%L, %L)', v_target, 'spamming people'));
  perform pg_temp.chk(v_e like '%NOT_ALLOWED%', 'non-admin refused: ' || coalesce(v_e, 'no error'));
  -- Row security and grants only apply to the app's role, not to the owner running this script.
  execute 'set local role authenticated';
  v_e := pg_temp.err(format('insert into public.account_suspensions(user_id, reason, suspended_by) values (%L, %L, %L)', v_target, 'direct write', v_bystander));
  execute 'reset role';
  perform pg_temp.chk(v_e is not null, 'no direct insert for authenticated');

  -- Admin: guards.
  perform pg_temp.as_user(v_admin);
  v_e := pg_temp.err(format('select public.admin_suspend_user(%L, %L)', v_admin, 'self suspension'));
  perform pg_temp.chk(v_e like '%CANNOT_SUSPEND_SELF%', 'self refused: ' || coalesce(v_e, 'no error'));
  if v_other_admin is not null then
    v_e := pg_temp.err(format('select public.admin_suspend_user(%L, %L)', v_other_admin, 'admin suspension'));
    perform pg_temp.chk(v_e like '%CANNOT_SUSPEND_ADMIN%', 'admin target refused: ' || coalesce(v_e, 'no error'));
  end if;
  v_e := pg_temp.err(format('select public.admin_suspend_user(%L, %L)', v_target, 'no'));
  perform pg_temp.chk(v_e like '%REASON_REQUIRED%', 'short reason refused: ' || coalesce(v_e, 'no error'));
  v_e := pg_temp.err(format('select public.admin_suspend_user(%L, %L)', 'u_does_not_exist', 'spamming people'));
  perform pg_temp.chk(v_e like '%USER_NOT_FOUND%', 'unknown user refused: ' || coalesce(v_e, 'no error'));

  -- Admin suspends.
  perform public.admin_suspend_user(v_target, '  spamming people  ');
  perform pg_temp.chk((select reason from public.account_suspensions where user_id = v_target) = 'spamming people', 'row written, reason trimmed');
  perform pg_temp.chk((select banned_until > now() + interval '50 years' from auth.users where id::text = v_target), 'auth sign-in blocked');
  perform pg_temp.chk(not exists (select 1 from auth.sessions where user_id::text = v_target), 'sessions ended');
  perform pg_temp.chk(not exists (select 1 from public.reports where target_type = 'USER' and target_id = v_target and status in ('OPEN', 'REVIEWING')), 'reports closed');
  perform pg_temp.chk(exists (select 1 from public.admin_actions where action = 'SUSPEND' and target_id = v_target and admin_user_id = v_admin), 'audit written');

  -- Visibility: the person sees their own row, a bystander sees none.
  perform pg_temp.as_user(v_target);
  execute 'set local role authenticated';
  select count(*) into v_n from public.account_suspensions;
  execute 'reset role';
  perform pg_temp.chk(v_n = 1, 'suspended person reads own row only (' || v_n || ')');
  perform pg_temp.as_user(v_bystander);
  execute 'set local role authenticated';
  select count(*) into v_n from public.account_suspensions where user_id = v_target;
  execute 'reset role';
  perform pg_temp.chk(v_n = 0, 'bystander cannot read it');
  v_e := pg_temp.err(format('select public.admin_unsuspend_user(%L)', v_target));
  perform pg_temp.chk(v_e like '%NOT_ALLOWED%', 'non-admin cannot lift: ' || coalesce(v_e, 'no error'));

  -- Admin lifts it.
  perform pg_temp.as_user(v_admin);
  perform public.admin_unsuspend_user(v_target);
  perform pg_temp.chk(not exists (select 1 from public.account_suspensions where user_id = v_target), 'row removed');
  perform pg_temp.chk((select banned_until is null from auth.users where id::text = v_target), 'auth block cleared');
  perform pg_temp.chk(exists (select 1 from public.admin_actions where action = 'UNSUSPEND' and target_id = v_target), 'lift audited');
  v_e := pg_temp.err(format('select public.admin_unsuspend_user(%L)', v_target));
  perform pg_temp.chk(v_e like '%NOT_SUSPENDED%', 'lifting twice refused: ' || coalesce(v_e, 'no error'));

  -- Grants.
  perform pg_temp.chk(not has_function_privilege('anon', 'public.admin_suspend_user(text, text)', 'execute'), 'anon cannot execute suspend');
  perform pg_temp.chk(not has_table_privilege('authenticated', 'public.account_suspensions', 'insert'), 'authenticated cannot insert');

  raise exception 'ALL_ACCOUNT_SUSPENSION_CHECKS_PASSED';
end
$test$;
