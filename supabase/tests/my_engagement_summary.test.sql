-- Behaviour test for 20261209020000_my_engagement_summary.sql. Run AFTER the migration is applied.
-- Runs entirely inside one transaction that ends in an error, so nothing is saved.
-- Passing looks like:  ERROR: ALL_ENGAGEMENT_SUMMARY_CHECKS_PASSED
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
  u record;
  s record;
  v_biz text; v_new text; v_e text; v_checked int := 0;
begin
  -- Signed out: refused, and anon cannot even call it.
  perform pg_temp.chk(not has_function_privilege('anon', 'public.my_engagement_summary()', 'execute'), 'anon cannot call it');
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  v_e := pg_temp.err('select * from public.my_engagement_summary()');
  perform pg_temp.chk(v_e = 'UNAUTHENTICATED', 'no user is refused (' || coalesce(v_e, 'it worked') || ')');

  -- For every account, each flag matches the tables it summarises.
  for u in select id::text as id from public.users loop
    perform pg_temp.as_user(u.id);
    select * into s from public.my_engagement_summary();
    perform pg_temp.chk(s.has_stay = exists (select 1 from public.pg_residents r where r.user_id = u.id and r.link_status = 'LINKED'), 'has_stay for ' || u.id);
    perform pg_temp.chk(s.has_stay_invite = exists (select 1 from public.pg_my_pending_invites()), 'has_stay_invite for ' || u.id);
    perform pg_temp.chk(s.has_queues = exists (select 1 from public.queue_tokens q where q.customer_user_id = u.id), 'has_queues for ' || u.id);
    perform pg_temp.chk(s.has_agreements = exists (select 1 from public.agreements a where a.requester_user_id = u.id or a.responder_user_id = u.id), 'has_agreements for ' || u.id);
    v_checked := v_checked + 1;
  end loop;
  perform pg_temp.chk(v_checked > 0, 'at least one account was checked');

  -- First queue join flips Queues on (what notifyEngagementChanged() makes the app re-read).
  select b.id into v_biz from public.businesses b
   where b.status = 'ACTIVE'
     and (not coalesce(b.features_configured, false) or 'queue' = any(b.enabled_features))
   order by b.created_at limit 1;
  select id::text into v_new from public.users p
   where not exists (select 1 from public.queue_tokens q where q.customer_user_id = p.id::text)
     and not exists (select 1 from public.businesses b where b.id = v_biz and b.owner_user_id = p.id::text)
   order by created_at limit 1;
  perform pg_temp.chk(v_biz is not null and v_new is not null, 'a queue shop and a new customer exist');
  perform pg_temp.as_user(v_new);
  perform pg_temp.chk((select not has_queues from public.my_engagement_summary()), 'no queues before joining');
  insert into public.queue_settings (business_id, is_open) values (v_biz, true)
    on conflict (business_id) do update set is_open = true;
  insert into public.queue_tokens (business_id, customer_user_id, customer_name) values (v_biz, v_new, 'Test');
  perform pg_temp.chk((select has_queues from public.my_engagement_summary()), 'queues shown after the first join');

  raise exception 'ALL_ENGAGEMENT_SUMMARY_CHECKS_PASSED';
end $test$;
