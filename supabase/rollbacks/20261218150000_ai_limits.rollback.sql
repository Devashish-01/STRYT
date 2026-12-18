begin;
drop function public.ai_meter(uuid,integer,integer);
drop function public.ai_reserve(uuid);
drop table private.ai_settings,private.ai_usage;
notify pgrst,'reload schema';
commit;
