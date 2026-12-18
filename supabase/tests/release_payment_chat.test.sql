-- Staging-only, synthetic and transactional. Check the RPC as a customer, never as the seller.
begin;
do $test$
declare
  buyer text := gen_random_uuid()::text;
  seller text := gen_random_uuid()::text;
  stranger text := gen_random_uuid()::text;
  provider text := 'p_' || gen_random_uuid()::text;
  unrelated text := 'p_' || gen_random_uuid()::text;
  deal text;
  booking text;
  chat text;
  cat text;
  handle text := 'fixture@upi';
begin
  select id into cat from public.categories limit 1;
  insert into public.users(id, name) values (buyer, 'Test customer'), (seller, 'Test payee'), (stranger, 'Test other');
  insert into public.providers(id, user_id, display_name, category_id, category_name, status, owner_enabled, upi_id)
  values (provider, seller, 'Test cook', cat, 'Cook', 'ACTIVE', true, handle),
         (unrelated, stranger, 'Test seller', cat, 'Cook', 'ACTIVE', true, 'other@upi');
  insert into public.agreements(requester_user_id, responder_user_id, responder_type, responder_entity_id,
                                status, payment_status, agreed_price)
    values (buyer, seller, 'provider', provider, 'ACTIVE', 'UNPAID', 101) returning id into deal;
  insert into public.appointments(target_type, target_id, target_owner_user_id, customer_user_id, scheduled_for,
                                  date_label, time_label, status, payment_status)
    values ('PROVIDER', provider, seller, buyer, now() - interval '1 hour', 'Today', '8:00 AM',
            'COMPLETED', 'UNPAID') returning id into booking;
  insert into public.conversations(participant_a, participant_b) values (buyer, seller) returning id into chat;

  perform set_config('request.jwt.claims', json_build_object('sub', buyer, 'role', 'authenticated')::text, true);
  set local role authenticated;
  if public.get_payment_upi_destination('PROVIDER', provider, 'AGREEMENT', deal) is distinct from handle then
    raise exception 'Wrong agreement payee';
  end if;
  begin
    perform public.get_payment_upi_destination('PROVIDER', unrelated, 'AGREEMENT', deal);
    raise exception 'An unrelated listing was accepted';
  exception when insufficient_privilege then null; end;
  if public.get_payment_upi_destination('PROVIDER', provider, 'APPOINTMENT', booking) is distinct from handle then
    raise exception 'Unpaid completed appointment did not resolve';
  end if;
  insert into public.messages(conversation_id, sender_id, kind, body, meta)
    values (chat, buyer, 'LOCATION', 'Location https://maps.google.com/?q=22.7049,75.8',
            '{"lat":22.7049,"lng":75.8,"source":"CURRENT"}'::jsonb);
  reset role;
  if not exists (select 1 from public.notifications where user_id = seller and type = 'CHAT'
                 and metadata->>'conversationId' = chat and body = 'Shared a location')
     or exists (select 1 from public.notifications where user_id = seller and type = 'CHAT'
                and (body like '%22.7049%' or body like '%maps.google%' or metadata::text like '%22.7049%')) then
    raise exception 'Location notification was missing or exposed coordinates';
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', stranger, 'role', 'authenticated')::text, true);
  set local role authenticated;
  begin
    perform public.get_payment_upi_destination('PROVIDER', provider, 'AGREEMENT', deal);
    raise exception 'A non-party could read a payee';
  exception when insufficient_privilege then null; end;
  reset role;
end $test$;
rollback;
select 'RELEASE_PAYMENT_CHAT_PASSED' as result;
