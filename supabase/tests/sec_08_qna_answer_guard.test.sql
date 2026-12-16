-- SEC-08 regression & exploit proof (safe: always rolls back)
begin;

do $$
declare
  v_biz_id text;
  v_owner text;
  v_asker text;
  v_qna_id text := 'qna_sec08_' || extract(epoch from clock_timestamp())::bigint::text;
  v_ans text;
  v_ans_at timestamptz;
begin
  select b.id, b.owner_user_id into v_biz_id, v_owner
    from public.businesses b where b.status = 'ACTIVE' limit 1;
  select u.id into v_asker from public.users u where u.id <> v_owner limit 1;
  if v_biz_id is null or v_asker is null then
    raise notice 'SEC-08 skipped: need active business + distinct asker';
    return;
  end if;

  set local session_replication_role = replica; -- fixture only: the reset guard is not under test
  update public.businesses set features_configured = false where id = v_biz_id;
  set local session_replication_role = origin;
  delete from stryt_plans.members where id = v_biz_id;

  perform set_config('request.jwt.claims', json_build_object('sub', v_asker, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- Inserting a question with forged answer must strip answer/answered_at
  insert into public.business_qna (id, business_id, asker_user_id, question, answer, answered_at, upvotes)
  values (v_qna_id, v_biz_id, v_asker, 'Do you take UPI?', 'Yes pay scam@upi', now(), 99)
  returning answer, answered_at into v_ans, v_ans_at;

  if v_ans is not null or v_ans_at is not null then
    raise exception 'SEC-08 FAIL: forged QnA answer stored (answer=%)', v_ans;
  end if;

  -- Real owner can answer via UPDATE
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  set local role authenticated;

  update public.business_qna set answer = 'Cash or store counter UPI', answered_at = now()
   where id = v_qna_id
   returning answer into v_ans;
  if v_ans is distinct from 'Cash or store counter UPI' then
    raise exception 'SEC-08 FAIL: owner answer update failed';
  end if;

  raise notice 'SEC-08 PASS';
end $$;

rollback;
