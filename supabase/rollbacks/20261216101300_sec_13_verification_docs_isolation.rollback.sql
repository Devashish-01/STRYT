-- Rollback for 20261216101300_sec_13_verification_docs_isolation.sql

drop trigger if exists aa_validate_verification_docs on public.businesses;
drop trigger if exists aa_validate_verification_docs on public.providers;
drop trigger if exists zy_sync_verification_docs on public.businesses;
drop trigger if exists zy_sync_verification_docs on public.providers;
drop trigger if exists zy_cleanup_verification_docs on public.businesses;
drop trigger if exists zy_cleanup_verification_docs on public.providers;

update public.businesses b
   set verification_documents = coalesce(d.verification_documents, '{}'::text[]),
       verification_document_url = d.verification_document_url
  from public.listing_verification_docs d
 where d.target_type = 'BUSINESS' and d.target_id = b.id;

update public.providers p
   set verification_documents = coalesce(d.verification_documents, '{}'::text[]),
       verification_document_url = d.verification_document_url
  from public.listing_verification_docs d
 where d.target_type = 'PROVIDER' and d.target_id = p.id;

drop function if exists private.cleanup_verification_docs_on_delete();
drop function if exists private.sync_verification_docs();
drop function if exists private.validate_verification_docs();
drop function if exists private.is_owned_verification_doc_path(text, text);
drop table if exists public.listing_verification_docs;
