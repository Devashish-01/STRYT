begin;
do $$
declare u uuid := gen_random_uuid(); ticket uuid;
begin
  if has_function_privilege('authenticated','public.ai_reserve(uuid)','EXECUTE')
     or has_function_privilege('anon','public.ai_meter(uuid,integer,integer)','EXECUTE')
  then raise exception 'unexpected grants'; end if;
  update private.ai_settings set enabled=false;
  if public.ai_reserve(u) is not null then raise exception 'disabled'; end if;
  update private.ai_settings set enabled=true,monthly_paise=199;
  if public.ai_reserve(u) is not null then raise exception 'budget'; end if;
  update private.ai_settings set monthly_paise=250000;
  ticket := public.ai_reserve(u);
  if ticket is null or public.ai_reserve(u) is not null then raise exception 'throttle'; end if;
  perform public.ai_meter(ticket,1000,1000);
  perform public.ai_meter(ticket,1,1);
  if (select reserved_paise from private.ai_usage where id=ticket) <> 18 then raise exception 'meter'; end if;
end $$;
rollback;
