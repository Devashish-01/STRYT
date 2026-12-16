-- Rollback for 20261216101100_sec_11_user_secret_columns_freeze.sql
-- Restores the prior users branch of private.keep_server_owned_columns() from 20261214160000.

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
end;
$$;
revoke all on function private.keep_server_owned_columns() from public, anon, authenticated;
