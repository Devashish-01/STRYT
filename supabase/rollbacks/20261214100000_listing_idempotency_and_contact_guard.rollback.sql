-- Rollback for 20261214100000_listing_idempotency_and_contact_guard.sql.
-- Dropping client_submission_id discards only retry bookkeeping; the app registers without it when it is absent.
-- Numbers already stored as +91XXXXXXXXXX stay that way (tel: links work with either form).

drop trigger if exists trg_validate_listing_contact on public.businesses;
drop trigger if exists trg_validate_listing_contact on public.providers;
drop function if exists public.guard_listing_contact();
drop function if exists private.stored_contact_number(text, text, boolean);
drop function if exists private.normalize_contact_number(text);
drop index if exists public.idx_businesses_owner_submission;
alter table public.businesses drop column if exists client_submission_id;
