-- 01_backup_in_database.sql — run FIRST on the target project (staging rehearsal first, then production).
-- Copies every table across public (except spatial_ref_sys), private, and stryt_plans plus auth.users and
-- auth.identities into schema wipe_backup_20261216. Revokes access from public, anon, and authenticated.
-- Contains personal data: drop 30 days after verification (`drop schema wipe_backup_20261216 cascade;`).

begin;

drop schema if exists wipe_backup_20261216 cascade;
create schema wipe_backup_20261216;
revoke all on schema wipe_backup_20261216 from public, anon, authenticated;

do $$
declare t record;
begin
  for t in
    select tablename from pg_tables
    where schemaname = 'public' and tablename <> 'spatial_ref_sys'
    order by tablename
  loop
    execute format('create table wipe_backup_20261216.%I as table public.%I', t.tablename, t.tablename);
    execute format('revoke all on table wipe_backup_20261216.%I from public, anon, authenticated', t.tablename);
  end loop;

  for t in
    select tablename from pg_tables
    where schemaname = 'private'
    order by tablename
  loop
    execute format('create table wipe_backup_20261216.%I as table private.%I', 'private__' || t.tablename, t.tablename);
    execute format('revoke all on table wipe_backup_20261216.%I from public, anon, authenticated', 'private__' || t.tablename);
  end loop;

  for t in
    select tablename from pg_tables
    where schemaname = 'stryt_plans'
    order by tablename
  loop
    execute format('create table wipe_backup_20261216.%I as table stryt_plans.%I', 'stryt_plans__' || t.tablename, t.tablename);
    execute format('revoke all on table wipe_backup_20261216.%I from public, anon, authenticated', 'stryt_plans__' || t.tablename);
  end loop;
end $$;

create table wipe_backup_20261216._auth_users      as select * from auth.users;
create table wipe_backup_20261216._auth_identities as select * from auth.identities;
revoke all on table wipe_backup_20261216._auth_users      from public, anon, authenticated;
revoke all on table wipe_backup_20261216._auth_identities from public, anon, authenticated;

-- Verify every copied table count matches its source exactly before committing.
do $$
declare
  r record;
  v_src bigint;
  v_bak bigint;
begin
  for r in
    select 'public' as sch, tablename as src_tbl, tablename as bak_tbl
    from pg_tables where schemaname = 'public' and tablename <> 'spatial_ref_sys'
    union all
    select 'private', tablename, 'private__' || tablename
    from pg_tables where schemaname = 'private'
    union all
    select 'stryt_plans', tablename, 'stryt_plans__' || tablename
    from pg_tables where schemaname = 'stryt_plans'
  loop
    execute format('select count(*) from %I.%I', r.sch, r.src_tbl) into v_src;
    execute format('select count(*) from wipe_backup_20261216.%I', r.bak_tbl) into v_bak;
    if v_src is distinct from v_bak then
      raise exception 'Backup count mismatch for %.%: src=% bak=%', r.sch, r.src_tbl, v_src, v_bak;
    end if;
  end loop;

  if (select count(*) from auth.users) is distinct from (select count(*) from wipe_backup_20261216._auth_users) then
    raise exception 'Backup count mismatch for auth.users';
  end if;
  if (select count(*) from auth.identities) is distinct from (select count(*) from wipe_backup_20261216._auth_identities) then
    raise exception 'Backup count mismatch for auth.identities';
  end if;
end $$;

select 'public.' || t.tablename as table_name,
       (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', t.tablename), false, true, '')))[1]::text::int as source_rows,
       (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from wipe_backup_20261216.%I', t.tablename), false, true, '')))[1]::text::int as backup_rows
from pg_tables t
where t.schemaname = 'public' and t.tablename <> 'spatial_ref_sys'
union all
select 'private.' || t.tablename,
       (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from private.%I', t.tablename), false, true, '')))[1]::text::int,
       (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from wipe_backup_20261216.%I', 'private__' || t.tablename), false, true, '')))[1]::text::int
from pg_tables t
where t.schemaname = 'private'
union all
select 'stryt_plans.' || t.tablename,
       (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from stryt_plans.%I', t.tablename), false, true, '')))[1]::text::int,
       (xpath('/row/c/text()', query_to_xml(format('select count(*) from wipe_backup_20261216.%I', 'stryt_plans__' || t.tablename), false, true, '')))[1]::text::int
from pg_tables t
where t.schemaname = 'stryt_plans'
order by source_rows desc, table_name;

commit;
