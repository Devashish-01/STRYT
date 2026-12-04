create or replace function public.set_delivery_duty(p_on_duty boolean)
returns boolean language plpgsql security definer set search_path = public
as $$
declare
  v_uid text := auth.uid()::text;
  v_has_work boolean;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  if p_on_duty is null then raise exception 'A duty status is required.'; end if;

  select exists (
    select 1 from public.appointment_deliveries d
    where d.agent_user_id = v_uid and d.status in ('ASSIGNED', 'EN_ROUTE', 'ARRIVED')
  ) or exists (
    select 1 from public.delivery_batches b
    where b.agent_user_id = v_uid and b.status in ('PENDING_ACCEPTANCE', 'ACCEPTED', 'IN_PROGRESS')
  ) into v_has_work;

  if not p_on_duty and v_has_work then
    raise exception 'Finish your current delivery before going off duty.';
  end if;

  -- An existing assignment is enough to finish a run after a grant ends.
  -- New availability otherwise requires an eligible shop relationship.
  if p_on_duty and not v_has_work and not exists (
    select 1 from public.businesses b
    where b.owner_user_id = v_uid and b.delivery_enabled is true
  ) and not exists (
    select 1 from public.business_access_sessions s
    join public.businesses b on b.id = s.business_id and b.delivery_enabled is true
    where s.grantee_user_id = v_uid and s.status = 'ACTIVE'
      and (s.expires_at is null or s.expires_at > now())
      and 'delivery' = any(s.scopes)
      and private.business_session_available(s.source, s.terminal_auth_session_id, s.grantee_user_id)
  ) then
    raise exception 'Delivery access is required to go on duty.' using errcode = '42501';
  end if;

  insert into public.delivery_agent_duty (user_id, on_duty, updated_at)
  values (v_uid, p_on_duty, now())
  on conflict (user_id) do update set on_duty = excluded.on_duty, updated_at = now();
  return p_on_duty;
end;
$$;

revoke all on function public.set_delivery_duty(boolean) from public, anon;
grant execute on function public.set_delivery_duty(boolean) to authenticated;
