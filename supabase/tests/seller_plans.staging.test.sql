-- Synthetic staging accounts only. This test rolls back all changes.
begin;
do $test$
declare
 b text:='b_00000000000000000000000000000001';
 p text:='p_00000000000000000000000000000001';
 a text:='00000000-0000-4000-8000-000000000007';
 owner_b text:='00000000-0000-4000-8000-000000000003';
 owner_p text:='00000000-0000-4000-8000-000000000006';
 v uuid; info jsonb; snapshot jsonb; expiry timestamptz; rev uuid;
begin
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'amr',jsonb_build_array(jsonb_build_object('method','password','timestamp',extract(epoch from now()))))::text,true);
 snapshot:=public.seller_plan_admin('read');
 v:=(snapshot->>'current')::uuid;
 snapshot:=public.seller_plan_admin('draft',jsonb_build_object('groups',snapshot->'versions'->0->'groups','base',v));
 select id into strict rev from stryt_plans.versions where base=v and published is null and created=now();
 snapshot:=public.seller_plan_admin('publish',jsonb_build_object('id',rev));
 if snapshot->>'current' is distinct from rev::text then raise exception 'publication failed';end if;
 v:=rev;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_b)::text,true);
 begin
   perform public.seller_select_plan('provider',p,'premium',v,365);
   raise exception 'cross owner allowed';
 exception when others then if sqlerrm<>'Owner required' then raise;end if;end;
 info:=public.seller_select_plan('business',b,'pro',v,365);
 expiry:=(info->>'expires')::timestamptz;
 if info->>'tier' is distinct from 'pro' or expiry is distinct from now()+interval '365 days' then raise exception 'business offer';end if;
 info:=public.seller_select_plan('business',b,'premium',v,365);
 if (info->>'expires')::timestamptz is distinct from expiry or not 'team'=any(public.seller_plan_tools('business',b)) then raise exception 'switch';end if;
 info:=public.seller_workflow('business',b,'shift',jsonb_build_object('staff','00000000-0000-4000-8000-000000000005','day',current_date+3,'start','09:00','finish','19:00','leave',true));
 if jsonb_array_length(info->'shifts')<1 then raise exception 'shift'; end if;
 begin
 perform public.seller_select_plan('business','b_00000000000000000000000000000002','premium',v,365);
 raise exception 'second listing allowed';
 exception when others then if sqlerrm<>'No active promotion for this listing' then raise;end if;end;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_p)::text,true);
 info:=public.seller_select_plan('provider',p,'premium',v,365);
 if info->>'tier' is distinct from 'premium' or info->'current'->>'price' is distinct from '49900' then raise exception 'provider offer';end if;
 perform public.seller_workflow('provider',p,'read');
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'amr',jsonb_build_array(jsonb_build_object('method','password','timestamp',extract(epoch from now()))))::text,true);
 snapshot:=public.seller_plan_admin('extend',jsonb_build_object('kind','business','id',b,'previous',expiry,'days',7));
 if not exists(select from stryt_plans.claims where listing=b and ends=expiry+interval '7 days') then raise exception 'extension';end if;
 update stryt_plans.claims set started=now()-interval '365 days',ends=now() where listing in(b,p);
 perform stryt_plans.send_reminders(); perform stryt_plans.send_reminders();
 if (select count(*) from stryt_plans.reminders where listing in(b,p))<>2 then raise exception 'duplicate reminders';end if;
 if stryt_plans.access_for('business',b)->>'tier' is distinct from 'free' or stryt_plans.access_for('provider',p)->>'tier' is distinct from 'free' then raise exception 'expiry';end if;
 if exists(select from stryt_plans.orders where listing in(b,p)) then raise exception 'unexpected payment';end if;
end $test$;
select 'PASS' as seller_plans_staging;
rollback;
