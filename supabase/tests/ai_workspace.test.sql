begin;
do $$
declare
 u text:=gen_random_uuid()::text; stranger text:=gen_random_uuid()::text;
 p text:='p_'||gen_random_uuid()::text; ticket uuid; result jsonb;
begin
 set local role service_role;
 insert into public.users(id,name,phone) values (u,'AI Fixture','+919900005201'),(stranger,'Separate fixture','+919900005202');
 insert into public.providers(id,user_id,display_name,category_id,category_name,phone,status,owner_enabled,is_open_now)
 values(p,u,'Cook',(select id from public.categories limit 1),'Cook','+919900005201','ACTIVE',true,true);
 reset role;
 if public.ai_start(u::uuid,'customer',false,null) is not null then raise exception 'disabled'; end if;
 update private.ai_settings set enabled=true;
 if public.ai_start(stranger::uuid,'provider',false,p) is not null then raise exception 'cross-role'; end if;
 ticket:=public.ai_start(u::uuid,'provider',true,p);
 if ticket is null then raise exception 'owner'; end if;
 perform public.ai_finish(ticket,true);
 perform set_config('request.jwt.claim.sub',u,true);
 set local role authenticated;
 begin perform public.ai_admin(); raise exception 'admin leakage';
 exception when others then if sqlerrm<>'ADMIN_ONLY' then raise; end if; end;
 perform public.ai_history_sync('provider:'||p,'[{"prompt":"test"}]');
 result:=public.ai_catalog_preview('provider',p,'[{"name":"Rice","price":50}]');
 ticket:=(result->>'ticket')::uuid;
 perform set_config('request.jwt.claim.sub',stranger,true);
 if public.ai_history_sync('provider:'||p)<>'[]'::jsonb then raise exception 'history leakage'; end if;
 begin perform public.ai_catalog_confirm(ticket); raise exception 'not owner';
 exception when others then if sqlerrm<>'EXPIRED' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',u,true);
 if public.ai_catalog_confirm(ticket)<>1 then raise exception 'create'; end if;
 begin perform public.ai_catalog_confirm(ticket); raise exception 'replay';
 exception when others then if sqlerrm<>'EXPIRED' then raise; end if; end;
 result:=public.ai_catalog_preview('provider',p,'[{"name":"Rice","price":70}]');
 if result->'changes'->0->>'before' is distinct from '50' then raise exception 'wrong price'; end if;
 perform public.ai_catalog_confirm((result->>'ticket')::uuid);
 if not exists(select from public.catalog_items where provider_id=p and price=70) then raise exception 'change'; end if;
 result:=public.ai_catalog_preview('provider',p,'[{"name":"Bread","price":20},{"name":"Rice","price":100}]');
 update public.catalog_items set price=80 where provider_id=p;
 begin perform public.ai_catalog_confirm((result->>'ticket')::uuid); raise exception 'stale not detected';
 exception when others then if sqlerrm<>'STALE' then raise; end if; end;
 if exists(select from public.catalog_items where provider_id=p and name='Bread') then raise exception 'partial'; end if;
 perform public.ai_history_sync('provider:'||p,'[]');
 if public.ai_history_sync('provider:'||p)<>'[]'::jsonb then raise exception 'delete'; end if;
 reset role;
end $$;
rollback;
