-- Rollback for 20261216101700_sec_17_pending_relocations_privacy.sql

drop trigger if exists zy_sync_pending_relocation on public.businesses;
drop function if exists private.sync_pending_relocation();
drop function if exists public.admin_pending_relocations();
drop function if exists public.admin_approve_relocation(text);
drop function if exists public.admin_reject_relocation(text, text);

update public.businesses b
   set pending_lat = lpr.pending_lat,
       pending_lng = lpr.pending_lng
  from public.listing_pending_relocations lpr
 where lpr.business_id = b.id;

drop table if exists public.listing_pending_relocations;
