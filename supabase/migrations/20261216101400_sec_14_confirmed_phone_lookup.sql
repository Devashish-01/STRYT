-- SEC-14: Require phone_confirmed_at IS NOT NULL when resolving Supabase auth user by phone,
-- and provide a service_role-only helper to release stale unconfirmed phone claims after Firebase OTP proof.

create or replace function public.auth_user_id_by_phone(p_phone text)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select a.id::text
    from auth.users a
   where nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '') is not null
     and a.phone = regexp_replace(p_phone, '\D', '', 'g')
     and a.phone_confirmed_at is not null
   order by a.created_at
   limit 1;
$$;
revoke all on function public.auth_user_id_by_phone(text) from public, anon, authenticated;
grant execute on function public.auth_user_id_by_phone(text) to service_role;

create or replace function public.auth_release_unconfirmed_phone(p_phone text)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_digits text := nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '');
  v_released integer := 0;
begin
  if v_digits is null then return 0; end if;

  update auth.users
     set phone = null,
         phone_change = '',
         updated_at = now()
   where phone = v_digits
     and phone_confirmed_at is null;
  get diagnostics v_released = row_count;
  return v_released;
end;
$$;
revoke all on function public.auth_release_unconfirmed_phone(text) from public, anon, authenticated;
grant execute on function public.auth_release_unconfirmed_phone(text) to service_role;
