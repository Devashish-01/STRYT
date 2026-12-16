-- Rollback for 20261216100500_sec_05_chat_participant_freeze.sql

drop trigger if exists aa_guard_conversation_identity on public.conversations;
drop function if exists private.guard_conversation_identity();
