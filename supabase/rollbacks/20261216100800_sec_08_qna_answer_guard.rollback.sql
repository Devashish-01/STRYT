-- Rollback for 20261216100800_sec_08_qna_answer_guard.sql

drop trigger if exists aa_guard_business_qna_insert on public.business_qna;
drop function if exists private.guard_business_qna_insert();
