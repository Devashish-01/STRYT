-- Daily customer numbers + permanent order codes.
--
-- Every shop (or provider) numbers its customers from #1 again each day, at midnight India
-- time. A customer keeps ONE number for the whole day at that shop: every order, booking
-- and queue token they place there that day shows the same #7, so the counter deals with
-- one person instead of several unrelated rows. Walk-ins the shop records have no account,
-- so each gets a fresh number.
--
-- Because #7 repeats every day, each order also gets a permanent code (ST-XXXXXX) for
-- refunds, disputes and support. The UPI payment note carries both.
--
-- Load: one indexed lookup + one small insert per new order, inside the insert transaction.
-- Numbers are handed out under a per-shop-per-day advisory lock, so two customers ordering
-- at the same instant can never get the same number. The trigger is named zz_* so it runs
-- after the existing BEFORE INSERT validation triggers (alphabetical order): a rejected
-- order never takes the lock or burns a number. Cancelled orders keep their number (a number
-- is never handed to a second person the same day).
--
-- The link table holds only a couple of days per shop (it prunes itself), so it never grows
-- with order history.
--
-- Clients never write these columns: insert triggers always overwrite them, and an update
-- guard rejects changes from app roles.

-- ── 1. Who has which number today ──────────────────────────────────────────────────────
create table if not exists public.daily_customer_numbers (
  target_id        text        not null,
  business_date    date        not null,
  day_no           integer     not null check (day_no > 0),
  customer_user_id text,                -- null for walk-ins recorded by the shop
  created_at       timestamptz not null default now(),
  primary key (target_id, business_date, day_no)
);

create unique index if not exists daily_customer_numbers_customer_uq
  on public.daily_customer_numbers (target_id, business_date, customer_user_id)
  where customer_user_id is not null;

-- Only SECURITY DEFINER functions below touch this table.
alter table public.daily_customer_numbers enable row level security;
revoke all on table public.daily_customer_numbers from public, anon, authenticated;

-- ── 2. Columns on orders and queue tokens ─────────────────────────────────────────────
alter table public.appointments
  add column if not exists business_date date,
  add column if not exists day_no integer,
  add column if not exists day_seq integer,
  add column if not exists order_code text;

alter table public.queue_tokens
  add column if not exists business_date date,
  add column if not exists day_no integer;

create unique index if not exists appointments_order_code_uq on public.appointments (order_code);
create index if not exists appointments_target_day_idx on public.appointments (target_id, business_date, day_no);
create index if not exists queue_tokens_business_day_idx on public.queue_tokens (business_id, business_date, day_no);

-- ── 3. Helpers ──────────────────────────────────────────────────────────────────────────

-- The India-time calendar day a moment belongs to.
create or replace function public.stryt_business_date(p_at timestamptz)
returns date
language sql
immutable
set search_path = public
as $$
  select (p_at at time zone 'Asia/Kolkata')::date
$$;
revoke all on function public.stryt_business_date(timestamptz) from public, anon;
grant execute on function public.stryt_business_date(timestamptz) to authenticated, service_role;

-- The customer's number at a shop on a day: the existing one, or the next free one.
-- p_customer_user_id null = walk-in, always a fresh number.
create or replace function public.assign_daily_customer_number(
  p_target_id text,
  p_business_date date,
  p_customer_user_id text
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_no integer;
begin
  if p_target_id is null or p_business_date is null then
    return null;
  end if;

  -- Serialise number allocation for this shop+day only.
  perform pg_advisory_xact_lock(hashtext('daily_no|' || p_target_id || '|' || p_business_date::text));

  if p_customer_user_id is not null then
    select d.day_no into v_no
      from public.daily_customer_numbers d
     where d.target_id = p_target_id
       and d.business_date = p_business_date
       and d.customer_user_id = p_customer_user_id;
    if v_no is not null then
      return v_no;
    end if;
  end if;

  select coalesce(max(d.day_no), 0) + 1 into v_no
    from public.daily_customer_numbers d
   where d.target_id = p_target_id
     and d.business_date = p_business_date;

  insert into public.daily_customer_numbers (target_id, business_date, day_no, customer_user_id)
  values (p_target_id, p_business_date, v_no, p_customer_user_id);

  -- Self-cleaning: the shop's first number of a day clears its rows from before yesterday
  -- (measured from TODAY, never from the order's date — a first booking for next week must
  -- not wipe today's numbers). Orders keep their numbers; only the customer<->number link
  -- (personal data, needed only while the day is live) goes.
  if v_no = 1 then
    delete from public.daily_customer_numbers d
     where d.target_id = p_target_id
       and d.business_date < public.stryt_business_date(now()) - 1;
  end if;

  return v_no;
end
$$;
revoke all on function public.assign_daily_customer_number(text, date, text) from public, anon, authenticated;

-- A permanent, human-typeable order code: ST- + 6 chars of Crockford base32
-- (no I, L, O, U). ~1 billion combinations; the unique index backs the retry.
create or replace function public.new_order_code()
returns text
language plpgsql
volatile
set search_path = public
as $$
declare
  v_alphabet constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  v_code text;
  i integer;
begin
  loop
    v_code := 'ST-';
    for i in 1..6 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * 32)::integer, 1);
    end loop;
    exit when not exists (select 1 from public.appointments a where a.order_code = v_code);
  end loop;
  return v_code;
end
$$;
revoke all on function public.new_order_code() from public, anon, authenticated;

-- ── 4. Insert triggers ──────────────────────────────────────────────────────────────────
create or replace function public.tg_appointments_assign_day_number()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_customer text;
begin
  new.business_date := public.stryt_business_date(coalesce(new.scheduled_for, now()));
  -- A walk-in recorded by the shop is stored under the shop user's id, so it is not a
  -- customer identity: give it its own number.
  v_customer := case when coalesce(new.is_walk_in, false) then null else new.customer_user_id end;
  new.day_no := public.assign_daily_customer_number(new.target_id, new.business_date, v_customer);

  if v_customer is null then
    new.day_seq := 1;
  else
    select count(*) + 1 into new.day_seq
      from public.appointments a
     where a.target_id = new.target_id
       and a.business_date = new.business_date
       and a.day_no = new.day_no;
  end if;

  new.order_code := public.new_order_code();
  return new;
end
$$;
revoke all on function public.tg_appointments_assign_day_number() from public, anon, authenticated;

drop trigger if exists zz_assign_day_number on public.appointments;
create trigger zz_assign_day_number
  before insert on public.appointments
  for each row execute function public.tg_appointments_assign_day_number();

create or replace function public.tg_queue_tokens_assign_day_number()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.business_date := public.stryt_business_date(coalesce(new.created_at, now()));
  new.day_no := public.assign_daily_customer_number(new.business_id, new.business_date, new.customer_user_id);
  return new;
end
$$;
revoke all on function public.tg_queue_tokens_assign_day_number() from public, anon, authenticated;

drop trigger if exists zz_assign_day_number on public.queue_tokens;
create trigger zz_assign_day_number
  before insert on public.queue_tokens
  for each row execute function public.tg_queue_tokens_assign_day_number();

-- ── 5. Numbers are read-only to the app ─────────────────────────────────────────────────
create or replace function public.tg_guard_day_number_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if new.business_date is distinct from old.business_date
  or new.day_no        is distinct from old.day_no
  or (TG_TABLE_NAME = 'appointments' and (
        (to_jsonb(new) ->> 'day_seq')    is distinct from (to_jsonb(old) ->> 'day_seq')
     or (to_jsonb(new) ->> 'order_code') is distinct from (to_jsonb(old) ->> 'order_code')))
  then
    raise exception 'ORDER_NUMBER_IMMUTABLE' using errcode = '42501',
      hint = 'Daily numbers and order codes are assigned by the database.';
  end if;
  return new;
end
$$;
revoke all on function public.tg_guard_day_number_columns() from public, anon, authenticated;

drop trigger if exists trg_guard_day_number_columns on public.appointments;
create trigger trg_guard_day_number_columns
  before update on public.appointments
  for each row execute function public.tg_guard_day_number_columns();

drop trigger if exists trg_guard_day_number_columns on public.queue_tokens;
create trigger trg_guard_day_number_columns
  before update on public.queue_tokens
  for each row execute function public.tg_guard_day_number_columns();

-- ── 6. Number for the UPI note before the order exists ("buy in place") ──────────────────
-- Same customer, same shop, same day → same number, so calling this from the pay screen and
-- then placing the order agree. Only works for a real, live listing.
create or replace function public.my_day_no_at(p_target_id text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
begin
  if v_uid is null then
    raise exception 'UNAUTHENTICATED' using errcode = '42501';
  end if;
  if not exists (select 1 from public.businesses b where b.id = p_target_id)
     and not exists (select 1 from public.providers p where p.id = p_target_id) then
    raise exception 'TARGET_NOT_FOUND' using errcode = 'P0002';
  end if;
  return public.assign_daily_customer_number(p_target_id, public.stryt_business_date(now()), v_uid);
end
$$;
revoke all on function public.my_day_no_at(text) from public, anon;
grant execute on function public.my_day_no_at(text) to authenticated;

-- ── 7. Backfill existing rows (oldest first, so numbering follows arrival order) ─────────
do $backfill$
declare
  r record;
  v_customer text;
begin
  for r in
    select a.id, a.target_id, a.customer_user_id, a.is_walk_in, a.scheduled_for, a.created_at
      from public.appointments a
     where a.day_no is null
     order by public.stryt_business_date(a.scheduled_for), a.created_at nulls first, a.id
  loop
    v_customer := case when coalesce(r.is_walk_in, false) then null else r.customer_user_id end;
    update public.appointments a
       set business_date = public.stryt_business_date(r.scheduled_for),
           day_no = public.assign_daily_customer_number(r.target_id, public.stryt_business_date(r.scheduled_for), v_customer),
           order_code = coalesce(a.order_code, public.new_order_code())
     where a.id = r.id;
  end loop;

  update public.appointments a
     set day_seq = s.seq
    from (
      select id, row_number() over (
               partition by target_id, business_date, day_no
               order by created_at nulls first, id) as seq
        from public.appointments
    ) s
   where s.id = a.id and a.day_seq is null;

  for r in
    select q.id, q.business_id, q.customer_user_id, q.created_at
      from public.queue_tokens q
     where q.day_no is null
     order by q.created_at, q.id
  loop
    update public.queue_tokens q
       set business_date = public.stryt_business_date(r.created_at),
           day_no = public.assign_daily_customer_number(r.business_id, public.stryt_business_date(r.created_at), r.customer_user_id)
     where q.id = r.id;
  end loop;
end
$backfill$;

alter table public.appointments
  alter column business_date set not null,
  alter column day_no set not null,
  alter column day_seq set not null,
  alter column order_code set not null;

alter table public.queue_tokens
  alter column business_date set not null,
  alter column day_no set not null;
