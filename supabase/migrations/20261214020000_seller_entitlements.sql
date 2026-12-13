begin;
-- Old listings retain their existing access until an owner chooses a plan.
-- New listings start on Free. The owner chooses whether to redeem a promotion.
create function stryt_plans.start_free() returns trigger language plpgsql security definer
set search_path = public,pg_temp as $$
declare
 k text:=case when tg_table_name='businesses' then 'business' else 'provider' end;
 owner_ref text:=case when k='business' then to_jsonb(new)->>'owner_user_id' else to_jsonb(new)->>'user_id' end;
begin
 if owner_ref is null then return new; end if;
 insert into stryt_plans.members(kind,id,owner_id,trade,trial_version)
 select k,new.id,owner_ref,stryt_plans.trade_for(k,new.id),current_id from stryt_plans.control
 where enforcement and current_id is not null on conflict(kind,id) do nothing;
 return new;
end $$;
create trigger zz_start_free after insert on public.businesses for each row execute function stryt_plans.start_free();
create trigger zz_start_free after insert on public.providers for each row execute function stryt_plans.start_free();
-- Public clients can read only the switch allowlist, without tier, eligibility, dates or personal details.
create function public.seller_plan_tools(p_kind text,p_id text) returns text[] language plpgsql stable security definer
set search_path = public,pg_temp as $$
declare info jsonb;
begin
 if p_kind not in ('business','provider') or not exists(select from stryt_plans.members where kind=p_kind and id=p_id)
 then return null; end if;
 info:=stryt_plans.access_for(p_kind,p_id);
 if info->>'mode'='enforce' then
   return array(select jsonb_array_elements_text(info->'allowed'));
 end if;
 return null;
end $$;
revoke all on function public.seller_plan_tools(text,text) from public,anon,authenticated;
grant execute on function public.seller_plan_tools(text,text) to authenticated,anon;
-- An expired or downgraded seller may finish a sale, but cannot restock outside the current allowance.
create function stryt_plans.guard_stock() returns trigger language plpgsql security definer set search_path = public,pg_temp as $$
declare k text; ref text; allowed text[];
begin
 if new.inventory_type is distinct from 'FINITE' or coalesce(new.quantity,0)<=coalesce(old.quantity,0) or pg_trigger_depth()>1 then return new; end if;
 k:=case when new.business_id is not null then 'business' else 'provider' end;
 ref:=coalesce(new.business_id,new.provider_id);
 allowed:=public.seller_plan_tools(k,ref);
 if allowed is not null and not ('inventory'=any(allowed) or ('residents'=any(allowed) and stryt_plans.trade_for(k,ref)='stay')) then
  raise exception 'Stock tracking requires an eligible plan';
 end if;
 return new;
end $$;
create trigger zz_plan_stock before update of quantity on public.catalog_items for each row execute function stryt_plans.guard_stock();
revoke all on all functions in schema stryt_plans from public,anon,authenticated;
notify pgrst, 'reload schema';
commit;
