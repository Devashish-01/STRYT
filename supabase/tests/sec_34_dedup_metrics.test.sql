-- Rolled-back verification for SEC-34
begin;
do $$
declare
  v_owner text := '00000000-0000-0000-0000-000000003401';
  v_viewer text := '00000000-0000-0000-0000-000000003402';
  v_biz text := 'b_sec34_probe';
  v_prov text := 'p_sec34_probe';
  v_cat text;
  v_cat_name text;
  v_bviews int;
  v_pviews int;
begin
  set local role service_role;
  select id, name into v_cat, v_cat_name from public.categories limit 1;
  insert into public.users (id, name, phone) values (v_owner, 'O34', '+919900003401') on conflict (id) do nothing;
  insert into public.users (id, name, phone) values (v_viewer, 'V34', '+919900003402') on conflict (id) do nothing;
  insert into public.businesses (id, owner_user_id, name, phone, status, view_count)
  values (v_biz, v_owner, 'Biz34', '+919900003401', 'ACTIVE', 0);
  insert into public.providers (id, user_id, display_name, category_id, category_name, phone, status, view_count)
  values (v_prov, v_owner, 'Prov34', v_cat, coalesce(v_cat_name, 'Category'), '+919900003401', 'ACTIVE', 0);

  reset role;
  set local role authenticated;
  perform set_config('request.jwt.claims', json_build_object('sub', v_viewer, 'role', 'authenticated')::text, true);

  for i in 1..5 loop
    perform public.bump_business_metric(v_biz, 'view');
    perform public.bump_provider_views(v_prov);
  end loop;

  set local role service_role;
  select view_count into v_bviews from public.businesses where id = v_biz;
  select view_count into v_pviews from public.providers where id = v_prov;
  if v_bviews <> 1 or v_pviews <> 1 then
    raise exception 'SEC-34 FAIL: duplicate bumps inflated counts (% / %)', v_bviews, v_pviews;
  end if;
end $$;
rollback;
