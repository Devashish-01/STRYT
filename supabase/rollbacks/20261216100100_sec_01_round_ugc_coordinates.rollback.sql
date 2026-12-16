-- Rollback for 20261216100100_sec_01_round_ugc_coordinates.sql
-- Note: already-rounded existing rows cannot regain pre-rounding precision without restoring from backup.

drop trigger if exists aa_round_ugc_coordinates on public.requests;
drop trigger if exists aa_round_ugc_coordinates on public.community_posts;
drop trigger if exists aa_round_ugc_coordinates on public.stories;
drop function if exists private.round_ugc_coordinates();
