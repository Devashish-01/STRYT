-- Rollback for 20261216101200_sec_12_deletion_grace_period.sql

drop trigger if exists aa_guard_deletion_request_timestamps on public.profile_deletion_requests;
drop function if exists private.guard_deletion_request_timestamps();
