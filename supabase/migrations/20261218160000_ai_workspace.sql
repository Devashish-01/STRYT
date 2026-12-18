begin;
alter table private.ai_settings add column features text[] not null default array['customer','business','provider','newBusiness','newProvider','photos','catalog'];
alter table private.ai_usage add column mode text, add column outcome text not null default 'pending';
create table private.ai_history (
  owner_id text references public.users(id) on delete cascade,
  scope text not null,
  turns jsonb not null,
  changed_at timestamptz not null default now(),
  primary key(owner_id,scope)
);
alter table private.ai_history enable row level security;
revoke all on private.ai_history from public, anon, authenticated;

create function public.ai_history_sync(p_scope text,p_turns jsonb default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare uid text:=auth.uid()::text;
begin
  if uid is null or p_scope is null or p_scope !~ '^(customer|newProvider|newBusiness|business:[A-Za-z0-9_-]{1,100}|provider:[A-Za-z0-9_-]{1,100})$'
  then raise exception 'INVALID_SCOPE'; end if;
  if p_turns is null then
    return coalesce((select turns from private.ai_history where owner_id=uid and scope=p_scope and changed_at>now()-interval '30 days'),'[]');
  end if;
  if p_turns='[]'::jsonb then
    delete from private.ai_history where owner_id=uid and scope=p_scope;
    return '[]';
  end if;
  if jsonb_typeof(p_turns)<>'array' or jsonb_array_length(p_turns)>10 or octet_length(p_turns::text)>150000
    or not exists(select from users where id=uid and customer_deleted_at is null)
    or (p_scope like 'business:%' and not exists(select from businesses where owner_user_id=uid and id=split_part(p_scope,':',2)))
    or (p_scope like 'provider:%' and not exists(select from providers where user_id=uid and id=split_part(p_scope,':',2)))
    or not exists(select from private.ai_settings where enabled and split_part(p_scope,':',1)=any(features))
  then raise exception 'HISTORY_UNAVAILABLE'; end if;
  insert into private.ai_history(owner_id,scope,turns) values(uid,p_scope,p_turns)
  on conflict(owner_id,scope) do update set turns=excluded.turns,changed_at=now();
  return '[]';
end $$;

create function public.ai_admin(p_config jsonb default null) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare start_month timestamptz:=date_trunc('month',now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
begin
  if not coalesce(public.is_admin(),false) then raise exception 'ADMIN_ONLY'; end if;
  if p_config is not null then
    update private.ai_settings set enabled=(p_config->>'enabled')::boolean,
      daily_requests=(p_config->>'daily')::int,monthly_paise=(p_config->>'budget')::int,
      features=array(select jsonb_array_elements_text(p_config->'features'));
  end if;
  return (select jsonb_build_object('enabled',enabled,'daily',daily_requests,'budget',monthly_paise,'features',features,
    'reports',(select count(*) from bug_reports where description like 'STRYT AI report%' and created_at>=start_month))
    from private.ai_settings) ||
    (select jsonb_build_object('requests',count(*),'accounts',count(distinct account),'today',count(*) filter(where used_at>=date_trunc('day',now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'),
      'unresolved',count(*) filter(where outcome<>'ok'),'drafts',count(*) filter(where mode in ('newBusiness','newProvider') and outcome='ok'),
      'cost',coalesce(sum(reserved_paise),0),'tokens',coalesce(sum(input_tokens+output_tokens),0))
    from private.ai_usage where used_at>=start_month);
end $$;

create function public.ai_start(p_account uuid,p_mode text,p_photos boolean,p_target text) returns uuid
language plpgsql security definer set search_path=public,pg_temp as $$
declare ticket uuid;
begin
  if not exists(select from users where id=p_account::text and customer_deleted_at is null)
    or not exists(select from private.ai_settings where enabled and p_mode=any(features) and (not p_photos or 'photos'=any(features)))
    or (p_mode='business' and not exists(select from businesses where id=p_target and owner_user_id=p_account::text and deleted_at is null))
    or (p_mode='provider' and not exists(select from providers where id=p_target and user_id=p_account::text and deleted_at is null))
  then return null; end if;
  ticket:=public.ai_reserve(p_account);
  update private.ai_usage set mode=p_mode where id=ticket;
  return ticket;
end $$;
create function public.ai_finish(p_ticket uuid,p_ok boolean) returns void language sql security definer set search_path=public,pg_temp as $$
  update private.ai_usage set outcome=case when p_ok then 'ok' else 'failed' end where id=p_ticket and outcome='pending'
$$;

-- Only the owner's verified preview creates a ticket. The invoker consumes it
-- inside the same transaction as the ordinary RLS-protected catalogue write.
create table public.ai_catalog_actions (
  id uuid primary key default gen_random_uuid(), owner_id text references public.users(id) on delete cascade not null,
  kind text not null, target text not null, changes jsonb not null,
  expires_at timestamptz not null default now()+interval '5 minutes'
);
alter table public.ai_catalog_actions enable row level security;
revoke all on public.ai_catalog_actions from public,anon,authenticated;
grant select,delete on public.ai_catalog_actions to authenticated;
create policy ai_own_preview on public.ai_catalog_actions for select to authenticated using (owner_id=(select auth.uid())::text);
create policy ai_consume_preview on public.ai_catalog_actions for delete to authenticated using (owner_id=(select auth.uid())::text);

create function public.ai_catalog_preview(p_kind text,p_target text,p_items jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare uid text:=auth.uid()::text; item jsonb; candidate text; price_new integer; current_item public.catalog_items; changes jsonb:='[]'; ticket uuid;
begin
  if not exists(select from private.ai_settings where enabled and 'catalog'=any(features) and p_kind=any(features))
    or not exists(select from users where id=uid and customer_deleted_at is null)
    or not ((p_kind='business' and exists(select from businesses where id=p_target and owner_user_id=uid and deleted_at is null and status='ACTIVE'))
      or (p_kind='provider' and exists(select from providers where id=p_target and user_id=uid and deleted_at is null and status='ACTIVE')))
    or p_kind is null or p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 20
  then raise exception 'CATALOG_UNAVAILABLE'; end if;
  for item in select * from jsonb_array_elements(p_items) loop
    candidate:=trim(item->>'name');
    price_new:=(item->>'price')::int;
    if candidate is null or length(candidate) not between 1 and 100 or price_new is null or price_new not between 1 and 1000000
      or candidate ~ '[[:cntrl:]]' or exists(select from jsonb_array_elements(changes) x where lower(x->>'name')=lower(candidate))
    then raise exception 'INVALID_ITEM'; end if;
    begin
      select * into strict current_item from catalog_items c where lower(trim(c.name))=lower(candidate)
        and ((p_kind='business' and c.business_id=p_target) or (p_kind='provider' and c.provider_id=p_target));
    exception when no_data_found then current_item:=null;
    end;
    if current_item.sale_price is not null then raise exception 'EDIT_DISCOUNT_MANUALLY'; end if;
    changes:=changes||jsonb_build_array(jsonb_build_object('id',current_item.id,'name',coalesce(current_item.name,candidate),'before',current_item.price,'price',price_new));
  end loop;
  delete from ai_catalog_actions where owner_id=uid and target=p_target;
  insert into ai_catalog_actions(owner_id,kind,target,changes) values(uid,p_kind,p_target,changes) returning id into ticket;
  return jsonb_build_object('ticket',ticket,'changes',changes);
end $$;

create function public.ai_catalog_confirm(p_ticket uuid) returns integer
language plpgsql security invoker set search_path=public,pg_temp as $$
declare act public.ai_catalog_actions; item jsonb;
begin
  delete from ai_catalog_actions where id=p_ticket and expires_at>clock_timestamp() and owner_id=auth.uid()::text returning * into act;
  if not found or not public.ai_catalog_allowed(act.kind,act.target) then raise exception 'EXPIRED'; end if;
  perform pg_advisory_xact_lock(hashtextextended(act.kind||act.target,0));
  for item in select * from jsonb_array_elements(act.changes) loop
    if item->>'id' is null then
      if exists(select from catalog_items where lower(trim(name))=lower(item->>'name') and
        ((act.kind='business' and business_id=act.target) or (act.kind='provider' and provider_id=act.target)))
      then raise exception 'STALE'; end if;
      insert into catalog_items(business_id,provider_id,name,price,stock_status)
      values(case when act.kind='business' then act.target end,case when act.kind='provider' then act.target end,item->>'name',(item->>'price')::int,'OUT_OF_STOCK');
    else
      update catalog_items set price=(item->>'price')::int where id=item->>'id' and price=(item->>'before')::int
        and name=item->>'name' and sale_price is null and
        ((act.kind='business' and business_id=act.target) or (act.kind='provider' and provider_id=act.target));
      if not found then raise exception 'STALE'; end if;
    end if;
  end loop;
  return jsonb_array_length(act.changes);
end $$;

create function public.ai_catalog_allowed(p_kind text,p_target text) returns boolean language sql security definer set search_path=public,pg_temp as $$
  select exists(select from private.ai_settings where enabled and 'catalog'=any(features) and p_kind=any(features))
    and exists(select from users where id=auth.uid()::text and customer_deleted_at is null)
    and ((p_kind='business' and exists(select from businesses where id=p_target and owner_user_id=auth.uid()::text and deleted_at is null and status='ACTIVE'))
      or (p_kind='provider' and exists(select from providers where id=p_target and user_id=auth.uid()::text and deleted_at is null and status='ACTIVE')))
$$;

revoke all on function public.ai_start(uuid,text,boolean,text) from public,anon,authenticated;
grant execute on function public.ai_start(uuid,text,boolean,text) to service_role;
revoke all on function public.ai_finish(uuid,boolean) from public,anon,authenticated;
grant execute on function public.ai_finish(uuid,boolean) to service_role;
revoke all on function public.ai_admin(jsonb) from public,anon,authenticated;
grant execute on function public.ai_admin(jsonb) to authenticated;
revoke all on function public.ai_history_sync(text,jsonb) from public,anon,authenticated;
grant execute on function public.ai_history_sync(text,jsonb) to authenticated;
revoke all on function public.ai_catalog_allowed(text,text) from public,anon,authenticated;
grant execute on function public.ai_catalog_allowed(text,text) to authenticated;
revoke all on function public.ai_catalog_preview(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.ai_catalog_preview(text,text,jsonb) to authenticated;
revoke all on function public.ai_catalog_confirm(uuid) from public,anon,authenticated;
grant execute on function public.ai_catalog_confirm(uuid) to authenticated;
select cron.schedule('ai-retention','17 2 * * *',$job$
  delete from public.ai_catalog_actions where expires_at<now();
  delete from private.ai_history h where changed_at<now()-interval '30 days'
    or exists(select from public.users u where u.id=h.owner_id and u.customer_deleted_at is not null);
  delete from private.ai_usage where used_at<now()-interval '90 days';
$job$);
notify pgrst,'reload schema';
commit;
