-- Rollback for 20261216101400_sec_14_confirmed_phone_lookup.sql

drop function if exists public.auth_release_unconfirmed_phone(text);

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
   order by a.created_at
   limit 1;
$$;
revoke all on function public.auth_user_id_by_phone(text) from public, anon, authenticated;
grant execute on function public.auth_user_id_by_phone(text) to postgres, service_role;
