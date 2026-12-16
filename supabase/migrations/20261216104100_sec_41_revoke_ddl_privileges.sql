-- SEC-41: Revoke unnecessary DDL/bulk privileges (TRUNCATE, TRIGGER, REFERENCES)
-- from public, anon, and authenticated across all public base tables and default privileges.

do $$
declare
  v_tbl record;
begin
  for v_tbl in
    select quote_ident(schemaname) || '.' || quote_ident(tablename) as fqname
      from pg_tables
     where schemaname = 'public'
  loop
    begin
      execute 'revoke truncate, trigger, references on table ' || v_tbl.fqname || ' from public, anon, authenticated';
    exception when insufficient_privilege then
      -- Skip extension-owned tables such as PostGIS spatial_ref_sys.
      null;
    end;
  end loop;
end $$;

alter default privileges in schema public
  revoke truncate, trigger, references on tables from public, anon, authenticated;
