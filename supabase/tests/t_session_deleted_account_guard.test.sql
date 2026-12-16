-- T-SESSION SQL test: verifies a JWT belonging to a deleted auth.users account
-- cannot insert a ghost row into public.users or recreate one via customer_onboarding().
BEGIN;

DO $$
DECLARE
  v_deleted_uid uuid := '00000000-0000-0000-0000-000000009971';
BEGIN
  -- Ensure the auth.users row does not exist
  DELETE FROM public.users WHERE id = v_deleted_uid::text;
  DELETE FROM auth.users WHERE id = v_deleted_uid;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_deleted_uid::text, 'role', 'authenticated')::text, true);
  PERFORM set_config('role', 'authenticated', true);

  -- Direct insert via ins_users must fail
  BEGIN
    INSERT INTO public.users (id, name, roles)
    VALUES (v_deleted_uid::text, 'Ghost user', ARRAY['customer']);
    RAISE EXCEPTION 'T-SESSION FAILED: deleted auth account inserted ghost public.users row';
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN
    NULL;
  END;

  -- customer_onboarding('read') must fail with PROFILE_NOT_FOUND
  BEGIN
    PERFORM public.customer_onboarding('read', '{}'::jsonb);
    RAISE EXCEPTION 'T-SESSION FAILED: customer_onboarding recreated row for deleted auth user';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%PROFILE_NOT_FOUND%' THEN
      RAISE;
    END IF;
  END;
END $$;

ROLLBACK;
