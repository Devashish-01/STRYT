-- Rolled-back verification for SEC-41
begin;
do $$
declare
  v_bad int;
begin
  select count(*) into v_bad
    from information_schema.role_table_grants
   where table_schema = 'public'
     and grantee in ('anon', 'authenticated', 'PUBLIC')
     and privilege_type in ('TRUNCATE', 'TRIGGER', 'REFERENCES')
     and table_name in ('users', 'businesses', 'appointments', 'poll_votes', 'stories');
  if v_bad > 0 then
    raise exception 'SEC-41 FAIL: found % remaining TRUNCATE/TRIGGER/REFERENCES grants', v_bad;
  end if;
end $$;
rollback;
