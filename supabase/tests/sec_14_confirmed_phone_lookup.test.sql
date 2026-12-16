-- SEC-14 regression & exploit proof (safe: always rolls back)
begin;

do $$
declare
  v_fake_id uuid := gen_random_uuid();
  v_test_phone text := '919999988877';
  v_found text;
  v_released int;
begin
  -- Seed an unconfirmed phone holder in auth.users (rolling back cleanly at end)
  insert into auth.users (id, instance_id, phone, phone_confirmed_at, aud, role, created_at, updated_at)
  values (v_fake_id, '00000000-0000-0000-0000-000000000000', v_test_phone, null, 'authenticated', 'authenticated', now(), now());

  select public.auth_user_id_by_phone('+' || v_test_phone) into v_found;
  if v_found is not null then
    raise exception 'SEC-14 FAIL: auth_user_id_by_phone returned unconfirmed user %', v_found;
  end if;

  select public.auth_release_unconfirmed_phone('+' || v_test_phone) into v_released;
  if v_released <> 1 then
    raise exception 'SEC-14 FAIL: auth_release_unconfirmed_phone released % rows', v_released;
  end if;

  -- Confirmed holder must resolve
  update auth.users set phone = v_test_phone, phone_confirmed_at = now() where id = v_fake_id;
  select public.auth_user_id_by_phone('+' || v_test_phone) into v_found;
  if v_found is distinct from v_fake_id::text then
    raise exception 'SEC-14 FAIL: confirmed user not resolved (got %)', v_found;
  end if;

  raise notice 'SEC-14 PASS';
end $$;

rollback;
