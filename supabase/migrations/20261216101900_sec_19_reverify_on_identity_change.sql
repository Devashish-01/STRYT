-- SEC-19: Strip the verified badge and require fresh manual verification whenever a verified
-- business or provider changes core public identity fields (name, category, cover/avatar, or gallery).

create or replace function public.enforce_manual_verification_decision()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_identity_changed boolean := false;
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

      if not public.is_admin()
         and (coalesce(old.is_verified, false) = true or old.verification_status = 'APPROVED') then
        if tg_table_name = 'businesses' then
          v_identity_changed := (new.name is distinct from old.name)
            or (new.category_id is distinct from old.category_id)
            or (new.sub_category is distinct from old.sub_category)
            or (new.cover_image is distinct from old.cover_image)
            or (new.gallery is distinct from old.gallery);
        elsif tg_table_name = 'providers' then
          v_identity_changed := (new.display_name is distinct from old.display_name)
            or (new.category_id is distinct from old.category_id)
            or (new.sub_category is distinct from old.sub_category)
            or (new.avatar is distinct from old.avatar);
        end if;

        if v_identity_changed then
          new.is_verified := false;
          if new.verification_status is distinct from 'UNDER_REVIEW' then
            new.verification_status := 'NONE';
          end if;
          new.verification_reviewed_at := null;
          new.verification_reviewed_by := null;
        end if;
      end if;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.enforce_manual_verification_decision() from public, anon, authenticated;
