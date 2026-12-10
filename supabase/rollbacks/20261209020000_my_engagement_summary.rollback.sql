-- Rollback for 20261209020000_my_engagement_summary.sql.
-- Safe in any order with the web build: the client shows every row when this call fails.
drop function if exists public.my_engagement_summary();
