-- Behaviour test for 20261214170000. Runs as the database owner; ends with an error on purpose so nothing is saved.
-- Success message: ALL_ABUSE_LIMIT_CHECKS_PASSED
do $test$
declare
  s text := substr(md5(random()::text), 1, 8);
  u text; o text; v_biz text; i int; refused boolean := false;
begin
  -- Posting requests: five an hour, then refused.
  u := gen_random_uuid()::text; o := gen_random_uuid()::text;
  insert into public.users (id, name) values (u, 'Poster'), (o, 'Owner');
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', u, true);
  set local role authenticated;
  for i in 1..5 loop
    insert into public.requests (requester_user_id, title) values (u, 'Need help ' || i);
  end loop;
  begin
    insert into public.requests (requester_user_id, title) values (u, 'One too many');
  exception when raise_exception then
    refused := sqlerrm like '%REQUEST_LIMIT_REACHED%';
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  if not refused then raise exception 'FAILED: the sixth request in an hour'; end if;

  -- Saved-search alerts: once when a listing goes live, not on later writes of the same status.
  insert into public.saved_searches (user_id, query) values (u, 'Zebra' || s);
  insert into public.businesses (name, owner_user_id, status) values ('Zebra' || s || ' Cafe', o, 'PENDING') returning id into v_biz;
  update public.businesses set status = 'ACTIVE' where id = v_biz;
  update public.businesses set status = 'ACTIVE' where id = v_biz;
  if (select count(*) from public.notifications where user_id = u and type = 'SAVED_SEARCH_MATCH') <> 1 then
    raise exception 'FAILED: saved search alert repeated or missing';
  end if;

  if not exists (select 1 from storage.buckets where id = 'uploads' and file_size_limit = 10485760
                 and not ('application/vnd.android.package-archive' = any (allowed_mime_types))
                 and not ('image/svg+xml' = any (allowed_mime_types))) then
    raise exception 'FAILED: uploads bucket limits';
  end if;
  if not exists (select 1 from storage.buckets where id = 'verification-docs' and 'application/pdf' = any (allowed_mime_types)) then
    raise exception 'FAILED: verification documents may still be PDFs';
  end if;
  if not public.bridge_rate_check('support', 'test-user', 1, interval '1 hour')
     or public.bridge_rate_check('support', 'test-user', 1, interval '1 hour') then
    raise exception 'FAILED: support email limit';
  end if;
  if has_function_privilege('authenticated', 'public.bridge_rate_check(text,text,integer,interval)', 'execute') then
    raise exception 'FAILED: the limiter must stay server-only';
  end if;
  -- Support tickets and bug reports can only be filed as yourself.
  refused := false;
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', u, true);
  set local role authenticated;
  insert into public.support_tickets (user_id, category, email, subject, message) values (u, 'other', 'a@example.com', 's', 'm');
  begin
    insert into public.support_tickets (user_id, category, email, subject, message) values (o, 'other', 'a@example.com', 's', 'm');
  exception when insufficient_privilege then
    refused := true;
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  if not refused then raise exception 'FAILED: a ticket in another user''s name'; end if;

  raise exception 'ALL_ABUSE_LIMIT_CHECKS_PASSED';
end;
$test$;
