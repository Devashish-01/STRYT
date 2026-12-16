-- SEC-11: Freeze switch_pin_hash, seller password hashes, and recovery Q&A columns on public.users
-- against direct client INSERT/UPDATE in private.keep_server_owned_columns().
-- Kept SECURITY INVOKER so SECURITY DEFINER RPCs (set_switch_pin, set_business_login, etc.) continue working.

create or replace function private.keep_server_owned_columns()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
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
      new.switch_pin_hash := null;
      new.business_password_hash := null;
      new.provider_password_hash := null;
      new.business_recovery_question_id := null;
      new.business_recovery_question_text := null;
      new.business_recovery_answer_hash := null;
      new.provider_recovery_question_id := null;
      new.provider_recovery_question_text := null;
      new.provider_recovery_answer_hash := null;
    else
      new.rating_avg := old.rating_avg;
      new.rating_count := old.rating_count;
      new.admin_login_id := old.admin_login_id;
      new.switch_pin_hash := old.switch_pin_hash;
      new.business_password_hash := old.business_password_hash;
      new.provider_password_hash := old.provider_password_hash;
      new.business_recovery_question_id := old.business_recovery_question_id;
      new.business_recovery_question_text := old.business_recovery_question_text;
      new.business_recovery_answer_hash := old.business_recovery_answer_hash;
      new.provider_recovery_question_id := old.provider_recovery_question_id;
      new.provider_recovery_question_text := old.provider_recovery_question_text;
      new.provider_recovery_answer_hash := old.provider_recovery_answer_hash;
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
end;
$$;
revoke all on function private.keep_server_owned_columns() from public, anon, authenticated;
