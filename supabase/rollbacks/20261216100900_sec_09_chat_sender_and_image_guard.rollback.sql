-- Rollback for 20261216100900_sec_09_chat_sender_and_image_guard.sql

drop trigger if exists aa_guard_and_stamp_chat_message on public.messages;
drop function if exists private.guard_and_stamp_chat_message();
drop function if exists private.is_trusted_stryt_upload_url(text);
