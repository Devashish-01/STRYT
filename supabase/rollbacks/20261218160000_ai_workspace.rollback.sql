begin;
select cron.unschedule('ai-retention');
drop function public.ai_catalog_confirm(uuid), public.ai_catalog_preview(text,text,jsonb), public.ai_catalog_allowed(text,text),
  public.ai_history_sync(text,jsonb), public.ai_admin(jsonb),public.ai_start(uuid,text,boolean,text),public.ai_finish(uuid,boolean);
drop table public.ai_catalog_actions, private.ai_history;
alter table private.ai_usage drop column mode, drop column outcome;
alter table private.ai_settings drop column features;
notify pgrst,'reload schema';
commit;
