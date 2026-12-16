-- SEC-10 regression & exploit proof (safe: always rolls back)
begin;

do $$
declare
  v_biz text;
  v_owner text;
  v_staff text;
  v_pledger text;
  v_deal_id text := 'bd_sec10_' || extract(epoch from clock_timestamp())::bigint::text;
  v_pledge_count int;
  v_token_count int;
begin
  select b.id, b.owner_user_id into v_biz, v_owner from public.businesses b where b.status = 'ACTIVE' limit 1;
  select id into v_staff from public.users where id <> v_owner order by created_at asc limit 1;
  select id into v_pledger from public.users where id not in (v_owner, v_staff) order by created_at asc limit 1;
  if v_biz is null or v_staff is null or v_pledger is null then
    raise notice 'SEC-10 skipped: need 1 business + 2 distinct users';
    return;
  end if;

  -- Create a queue-only staff access session and a bulk deal with pledge + token
  set local session_replication_role = replica; -- fixture only: the reset guard is not under test
  update public.businesses set features_configured = false where id = v_biz;
  set local session_replication_role = origin;
  delete from stryt_plans.members where id = v_biz;
  delete from public.business_access_sessions where business_id = v_biz and grantee_user_id = v_staff;
  insert into public.business_access_sessions (business_id, grantee_user_id, source, access_level, scopes, status, decided_at, expires_at)
  values (v_biz, v_staff, 'GRANT', 'SCOPED', array['queue']::text[], 'ACTIVE', now(), now() + interval '1 hour');

  insert into public.bulk_deals (id, owner_user_id, business_id, title, regular_price, deposit_amount, moq, status)
  values (v_deal_id, v_owner, v_biz, 'Test Bulk Deal', 100, 20, 5, 'ACTIVE');

  insert into public.bulk_deal_pledges (deal_id, user_id, quantity, delivery_address, deposit_status, deposit_reference)
  values (v_deal_id, v_pledger, 2, 'Private 123 Secret St', 'PENDING_CONFIRM', 'UTR999');

  insert into public.bulk_deal_tokens (token_code, deal_id, holder_user_id, issuer_user_id, business_id, quantity, unit_price, item_label)
  values ('BD-SEC10', v_deal_id, v_pledger, v_owner, v_biz, 2, 100, 'Test Bulk Deal');

  perform set_config('request.jwt.claims', json_build_object('sub', v_staff, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- 1. Queue-only staff cannot read pledges (delivery addresses) or tokens
  select count(*) into v_pledge_count from public.bulk_deal_pledges where deal_id = v_deal_id;
  select count(*) into v_token_count from public.bulk_deal_tokens where deal_id = v_deal_id;
  if v_pledge_count > 0 or v_token_count > 0 then
    raise exception 'SEC-10 FAIL: queue-only staff read pledges=% or tokens=%', v_pledge_count, v_token_count;
  end if;

  -- 2. Queue-only staff cannot confirm deposit
  begin
    perform public.bulk_deal_pledge_confirm_deposit(v_deal_id, v_pledger);
    raise exception 'SEC-10 FAIL: queue-only staff confirmed deposit';
  exception when others then
    if sqlerrm not like '%NOT_AUTHORIZED%' then raise; end if;
  end;

  -- 3. Queue-only staff cannot reject deposit
  begin
    perform public.bulk_deal_pledge_reject_deposit(v_deal_id, v_pledger);
    raise exception 'SEC-10 FAIL: queue-only staff rejected deposit';
  exception when others then
    if sqlerrm not like '%NOT_AUTHORIZED%' then raise; end if;
  end;

  -- 4. Queue-only staff cannot list redemption tokens via RPC
  begin
    perform public.bulk_deal_tokens_for_deal(v_deal_id);
    raise exception 'SEC-10 FAIL: queue-only staff listed tokens via RPC';
  exception when others then
    if sqlerrm not like '%NOT_AUTHORIZED%' then raise; end if;
  end;

  -- 5. Queue-only staff cannot insert business stories
  begin
    insert into public.stories (id, owner_type, owner_id, user_id, author_name, image_url, caption, expires_at)
    values ('st_sec10', 'business', v_biz, v_staff, 'Queue Staff', 'https://example.com/a.jpg', 'hijack', now() + interval '1 hour');
    raise exception 'SEC-10 FAIL: queue-only staff inserted shop story';
  exception when sqlstate '42501' then
    null;
  end;

  -- Owner must still succeed on bulk_deal_tokens_for_deal and confirm deposit
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  set local role authenticated;

  perform public.bulk_deal_tokens_for_deal(v_deal_id);
  perform public.bulk_deal_pledge_confirm_deposit(v_deal_id, v_pledger);

  raise notice 'SEC-10 PASS';
end $$;

rollback;
