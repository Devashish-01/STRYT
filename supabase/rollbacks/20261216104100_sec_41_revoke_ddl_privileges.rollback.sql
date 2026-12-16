-- Rollback SEC-41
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
      execute 'grant truncate, trigger, references on table ' || v_tbl.fqname || ' to anon, authenticated';
    exception when insufficient_privilege then
      null;
    end;
  end loop;
end $$;
