-- Orders, places in line, reviews and listing trust numbers are created or changed only the way the app does it.
-- Apply after 20261214150000.
--
-- Found by auditing what a signed-in account can write straight through the API, bypassing the app:
--  * appt_insert let anyone insert an order with any status, payment state, price and shop. A forged "completed and
--    paid" order showed up in that shop's earnings and unlocked a "verified" review. Every app path creates orders
--    through appointment_create, the walk-in functions or reschedule_appointment (all SECURITY DEFINER).
--  * Staff and owners could move an order to another shop or customer, or rewrite collected cash, with a plain update.
--  * A queue join could arrive already served and paid, or backdated to jump the line.
--  * A review could be written for your own shop, repeated to push a rating up or down, moved to another shop,
--    marked "verified booking" by the app, or carry an "owner reply" the owner never wrote.
--  * Anyone could set their own rating and rating count, and owners could also set views, "featured", "promoted",
--    pro period and lead credits, or boost themselves for free by inserting a boost row.
-- Server functions, cron jobs and the service role run as their owner and are not affected.

-- ── Orders ──────────────────────────────────────────────────────────────────
drop policy if exists appt_insert on public.appointments;

-- 20261012's guard, extended to who the order is between and the money the shop has collected.
create or replace function public.guard_appointment_state_columns()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if new.status                  is distinct from old.status
  or new.payment_status          is distinct from old.payment_status
  or new.payment_amount          is distinct from old.payment_amount
  or new.payment_method          is distinct from old.payment_method
  or new.payment_reference       is distinct from old.payment_reference
  or new.package_price           is distinct from old.package_price
  or new.delivery_fee            is distinct from old.delivery_fee
  or new.cancelled_by            is distinct from old.cancelled_by
  or new.cash_collected_at       is distinct from old.cash_collected_at
  or new.cash_settled_at         is distinct from old.cash_settled_at
  or new.cash_collected_amount   is distinct from old.cash_collected_amount
  or new.cash_outstanding_amount is distinct from old.cash_outstanding_amount
  or new.target_type             is distinct from old.target_type
  or new.target_id               is distinct from old.target_id
  or new.target_owner_user_id    is distinct from old.target_owner_user_id
  or new.customer_user_id        is distinct from old.customer_user_id
  or new.created_at              is distinct from old.created_at
  then
    raise exception 'APPOINTMENT_CHANGE_NEEDS_FUNCTION' using errcode = '42501',
      hint = 'Status and payment changes go through appointment_transition and the payment functions.';
  end if;
  return new;
end
$function$;
revoke all on function public.guard_appointment_state_columns() from public, anon, authenticated;

-- ── Places in line ──────────────────────────────────────────────────────────
create or replace function private.guard_queue_token_client_columns()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if tg_op = 'INSERT' then
    -- A new place in line starts waiting, unpaid and now, whatever the request says.
    new.status := 'WAITING';
    new.payment_status := 'UNPAID';
    new.payment_method := null;
    new.payment_amount := null;
    new.payment_reference := null;
    new.arrived_at := null;
    new.closed_reason := null;
    new.created_at := now();
  else
    new.created_at := old.created_at;
  end if;
  return new;
end $$;
revoke all on function private.guard_queue_token_client_columns() from public, anon, authenticated;

-- "aa_" so it runs before the day-number and queue-open triggers read the row.
drop trigger if exists aa_guard_queue_token_client_columns on public.queue_tokens;
create trigger aa_guard_queue_token_client_columns
  before insert or update on public.queue_tokens
  for each row execute function private.guard_queue_token_client_columns();

-- ── Reviews ─────────────────────────────────────────────────────────────────
create or replace function private.guard_rating_write()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare
  v_job public.agreements%rowtype;
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;

  if tg_op = 'UPDATE' then
    if new.rater_user_id is distinct from old.rater_user_id
    or new.ratee_type    is distinct from old.ratee_type
    or new.ratee_id      is distinct from old.ratee_id
    or new.agreement_id  is distinct from old.agreement_id then
      raise exception 'RATING_CANNOT_MOVE' using errcode = '42501';
    end if;
    if new.owner_reply is distinct from old.owner_reply or new.owner_reply_at is distinct from old.owner_reply_at then
      raise exception 'RATING_REPLY_NOT_YOURS' using errcode = '42501';
    end if;
    new.created_at := old.created_at;
  else
    if new.owner_reply is not null or new.owner_reply_at is not null then
      raise exception 'RATING_REPLY_NOT_YOURS' using errcode = '42501';
    end if;
    new.created_at := now();

    if (new.ratee_type = 'USER' and new.ratee_id = new.rater_user_id)
    or (new.ratee_type = 'BUSINESS' and exists (
          select 1 from public.businesses b where b.id = new.ratee_id and b.owner_user_id = new.rater_user_id))
    or (new.ratee_type = 'PROVIDER' and exists (
          select 1 from public.providers p where p.id = new.ratee_id and p.user_id = new.rater_user_id)) then
      raise exception 'RATING_OWN_PROFILE' using errcode = '42501';
    end if;

    if new.agreement_id is null then
      -- A person is rated only for a job done with them; shops and providers take reviews from anyone.
      if new.ratee_type = 'USER' then
        raise exception 'RATING_NEEDS_JOB' using errcode = '42501';
      end if;
    else
      -- A job review: the job is complete, the writer was on it, and the target is the other side of it.
      select * into v_job from public.agreements a where a.id = new.agreement_id and a.status = 'COMPLETED';
      if not found or not coalesce(
           (v_job.requester_user_id = new.rater_user_id and (
              (new.ratee_type = 'USER' and new.ratee_id = v_job.responder_user_id)
              or (v_job.responder_type in ('business', 'provider')
                  and new.ratee_type = upper(v_job.responder_type) and new.ratee_id = v_job.responder_entity_id)))
           or ((v_job.responder_user_id = new.rater_user_id
                or (v_job.responder_type = 'business'
                    and public.has_business_scope(v_job.responder_entity_id, new.rater_user_id, 'leads')))
               and new.ratee_type = 'USER' and new.ratee_id = v_job.requester_user_id), false) then
        raise exception 'RATING_NEEDS_JOB' using errcode = '42501';
      end if;
    end if;
  end if;

  -- The database, not the app, says whether the writer really booked here.
  new.is_verified_booking := coalesce(new.ratee_type in ('BUSINESS', 'PROVIDER'), false) and exists (
    select 1 from public.appointments a
     where a.customer_user_id = new.rater_user_id and a.target_type = new.ratee_type
       and a.target_id = new.ratee_id and a.status = 'COMPLETED');
  return new;
end $$;
revoke all on function private.guard_rating_write() from public, anon, authenticated;

drop trigger if exists aa_guard_rating_write on public.ratings;
create trigger aa_guard_rating_write
  before insert or update on public.ratings
  for each row execute function private.guard_rating_write();

-- One review per person for a shop or provider. Job reviews stay separate (ratings_one_per_agreement).
create unique index if not exists ratings_one_plain_per_listing
  on public.ratings (rater_user_id, ratee_type, ratee_id) where agreement_id is null;

-- ── Numbers the server keeps ────────────────────────────────────────────────
-- Ratings are recomputed by triggers and counters by functions; the app never writes these directly.
create or replace function private.keep_server_owned_columns()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if public.is_admin() then return new; end if;

  if tg_table_name = 'businesses' then
    if tg_op = 'INSERT' then
      new.rating_avg := 0;      new.rating_count := 0;
      new.view_count := 0;      new.call_count := 0;      new.directions_count := 0;
      new.is_featured := false; new.is_boosted := false;  new.boosted_until := null;
      new.pro_until := null;    new.lead_credits := 0;
    else
      new.rating_avg := old.rating_avg;     new.rating_count := old.rating_count;
      new.view_count := old.view_count;     new.call_count := old.call_count;
      new.directions_count := old.directions_count;
      new.is_featured := old.is_featured;   new.is_boosted := old.is_boosted;
      new.boosted_until := old.boosted_until;
      new.pro_until := old.pro_until;       new.lead_credits := old.lead_credits;
    end if;
  elsif tg_table_name = 'providers' then
    if tg_op = 'INSERT' then
      new.rating_avg := 0; new.rating_count := 0; new.view_count := 0; new.jobs_done := 0; new.lead_credits := 0;
    else
      new.rating_avg := old.rating_avg;   new.rating_count := old.rating_count;
      new.view_count := old.view_count;   new.jobs_done := old.jobs_done;
      new.lead_credits := old.lead_credits;
    end if;
  elsif tg_table_name = 'users' then
    if tg_op = 'INSERT' then
      new.rating_avg := 0; new.rating_count := 0; new.admin_login_id := null;
    else
      new.rating_avg := old.rating_avg; new.rating_count := old.rating_count;
      new.admin_login_id := old.admin_login_id;
    end if;
  elsif tg_table_name = 'requests' then
    if tg_op = 'INSERT' then
      new.view_count := 0; new.me_too_count := 0; new.proposal_count := 0;
      new.is_boosted := false; new.group_agreement_id := null;
    else
      new.view_count := old.view_count; new.me_too_count := old.me_too_count;
      new.proposal_count := old.proposal_count;
      new.is_boosted := old.is_boosted; new.group_agreement_id := old.group_agreement_id;
    end if;
  end if;
  return new;
end $$;
revoke all on function private.keep_server_owned_columns() from public, anon, authenticated;

drop trigger if exists keep_server_owned_columns on public.businesses;
create trigger keep_server_owned_columns before insert or update on public.businesses
  for each row execute function private.keep_server_owned_columns();
drop trigger if exists keep_server_owned_columns on public.providers;
create trigger keep_server_owned_columns before insert or update on public.providers
  for each row execute function private.keep_server_owned_columns();
drop trigger if exists keep_server_owned_columns on public.users;
create trigger keep_server_owned_columns before insert or update on public.users
  for each row execute function private.keep_server_owned_columns();
drop trigger if exists keep_server_owned_columns on public.requests;
create trigger keep_server_owned_columns before insert or update on public.requests
  for each row execute function private.keep_server_owned_columns();

-- No app screen creates boosts, and a boost row was never tied to a payment.
drop policy if exists ins_boosts on public.boosts;

-- ── Stamps and societies nobody can set up in the app ───────────────────────
-- Societies have no screens and stamps come only from increment_stamp (which checks the caller), so direct writes are
-- just a way to give yourself stamps or to join any society as an approved admin. Reads stay as they were.
-- Points, payment and subscription tables already have client writes revoked.
drop policy if exists write_user_stamps on public.user_stamps;
drop policy if exists soc_insert on public.societies;
drop policy if exists soc_update on public.societies;
drop policy if exists insert_society_members on public.society_members;
drop policy if exists mem_update on public.society_members;
drop policy if exists delete_society_members on public.society_members;
drop policy if exists gp_insert on public.gate_passes;

-- ── No vouching for yourself ────────────────────────────────────────────────
alter policy ins_vouches on public.vouches with check (
  from_user_id = (select auth.uid())::text and not exists (
    select 1 from public.providers p where p.id = vouches.provider_id and p.user_id = vouches.from_user_id));
alter policy ins_endorsements on public.endorsements with check (
  from_user_id = (select auth.uid())::text and not exists (
    select 1 from public.providers p where p.id = endorsements.provider_id and p.user_id = endorsements.from_user_id));
