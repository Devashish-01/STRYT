-- Rollback for 20261217100200_sec_18_upi_id_masking_and_payment_rpc.sql (written as 20261216101800)

drop function if exists public.set_listing_upi(text, text, text);
drop function if exists public.get_payment_upi_destination(text, text, text, text);
drop table if exists private.upi_lookup_log;

update public.businesses b
   set upi_id = lpc.upi_id
  from public.listing_private_contacts lpc
 where lpc.target_type = 'BUSINESS' and lpc.target_id = b.id and lpc.upi_id is not null;

update public.providers p
   set upi_id = lpc.upi_id
  from public.listing_private_contacts lpc
 where lpc.target_type = 'PROVIDER' and lpc.target_id = p.id and lpc.upi_id is not null;
