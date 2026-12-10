-- Rollback for 20261209010000_daily_customer_numbers.sql.
-- Removes daily customer numbers and order codes. The numbers are derived data (nothing
-- else references them), so dropping them loses no source of truth — but customers and
-- shops lose the #N / ST-XXXXXX they may have quoted. Ship the web build that no longer
-- selects queue_tokens.day_no BEFORE running this, or queue screens will fail to load.

drop trigger if exists zz_assign_day_number on public.appointments;
drop trigger if exists zz_assign_day_number on public.queue_tokens;
drop trigger if exists trg_guard_day_number_columns on public.appointments;
drop trigger if exists trg_guard_day_number_columns on public.queue_tokens;

drop function if exists public.tg_appointments_assign_day_number();
drop function if exists public.tg_queue_tokens_assign_day_number();
drop function if exists public.tg_guard_day_number_columns();
drop function if exists public.my_day_no_at(text);
drop function if exists public.assign_daily_customer_number(text, date, text);
drop function if exists public.new_order_code();

drop index if exists public.appointments_order_code_uq;
drop index if exists public.appointments_target_day_idx;
drop index if exists public.queue_tokens_business_day_idx;

alter table public.appointments
  drop column if exists order_code,
  drop column if exists day_seq,
  drop column if exists day_no,
  drop column if exists business_date;

alter table public.queue_tokens
  drop column if exists day_no,
  drop column if exists business_date;

drop table if exists public.daily_customer_numbers;
drop function if exists public.stryt_business_date(timestamptz);
