-- SEC-13 regression & exploit proof (safe: always rolls back)
begin;

do $$
declare
  v_biz_id text;
  v_owner text;
  v_victim text;
  v_public_url text;
  v_private_docs text[];
begin
  select b.id, b.owner_user_id into v_biz_id, v_owner from public.businesses b limit 1;
  select id into v_victim from public.users where id <> v_owner limit 1;
  if v_biz_id is null or v_victim is null then
    raise notice 'SEC-13 skipped: need business + second user';
    return;
  end if;

  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  set local role authenticated;

  -- Submitting another user's path must fail
  begin
    update public.businesses
       set verification_documents = array[v_victim || '/verification/aadhaar.jpg'],
           verification_document_url = v_victim || '/verification/aadhaar.jpg'
     where id = v_biz_id;
    raise exception 'SEC-13 FAIL: foreign verification document path accepted';
  exception when sqlstate '42501' then
    null;
  end;

  -- Valid own path must isolate to listing_verification_docs and clear public row
  update public.businesses
     set verification_documents = array[v_owner || '/verification/own-doc.jpg'],
         verification_document_url = v_owner || '/verification/own-doc.jpg'
   where id = v_biz_id;

  select verification_document_url into v_public_url from public.businesses where id = v_biz_id;
  if v_public_url is not null then
    raise exception 'SEC-13 FAIL: verification_document_url remained on public.businesses';
  end if;

  select verification_documents into v_private_docs
    from public.listing_verification_docs
   where target_type = 'BUSINESS' and target_id = v_biz_id;
  if v_private_docs <> array[v_owner || '/verification/own-doc.jpg'] then
    raise exception 'SEC-13 FAIL: listing_verification_docs did not store owner doc';
  end if;

  -- Another signed-in user must not be able to read listing_verification_docs
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', v_victim, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select verification_documents into v_private_docs
    from public.listing_verification_docs
   where target_type = 'BUSINESS' and target_id = v_biz_id;
  if v_private_docs is not null then
    raise exception 'SEC-13 FAIL: unrelated user read owner verification docs';
  end if;

  raise notice 'SEC-13 PASS';
end $$;

rollback;
