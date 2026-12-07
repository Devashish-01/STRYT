-- Phase 2: PG Setup profile column + fix broken column references in notify_admins_business_pending()
-- 1. Add public.businesses.stay_profile (JSONB object storing PG/Hostel configuration: gender type, meals, amenities, defaults, rules).
-- 2. Fix notify_admins_business_pending() trigger function which referenced non-existent new.category and new.cover_url columns.

alter table public.businesses
  add column if not exists stay_profile jsonb default null;

alter table public.businesses
  drop constraint if exists businesses_stay_profile_object_check;

alter table public.businesses
  add constraint businesses_stay_profile_object_check
  check (stay_profile is null or jsonb_typeof(stay_profile) = 'object');

create or replace function public.notify_admins_business_pending()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin record;
begin
  if new.status is distinct from 'PENDING' then
    return new;
  end if;
  if TG_OP = 'UPDATE' and old.status is not distinct from 'PENDING' then
    return new;
  end if;

  for v_admin in
    select id from public.users where 'admin' = any(roles)
  loop
    begin
      insert into public.notifications (
        user_id, type, title, body, deep_link, entity_type, entity_id, metadata
      ) values (
        v_admin.id,
        'ADMIN_REVIEW_QUEUE',
        'Business awaiting review: ' || coalesce(new.name, 'Store'),
        coalesce(new.name, 'A business') ||
          coalesce(' · ' || nullif(new.city, ''), '') ||
          ' is waiting for admin verification.',
        '/admin',
        'BUSINESS',
        new.id,
        jsonb_build_object(
          'businessName', new.name,
          'category', coalesce(nullif(new.sub_category, ''), new.category_name),
          'imageUrl', new.cover_image,
          'targetId', new.id,
          'targetType', 'BUSINESS',
          'statusPill', 'Pending Approval',
          'tone', 'warning',
          'actions', jsonb_build_array('REVIEW_BUSINESS', 'VIEW_ADMIN')
        )
      );
    exception when others then
      null;
    end;
  end loop;

  return new;
end
$$;

revoke all on function public.notify_admins_business_pending() from public, anon;

notify pgrst, 'reload schema';
