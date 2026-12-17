-- Rollback SEC-35
drop table if exists private.pg_invite_attempts;

create or replace function private.pg_make_invite_code()
returns text
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_i integer;
begin
  loop
    v_code := '';
    for v_i in 1..6 loop
      v_code := v_code || substr(v_chars, 1 + floor(random() * length(v_chars))::int, 1);
    end loop;
    exit when not exists (select 1 from public.pg_residents r where upper(r.invite_code) = v_code);
  end loop;
  return v_code;
end;
$$;
revoke all on function private.pg_make_invite_code() from public, anon, authenticated;

create or replace function public.pg_accept_stay_invite(
  p_resident_id uuid default null::uuid,
  p_invite_code text default null::text
)
returns pg_residents
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_uid text := (select auth.uid())::text;
  v_my_phone10 text;
  v_code text := upper(trim(coalesce(p_invite_code, '')));
  v_row public.pg_residents%rowtype;
begin
  if v_uid is null then raise exception 'UNAUTHENTICATED'; end if;
  select private.pg_normalize_phone_last10(u.phone) into v_my_phone10 from public.users u where u.id = v_uid;

  if p_resident_id is not null then
    select * into v_row from public.pg_residents where id = p_resident_id for update;
    if not found or v_row.status not in ('ACTIVE', 'NOTICE') then
      raise exception 'INVITE_NOT_FOUND';
    end if;
    if not (
      (v_row.user_id = v_uid and v_row.link_status in ('INVITED', 'LINKED'))
      or (v_row.user_id is null and length(coalesce(v_my_phone10, '')) = 10 and v_row.resident_phone = v_my_phone10)
      or (v_row.user_id is null and v_code <> '' and upper(coalesce(v_row.invite_code, '')) = v_code)
    ) then
      raise exception 'NOT_ALLOWED' using errcode = '42501';
    end if;
  elsif v_code <> '' then
    select * into v_row
    from public.pg_residents
    where upper(coalesce(invite_code, '')) = v_code
      and status in ('ACTIVE', 'NOTICE')
    for update;
    if not found then
      raise exception 'Invalid or expired PG join code';
    end if;
    if v_row.user_id is not null and v_row.user_id <> v_uid then
      raise exception 'This join code is already linked to another account';
    end if;
  else
    raise exception 'Provide an invite or join code';
  end if;

  if exists (
    select 1 from public.pg_residents r
    where r.business_id = v_row.business_id
      and r.user_id = v_uid
      and r.status in ('ACTIVE', 'NOTICE')
      and r.link_status = 'LINKED'
      and r.id <> v_row.id
  ) then
    raise exception 'You are already linked as an active resident in this PG';
  end if;

  update public.pg_residents
     set user_id = v_uid,
         link_status = 'LINKED',
         updated_at = now()
   where id = v_row.id
  returning * into v_row;

  return v_row;
end;
$function$;
revoke all on function public.pg_accept_stay_invite(uuid, text) from public, anon;
grant execute on function public.pg_accept_stay_invite(uuid, text) to authenticated, service_role;
