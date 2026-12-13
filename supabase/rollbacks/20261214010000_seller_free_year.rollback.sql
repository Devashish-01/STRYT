-- Function snapshot from staging after the base migration. Disable enrolment before restoring.
begin;
update stryt_plans.control set enforcement=false,checkout=false;
CREATE OR REPLACE FUNCTION stryt_plans.access_for(k text, ref text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
 m stryt_plans.members; c stryt_plans.control; paid stryt_plans.orders;
 mode text; v uuid; tier text; end_at timestamptz; offers jsonb; chosen jsonb;
begin
 select * into m from stryt_plans.members where kind=k and id=ref;
 if not found or m.owner_id is distinct from (stryt_plans.listing(k,ref)->>'owner') then return null; end if;
 select * into c from stryt_plans.control;
 select * into paid from stryt_plans.orders where kind=k and listing=ref and owner_id=m.owner_id
   and captured is not null and refunded<amount and expires>now() order by expires desc limit 1;
 mode:=case when m.paused then 'preview' when now()<m.joined+interval '28 days' then 'trial'
   when c.enforcement then 'enforce' else 'preview' end;
 v:=coalesce(paid.version,case when mode='trial' then m.trial_version else c.current_id end);
 tier:=coalesce(paid.tier,case when mode='trial' then 'pro' else 'free' end);
 end_at:=coalesce(paid.expires,case when mode='trial' then m.joined+interval '28 days' end);
 select value into chosen from stryt_plans.versions vrs cross join lateral jsonb_array_elements(vrs.groups->(k||':'||m.trade))
   where vrs.id=v and value->>'id'=tier;
 if chosen is null then raise exception 'Missing assigned plan'; end if;
 select coalesce(jsonb_agg(value),'[]') into offers from stryt_plans.versions vrs
 cross join lateral jsonb_array_elements(vrs.groups->(k||':'||m.trade)) where vrs.id=c.current_id and value->>'archived'='false';
 return jsonb_build_object('mode',mode,'tier',tier,'current',chosen,'allowed',chosen->'features','offers',offers,
   'expires',end_at,'checkout',c.checkout and mode='enforce','version',c.current_id);
end $function$;
notify pgrst, 'reload schema';
commit;
