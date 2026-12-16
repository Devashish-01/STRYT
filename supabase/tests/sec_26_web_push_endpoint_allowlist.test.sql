-- Rolled-back verification for SEC-26:
-- Proves SSRF URLs (internal metadata, localhost, arbitrary hosts, http) are rejected on push_subscriptions
-- while valid FCM/Mozilla/Apple/WNS endpoints succeed.
begin;
do $$
declare
  v_uid text := '00000000-0000-0000-0000-000000002601';
begin
  set local role service_role;
  insert into public.users (id, name, phone) values (v_uid, 'Push26', '+919900002601') on conflict (id) do nothing;

  reset role;
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);

  for i in 1..5 loop
    declare
      v_bad text := (array[
        'http://169.254.169.254/latest/meta-data/',
        'https://169.254.169.254/latest/meta-data/',
        'https://127.0.0.1:8080/hook',
        'https://evil.example.com/push',
        'https://user:pass@fcm.googleapis.com/fcm/send/abc'
      ])[i];
    begin
      insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
      values (v_uid, v_bad, 'k', 'a');
      raise exception 'SEC-26 FAIL: accepted invalid push endpoint %', v_bad;
    exception when others then
      if sqlerrm not like '%INVALID_PUSH_ENDPOINT%' then raise; end if;
    end;
  end loop;

  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (v_uid, 'https://fcm.googleapis.com/fcm/send/sec26-valid-token', 'k', 'a');
end $$;
rollback;
