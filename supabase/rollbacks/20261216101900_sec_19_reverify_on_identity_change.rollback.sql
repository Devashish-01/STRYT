-- Rollback for 20261216101900_sec_19_reverify_on_identity_change.sql

create or replace function public.enforce_manual_verification_decision()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.role() is distinct from 'service_role' then
    if tg_op = 'INSERT' then
      if new.verification_status in ('APPROVED', 'REJECTED') then
        raise exception 'verification_status can only be set to % by the verification review service', new.verification_status;
      end if;
      if new.is_verified = true then
        raise exception 'is_verified can only be set by the verification review service';
      end if;
    else
      if new.verification_status is distinct from old.verification_status
         and new.verification_status in ('APPROVED', 'REJECTED') then
        raise exception 'verification_status can only be set to % by the verification review service', new.verification_status;
      end if;
      if new.is_verified is distinct from old.is_verified then
        raise exception 'is_verified can only be changed by the verification review service';
      end if;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.enforce_manual_verification_decision() from public, anon, authenticated;
