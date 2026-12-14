-- Restores what was live before 20261214160000. That brings back forged orders, queue places, reviews and listing
-- trust numbers through direct API writes, so re-apply the forward migration as soon as possible.
drop trigger if exists keep_server_owned_columns on public.businesses;
drop trigger if exists keep_server_owned_columns on public.providers;
drop trigger if exists keep_server_owned_columns on public.users;
drop trigger if exists keep_server_owned_columns on public.requests;
drop function if exists private.keep_server_owned_columns();

drop index if exists public.ratings_one_plain_per_listing;
drop trigger if exists aa_guard_rating_write on public.ratings;
drop function if exists private.guard_rating_write();

drop trigger if exists aa_guard_queue_token_client_columns on public.queue_tokens;
drop function if exists private.guard_queue_token_client_columns();

alter policy ins_vouches on public.vouches with check (from_user_id = (select auth.uid())::text);
alter policy ins_endorsements on public.endorsements with check (from_user_id = (select auth.uid())::text);

create policy write_user_stamps on public.user_stamps for all
  using (user_id = (select auth.uid())::text) with check (user_id = (select auth.uid())::text);
create policy soc_insert on public.societies for insert with check ((select auth.uid())::text = admin_user_id);
create policy soc_update on public.societies for update using ((select auth.uid())::text = admin_user_id);
create policy insert_society_members on public.society_members for insert
  with check (user_id = (select auth.uid())::text);
create policy mem_update on public.society_members for update to authenticated
  using ((select auth.uid())::text = (select s.admin_user_id from public.societies s where s.id = society_members.society_id)
    or public.is_society_admin(society_id, (select auth.uid())::text))
  with check (public.is_society_admin(society_id, (select auth.uid())::text));
create policy delete_society_members on public.society_members for delete to authenticated
  using (public.is_society_admin(society_id, (select auth.uid())::text));
create policy gp_insert on public.gate_passes for insert to authenticated with check (
  issued_by_user_id = (select auth.uid())::text and exists (
    select 1 from public.society_members sm where sm.society_id = gate_passes.society_id
      and sm.user_id = (select auth.uid())::text and sm.approved = true));

create policy appt_insert on public.appointments for insert to authenticated
  with check (customer_user_id = (select auth.uid())::text);
create policy ins_boosts on public.boosts for insert to authenticated
  with check (target_type = 'business' and exists (
    select 1 from public.businesses b where b.id = boosts.target_id and b.owner_user_id = (select auth.uid())::text));

create or replace function public.guard_appointment_state_columns()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if new.status            is distinct from old.status
  or new.payment_status    is distinct from old.payment_status
  or new.payment_amount    is distinct from old.payment_amount
  or new.package_price     is distinct from old.package_price
  or new.delivery_fee      is distinct from old.delivery_fee
  or new.cancelled_by      is distinct from old.cancelled_by
  or new.cash_collected_at is distinct from old.cash_collected_at
  or new.cash_settled_at   is distinct from old.cash_settled_at
  then
    raise exception 'APPOINTMENT_CHANGE_NEEDS_FUNCTION' using errcode = '42501',
      hint = 'Status and payment changes go through appointment_transition and the payment functions.';
  end if;
  return new;
end
$function$;
revoke all on function public.guard_appointment_state_columns() from public, anon, authenticated;
