-- Rolled-back verification for SEC-35
begin;
do $$
declare
  v_code text;
  v_uid text := '00000000-0000-0000-0000-000000003501';
  v_row public.pg_residents;
  v_locked boolean := false;
begin
  v_code := private.pg_make_invite_code();
  if length(v_code) <> 10 or v_code !~ '^[A-Z2-9]{10}$' then
    raise exception 'SEC-35 FAIL: expected 10-char CSPRNG code, got %', v_code;
  end if;

  insert into auth.users (id, email) values (v_uid::uuid, 'sec35@example.invalid') on conflict (id) do nothing;
  insert into public.users (id, name, phone) values (v_uid, 'Guesser35', '+919900003501') on conflict (id) do nothing;
  perform set_config('request.jwt.claims', json_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  set local role authenticated;

  for i in 1..5 loop
    v_row := public.pg_accept_stay_invite(null, 'WRONGCODE' || i::text);
    if v_row.id is not null then
      raise exception 'SEC-35 FAIL: a wrong join code returned a resident row';
    end if;
  end loop;

  begin
    v_row := public.pg_accept_stay_invite(null, 'WRONGCODE6');
  exception when raise_exception then
    v_locked := sqlerrm like 'Too many invite code attempts%';
  end;
  if not v_locked then
    raise exception 'SEC-35 FAIL: the sixth guess was not locked out';
  end if;
end $$;
rollback;
