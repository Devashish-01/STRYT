-- Behaviour test for 20261214190000. Run AFTER the migration.
-- Runs entirely inside one transaction that ends in an error, so nothing is saved.
-- Passing looks like:  ERROR: ALL_QUEUE_IDLE_CHECKS_PASSED
do $test$
declare
  s text := substr(md5(random()::text), 1, 8);
  v_owner text := gen_random_uuid()::text;
  v_biz text;
  v_token text;
  v_status text;
  v_open boolean;
begin
  insert into public.users (id, name) values (v_owner, 'Queue Owner ' || s);
  insert into public.businesses (name, owner_user_id, status, package_key, features_configured, enabled_features)
  values ('Idle Queue ' || s, v_owner, 'ACTIVE', 'salon', true, array['queue']) returning id into v_biz;
  insert into public.queue_settings (business_id, is_open, updated_at, last_activity_at)
  values (v_biz, true, now() - interval '3 hours', now() - interval '3 hours')
  on conflict (business_id) do update set is_open = true, updated_at = excluded.updated_at, last_activity_at = excluded.last_activity_at;

  -- Someone joins a queue that has been quiet for hours: it stays open and keeps them.
  insert into public.queue_tokens (business_id, customer_name, party_size, status)
  values (v_biz, 'First', '1 person', 'WAITING') returning id::text into v_token;
  perform public.close_stale_queue_tokens();
  select is_open into v_open from public.queue_settings where business_id = v_biz;
  select status into v_status from public.queue_tokens where id::text = v_token;
  if not v_open or v_status <> 'WAITING' then raise exception 'FAILED: a new joiner closed the queue (% %)', v_open, v_status; end if;

  -- They have now waited past the window with nobody serving: the queue closes.
  update public.queue_tokens set created_at = now() - interval '2 hours' where id::text = v_token;
  perform public.close_stale_queue_tokens();
  select is_open into v_open from public.queue_settings where business_id = v_biz;
  select status into v_status from public.queue_tokens where id::text = v_token;
  if v_open or v_status <> 'EXPIRED' then raise exception 'FAILED: an unattended queue stayed open (% %)', v_open, v_status; end if;

  raise exception 'ALL_QUEUE_IDLE_CHECKS_PASSED';
end $test$;
