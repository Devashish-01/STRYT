-- Run after 20261204031000, 20261204032000, 20261204032300, and 20261205000100. Every fixture is rolled back.
begin;

create function pg_temp.as_actor(p_user_id text) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', p_user_id, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user_id, 'role', 'authenticated')::text, true);
end;
$$;

do $$
declare
  v_a text := gen_random_uuid()::text;
  v_b text := gen_random_uuid()::text;
  v_c text := gen_random_uuid()::text;
  v_d text := gen_random_uuid()::text;
  v_shop text;
  v_lead_biz text := 'b_' || replace(gen_random_uuid()::text, '-', '');
  v_lead_biz2 text := 'b_' || replace(gen_random_uuid()::text, '-', '');
  v_lead_prov text := 'p_' || replace(gen_random_uuid()::text, '-', '');
  v_biz_lead text;
  v_prov_lead text;
  v_qna_lead text;
  v_booking text;
  v_time timestamptz := date_trunc('day', now() + interval '7 days') + interval '10 hours';
  v_numbers text := (floor(random() * 90000000)::integer + 10000000)::text;
  v_phone text := '+9191' || v_numbers;
  v_whatsapp text := '+9181' || v_numbers;
begin
  select b.id, b.owner_user_id into v_shop, v_b from public.businesses b
  join public.users u on u.id = b.owner_user_id where u.customer_enabled and u.customer_deleted_at is null
    and (not b.features_configured or 'bookings' = any(b.enabled_features))
  order by b.id limit 1;
  if v_shop is null then raise exception 'A staging business fixture is required'; end if;

  insert into public.users (id, name, phone, customer_enabled, show_phone_publicly)
  values
    (v_a, 'Follow requester fixture', v_phone, true, true),
    (v_c, 'Unrelated viewer fixture', null, true, false),
    (v_d, 'Lead owner fixture', '+9192' || v_numbers, true, false);
  insert into public.businesses (id, name, owner_user_id, status, enabled_features, features_configured)
  values
    (v_lead_biz, 'Lead fixture shop 1', v_d, 'ACTIVE', array['leads', 'qna'], true),
    (v_lead_biz2, 'Lead fixture shop 2', v_d, 'ACTIVE', array['leads'], true);
  insert into public.providers (id, user_id, display_name, status, enabled_features, features_configured)
  values (v_lead_prov, v_d, 'Lead fixture provider', 'ACTIVE', array['leads'], true);
  insert into public.appointments (target_type, target_id, target_owner_user_id, customer_user_id,
    scheduled_for, date_label, time_label, status, fulfillment_type)
  values ('BUSINESS', v_shop, v_b, v_a, v_time, 'Test date', '10:00', 'PENDING', 'IN_STORE')
  returning id into v_booking;

  execute 'set local role authenticated';
  perform pg_temp.as_actor(v_a);
  if public.set_personal_follow(v_b, true) <> 'REQUESTED'
     or public.set_personal_follow(v_b, true) <> 'REQUESTED' then
    raise exception 'Personal follow must create an idempotent request';
  end if;
  if exists (select 1 from public.follows where follower_user_id = v_a and target_id = v_b) then
    raise exception 'An unapproved follow became active';
  end if;
  begin
    insert into public.follows (follower_user_id, target_type, target_id) values (v_a, 'USER', v_b);
    raise exception 'Direct personal follow unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
  insert into public.follows (follower_user_id, target_type, target_id) values (v_a, 'BUSINESS', v_shop);
  begin
    insert into public.leads (business_id, provider_id, from_user_id, kind)
    values (v_shop, 'ambiguous-lead-fixture', v_a, 'contact');
    raise exception 'A new lead with multiple seller targets unexpectedly succeeded';
  exception when invalid_parameter_value then null;
  end;
  begin
    insert into public.leads (business_id, provider_id, from_user_id, kind)
    values (null, null, v_a, 'contact');
    raise exception 'A new lead without a seller target unexpectedly succeeded';
  exception when invalid_parameter_value then null;
  end;

  insert into public.leads (business_id, from_user_id, kind)
  values (v_lead_biz, v_a, 'CALL');
  insert into public.leads (provider_id, from_user_id, kind)
  values (v_lead_prov, v_a, 'MESSAGE');
  insert into public.business_qna (business_id, asker_user_id, question)
  values (v_lead_biz, v_a, 'Lead Q&A regression fixture question');

  -- Senders cannot read leads back; authorized owners can.
  if exists (select 1 from public.leads where business_id = v_lead_biz or provider_id = v_lead_prov) then
    raise exception 'Lead sender unexpectedly read seller leads';
  end if;
  perform pg_temp.as_actor(v_d);
  select id into v_biz_lead
  from public.leads
  where business_id = v_lead_biz and from_user_id = v_a and kind = 'CALL';
  select id into v_prov_lead
  from public.leads
  where provider_id = v_lead_prov and from_user_id = v_a and kind = 'MESSAGE';
  select id into v_qna_lead
  from public.leads
  where business_id = v_lead_biz and from_user_id = v_a and kind = 'QUESTION';
  if v_biz_lead is null or v_prov_lead is null or v_qna_lead is null then
    raise exception 'Expected Business, Provider, and Q&A leads were not visible to the authorized owner';
  end if;

  -- Unrelated signed-in user and guest cannot update a lead.
  perform pg_temp.as_actor(v_c);
  update public.leads set handled = true where id = v_biz_lead;
  if found then
    raise exception 'An unrelated user updated someone else''s lead';
  end if;
  update public.leads set business_id = v_lead_biz2 where id = v_biz_lead;
  if found then
    raise exception 'An unrelated user reassigned someone else''s lead';
  end if;
  execute 'set local role anon';
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}'::text, true);
  update public.leads set handled = true where id = v_biz_lead;
  if found then
    raise exception 'A guest updated a lead';
  end if;
  update public.leads set business_id = v_lead_biz2 where id = v_biz_lead;
  if found then
    raise exception 'A guest reassigned a lead';
  end if;
  execute 'set local role authenticated';

  -- Authorized business and provider owners can mark leads handled (and resend
  -- unchanged identity fields), but cannot change business_id, provider_id, or from_user_id.
  perform pg_temp.as_actor(v_d);
  update public.leads set handled = true where id = v_biz_lead;
  if not found then
    raise exception 'Business owner could not mark authorized lead handled';
  end if;
  update public.leads
  set business_id = v_lead_biz, provider_id = null, from_user_id = v_a, handled = false
  where id = v_biz_lead;
  if not found then
    raise exception 'Same-value business lead handled update unexpectedly failed';
  end if;

  update public.leads set handled = true where id = v_prov_lead;
  if not found then
    raise exception 'Provider owner could not mark authorized lead handled';
  end if;
  update public.leads
  set business_id = null, provider_id = v_lead_prov, from_user_id = v_a, handled = false
  where id = v_prov_lead;
  if not found then
    raise exception 'Same-value provider lead handled update unexpectedly failed';
  end if;

  if not exists (
    select 1 from public.provider_leads(v_lead_prov) pl
    where pl.id = v_prov_lead and pl.from_user_id = v_a and pl.from_phone is null
  ) then
    raise exception 'provider_leads must return authorized lead while suppressing login phone';
  end if;

  begin
    update public.leads set business_id = v_lead_biz2 where id = v_biz_lead;
    raise exception 'Authorized owner changed business_id on existing lead';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.leads set provider_id = v_lead_prov where id = v_biz_lead;
    raise exception 'Authorized owner added provider_id to business lead';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.leads set business_id = null, provider_id = v_lead_prov where id = v_biz_lead;
    raise exception 'Authorized owner moved business lead to provider';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.leads set from_user_id = v_c where id = v_biz_lead;
    raise exception 'Authorized owner changed from_user_id on business lead';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.leads set from_user_id = null where id = v_biz_lead;
    raise exception 'Authorized owner cleared from_user_id on business lead';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.leads set business_id = v_lead_biz, provider_id = null where id = v_prov_lead;
    raise exception 'Authorized owner moved provider lead to business';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.leads set provider_id = 'other-provider-fixture' where id = v_prov_lead;
    raise exception 'Authorized owner changed provider_id on provider lead';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.leads set provider_id = null where id = v_prov_lead;
    raise exception 'Authorized owner cleared provider_id on provider lead';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.leads set from_user_id = v_c where id = v_prov_lead;
    raise exception 'Authorized owner changed from_user_id on provider lead';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.leads set from_user_id = null where id = v_prov_lead;
    raise exception 'Authorized owner cleared from_user_id on provider lead';
  exception when insufficient_privilege then null;
  end;

  if not exists (
    select 1 from public.leads l
    where l.id = v_biz_lead and l.business_id = v_lead_biz and l.provider_id is null
      and l.from_user_id = v_a and l.handled = false
  ) or not exists (
    select 1 from public.leads l
    where l.id = v_prov_lead and l.business_id is null and l.provider_id = v_lead_prov
      and l.from_user_id = v_a and l.handled = false
  ) then
    raise exception 'Rejected lead identity updates altered stored lead state';
  end if;

  perform pg_temp.as_actor(v_c);
  if exists (select 1 from public.follow_requests where requester_user_id = v_a and target_user_id = v_b) then
    raise exception 'An unrelated user could read a request';
  end if;
  perform public.respond_to_follow_request(v_a, true);

  perform pg_temp.as_actor(v_b);
  if (select count(*) from public.notifications where user_id = v_b and deep_link = '/followers'
    and metadata->>'followRequesterId' = v_a) <> 1 then
    raise exception 'The target should receive exactly one request notice';
  end if;
  perform public.respond_to_follow_request(v_a, true);
  if not exists (select 1 from public.follows where follower_user_id = v_a and target_id = v_b
      and target_type in ('USER', 'user'))
     or exists (select 1 from public.follow_requests where requester_user_id = v_a and target_user_id = v_b)
     or exists (select 1 from public.notifications where user_id = v_b and metadata->>'followRequesterId' = v_a) then
    raise exception 'Approval did not create the follow and clear the request and its notice';
  end if;

  perform pg_temp.as_actor(v_a);
  perform public.set_personal_follow(v_c, true);
  execute 'reset role';
  update public.users set customer_enabled = false where id = v_a;
  execute 'set local role authenticated';
  perform pg_temp.as_actor(v_c);
  begin
    perform public.respond_to_follow_request(v_a, true);
    raise exception 'A request from a suspended personal profile was accepted';
  exception when insufficient_privilege then null;
  end;
  perform public.respond_to_follow_request(v_a, false);
  if exists (select 1 from public.follow_requests where requester_user_id = v_a and target_user_id = v_c) then
    raise exception 'A request from a suspended personal profile could not be declined';
  end if;
  execute 'reset role';
  update public.users set customer_enabled = true where id = v_a;
  execute 'set local role authenticated';
  perform pg_temp.as_actor(v_a);
  if has_column_privilege('authenticated', 'public.users', 'phone', 'SELECT')
     or has_column_privilege('authenticated', 'public.users', 'whatsapp', 'SELECT')
     or (select phone from public.get_own_profile()) is distinct from v_phone then
    raise exception 'Phone and WhatsApp grants did not preserve private own-profile access';
  end if;
  update public.users set phone = v_phone where id = v_a;
  begin
    update public.users set phone = v_whatsapp where id = v_a;
    raise exception 'Login phone unexpectedly changed';
  exception when insufficient_privilege then null;
  end;
  update public.users set whatsapp = v_whatsapp where id = v_a;
  if (select whatsapp from public.get_own_profile()) is distinct from v_whatsapp
     or public.get_public_whatsapp(v_a) is not null
     or (select phone from public.get_public_profile(v_a)) is not null then
    raise exception 'Private contact leaked or could not be read by its owner';
  end if;
  update public.users set show_whatsapp_publicly = true where id = v_a;
  perform pg_temp.as_actor(v_b);
  if public.get_public_whatsapp(v_a) is distinct from v_whatsapp then
    raise exception 'Explicitly shared WhatsApp is unavailable';
  end if;

  insert into public.user_blocks (blocker_user_id, blocked_user_id) values (v_b, v_a);
  if public.get_public_whatsapp(v_a) is not null then raise exception 'Blocked WhatsApp contact leaked'; end if;
  perform pg_temp.as_actor(v_d);
  insert into public.user_blocks (blocker_user_id, blocked_user_id) values (v_d, v_a);
  perform pg_temp.as_actor(v_a);
  if exists (select 1 from public.follows where follower_user_id = v_a and target_id in (v_b, v_shop)) then
    raise exception 'A block left an active personal or seller follow';
  end if;
  begin
    insert into public.leads (business_id, from_user_id, kind) values (v_lead_biz, v_a, 'CALL');
    raise exception 'A blocked business lead insert unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.leads (provider_id, from_user_id, kind) values (v_lead_prov, v_a, 'MESSAGE');
    raise exception 'A blocked provider lead insert unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.set_personal_follow(v_b, true);
    raise exception 'A blocked follow request unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.follows (follower_user_id, target_type, target_id) values (v_a, 'BUSINESS', v_shop);
    raise exception 'A blocked seller follow unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
  -- A different slot is a new request even when it replaces an existing
  -- booking. Failed rescheduling must roll back the original cancellation.
  begin
    perform public.reschedule_appointment(v_booking, v_time + interval '1 day', 'Test date', '10:00');
    raise exception 'A blocked reschedule unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;

  execute 'reset role';
  if (select status::text from public.appointments where id = v_booking) is distinct from 'PENDING' then
    raise exception 'The rejected replacement changed the original booking';
  end if;
  update public.users set notif_digest_push = true where id = v_a;
  insert into private.notification_digest_state (user_id) values (v_a) on conflict do nothing;
  update public.users set customer_deleted_at = now() where id = v_a;
  if exists (select 1 from public.users where id = v_a and
      (whatsapp is not null or show_whatsapp_publicly or notif_digest_push))
     or exists (select 1 from private.notification_digest_state where user_id = v_a) then
    raise exception 'Anonymization retained personal contact or digest data';
  end if;
  execute 'set local role authenticated';
  perform pg_temp.as_actor(v_a);
  if public.claim_recent_notification_digest() is not null then
    raise exception 'Automatic digest resumed after personal profile deletion';
  end if;
  begin
    perform public.set_personal_follow(v_c, true);
    raise exception 'A deleted personal profile created a new follow request';
  exception when insufficient_privilege then null;
  end;
  if public.set_personal_follow(v_c, false) <> 'NONE' then
    raise exception 'Withdrawal was unavailable to a deleted personal profile';
  end if;
  execute 'reset role';
  if exists (select 1 from private.notification_digest_state where user_id = v_a) then
    raise exception 'A new automatic claim recreated deleted digest state';
  end if;
  begin
    insert into public.appointments (target_type, target_id, target_owner_user_id, customer_user_id, scheduled_for)
    values ('BUSINESS', v_shop, v_b, v_a, now() + interval '1 day');
    raise exception 'A blocked new order unexpectedly succeeded';
  exception when insufficient_privilege then null;
  end;
  delete from public.businesses where id = v_lead_biz;
  delete from public.providers where id = v_lead_prov;
  if exists (select 1 from public.leads where id in (v_biz_lead, v_qna_lead, v_prov_lead)) then
    raise exception 'Seller deletion did not cascade to its leads';
  end if;
  raise notice 'PERSONAL_FOLLOW_PRIVACY_CHECKS_PASSED';
end;
$$;
select 'PERSONAL_FOLLOW_PRIVACY_CHECKS_PASSED' as result;
rollback;
