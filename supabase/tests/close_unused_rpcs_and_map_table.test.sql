-- Behaviour test for 20261214130000_close_unused_rpcs_and_map_table.sql. Run AFTER the migration.
-- Runs entirely inside one transaction that ends in an error, so nothing is saved.
-- Passing looks like:  ERROR: ALL_CLOSED_RPC_CHECKS_PASSED
create or replace function pg_temp.chk(p_ok boolean, p_msg text) returns void language plpgsql as $f$
begin
  if p_ok is not true then raise exception 'CHECK FAILED: %', p_msg; end if;
end $f$;

create or replace function pg_temp.refused(p_sql text) returns boolean language plpgsql as $f$
begin
  execute p_sql;
  return false;
exception when insufficient_privilege then
  return true;
end $f$;

do $$
declare
  f text;
begin
  set local role authenticated;
  perform pg_temp.chk(pg_temp.refused('delete from public.spatial_ref_sys where false'), 'no deletes from spatial_ref_sys');
  perform pg_temp.chk(pg_temp.refused('update public.spatial_ref_sys set auth_name = auth_name where false'), 'no updates');
  perform pg_temp.chk((select count(*) from public.spatial_ref_sys where srid = 4326) = 1, 'reading still works');
  -- Geography distance and a transform both read spatial_ref_sys.
  perform pg_temp.chk(st_dwithin(st_makepoint(75.86, 22.72)::geography, st_makepoint(75.87, 22.72)::geography, 2000),
    'distance queries still work');
  perform pg_temp.chk(st_x(st_transform(st_setsrid(st_makepoint(75.86, 22.72), 4326), 3857)) is not null,
    'transforms still work');
  reset role;

  set local role anon;
  perform pg_temp.chk(pg_temp.refused('delete from public.spatial_ref_sys where false'), 'no anonymous deletes');
  reset role;

  foreach f in array array[
    'public._verify_entity_password(text,text,text)',
    'public.broadcast_new_listing(text,text)',
    'public.broadcast_offer_to_nearby(text,double precision)',
    'public.notify_agreement_confirm(text,text)'
  ] loop
    perform pg_temp.chk(not has_function_privilege('authenticated', f, 'execute'), f || ' is closed to signed-in users');
    perform pg_temp.chk(not has_function_privilege('anon', f, 'execute'), f || ' is closed to anonymous callers');
    perform pg_temp.chk(has_function_privilege('service_role', f, 'execute'), f || ' stays open to the server');
  end loop;

  raise exception 'ALL_CLOSED_RPC_CHECKS_PASSED';
end $$;
