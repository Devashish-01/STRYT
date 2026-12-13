-- Versioned monthly offers. Existing listings remain outside the programme until enrolled.
begin;
create schema if not exists stryt_plans;
revoke all on schema stryt_plans from public, anon, authenticated;
create table stryt_plans.versions (
 id uuid primary key default gen_random_uuid(), author uuid not null, created timestamptz not null default now(),
 base uuid references stryt_plans.versions, groups jsonb not null,
 approved_by uuid, published timestamptz, check(approved_by is distinct from author)
);
create table stryt_plans.control (
 singleton boolean primary key default true check(singleton), current_id uuid references stryt_plans.versions,
 enforcement boolean not null default false, checkout boolean not null default false
);
insert into stryt_plans.control default values;
create table stryt_plans.members (
 kind text check(kind in ('business','provider')), id text, trade text not null, owner_id text not null,
 joined timestamptz not null default now(), paused boolean not null default false,
 interested boolean not null default false, trial_version uuid not null references stryt_plans.versions,
 primary key(kind,id)
);
create table stryt_plans.audit (
 id bigint generated always as identity primary key, actor uuid not null, at timestamptz not null default now(),
 action text not null, detail jsonb not null
);
create table stryt_plans.orders (
 id uuid primary key default gen_random_uuid(), kind text not null, listing text not null, owner_id text not null,
 version uuid not null references stryt_plans.versions, tier text not null,
 amount integer not null check(amount>0), refunded integer not null default 0 check(refunded between 0 and amount),
 gateway_order text unique, payment text unique, created timestamptz not null default now(),
 captured timestamptz, expires timestamptz, foreign key(kind,listing) references stryt_plans.members
);
create table stryt_plans.billing_events (
 event_id text primary key, order_id uuid not null references stryt_plans.orders,
 event_name text not null, received timestamptz not null default now()
);
create index seller_orders_listing on stryt_plans.orders(kind,listing,expires);
alter table stryt_plans.versions enable row level security;
alter table stryt_plans.members enable row level security;
alter table stryt_plans.control enable row level security;
alter table stryt_plans.audit enable row level security;
alter table stryt_plans.orders enable row level security;
alter table stryt_plans.billing_events enable row level security;
revoke all on all tables in schema stryt_plans from public,anon,authenticated;
-- Validate the entire price book at the trust boundary. Nothing from the matrix can add an executable feature.
create function stryt_plans.validate_book(book jsonb) returns void language plpgsql set search_path = public,pg_temp as $$
declare k text; t text; b jsonb; p jsonb; f jsonb; plans text[];
begin
 if jsonb_typeof(book) is distinct from 'object' or pg_column_size(book)>512000 or
   (select count(*) from jsonb_object_keys(book))<>32 then raise exception 'Invalid price book'; end if;
 foreach k in array array['business','provider'] loop
 foreach t in array array['dining','takeaway','salon','shop','homeservice','learning','fitness','professional','events','stay','generic','grocery','fashion','electronics','pro_consult','pro_services'] loop
  b:=book->(k||':'||t); plans:='{}';
  if jsonb_typeof(b) is distinct from 'array' or jsonb_array_length(b) not between 1 and 12 then raise exception 'Missing plans for % %',k,t; end if;
  for p in select value from jsonb_array_elements(b) loop
   f:=p->'features';
   if not coalesce(
    jsonb_typeof(p->'id')='string' and p->>'id' ~ '^[a-z][a-z0-9_]{0,30}$' and not (p->>'id'=any(plans))
    and jsonb_typeof(p->'name')='string' and length(trim(p->>'name')) between 1 and 50
    and jsonb_typeof(p->'archived')='boolean'
    and jsonb_typeof(p->'price')='number' and p->>'price' ~ '^[0-9]+$'
    and case when p->>'id'='free' then p->>'price'='0' and p->>'archived'='false'
       else (p->>'price')::int between 100 and 10000000 end
    and jsonb_typeof(p->'staff')='number' and p->>'staff' ~ '^[0-9]+$' and (p->>'staff')::int between 0 and 100
    and ((p->>'staff')::int>0)=(f?'team')
    and (p->'items'='null'::jsonb or (jsonb_typeof(p->'items')='number' and p->>'items' ~ '^[0-9]+$' and (p->>'items')::int between 0 and 100000))
    and (p->'photos'='null'::jsonb or (jsonb_typeof(p->'photos')='number' and p->>'photos' ~ '^[0-9]+$' and (p->>'photos')::int between 0 and 100))
    and jsonb_typeof(f)='array' and f <@ '["catalog","inventory","bookings","queue","delivery","bulk_deals","leads","qna","payments","portfolio","posts","team","residents"]'::jsonb
    and jsonb_array_length(f)=(select count(distinct value) from jsonb_array_elements_text(f))
    and (k='business' or not f ?| array['queue','delivery','bulk_deals','qna','team','residents'])
    and (not f?'residents' or t='stay')
    and (not f?'bulk_deals' or t in ('dining','takeaway','shop','grocery','fashion','electronics'))
    and (not f ?| array['delivery','inventory','bulk_deals'] or f?'catalog'),false)
   then raise exception 'Invalid plan in % %',k,t; end if;
   plans:=array_append(plans,p->>'id');
  end loop;
  if not 'free'=any(plans) then raise exception 'Free is required'; end if;
 end loop;
 end loop;
end $$;
create function stryt_plans.listing(k text, ref text) returns jsonb language sql stable set search_path=public,pg_temp as $$
 select jsonb_build_object('owner',owner_user_id,'layout',package_key,'category',category_id)
 from public.businesses where k='business' and id=ref and deleted_at is null
 union all
 select jsonb_build_object('owner',user_id,'layout',package_key,'category',category_id)
 from public.providers where k='provider' and id=ref and deleted_at is null
$$;
create function stryt_plans.access_for(k text, ref text) returns jsonb language plpgsql stable set search_path=public,pg_temp as $$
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
end $$;
create function public.seller_plan_access(p_kind text,p_id text) returns jsonb
 language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
 if auth.uid() is null or (stryt_plans.listing(p_kind,p_id)->>'owner') is distinct from auth.uid()::text
 or exists(select 1 from public.account_suspensions where user_id=auth.uid()::text) then raise exception 'Owner required'; end if;
 return stryt_plans.access_for(p_kind,p_id);
end $$;
revoke all on function public.seller_plan_access(text,text) from public, anon, authenticated;
grant execute on function public.seller_plan_access(text,text) to authenticated;

create function public.seller_plan_admin(p_action text,p_data jsonb default '{}') returns jsonb
 language plpgsql security definer set search_path = public, pg_temp as $$
declare
 actor_id uuid:=auth.uid(); curr uuid; rev uuid; k text:=p_data->>'kind'; ref text:=p_data->>'id';
 t text:=p_data->>'trade'; who jsonb; detail jsonb; layout text;
begin
 if actor_id is null or not exists(select 1 from public.users where id=actor_id::text and ('admin'=any(roles) or 'super_admin'=any(roles)))
    or exists(select 1 from public.account_suspensions where user_id=actor_id::text) then raise exception 'Administrator required'; end if;
 if p_action is distinct from 'read' then
   if not exists(select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr','[]')) a
     where a->>'method' in ('password','totp') and to_timestamp((a->>'timestamp')::double precision) between now()-interval '15 minutes' and now()+interval '30 seconds')
     then raise exception 'Sign in again within 15 minutes of making changes'; end if;
   select current_id into curr from stryt_plans.control for update;
   if p_action in ('publish','enrol','pause') and not exists(select 1 from public.users where id=actor_id::text and 'super_admin'=any(roles))
   then raise exception 'Founder approval required'; end if;
   detail:=jsonb_build_object('kind',k,'listing',ref,'trade',t);
   if p_action='draft' then
    if (p_data->>'base')::uuid is distinct from curr then raise exception 'Refresh before saving'; end if;
    perform stryt_plans.validate_book(p_data->'groups');
    insert into stryt_plans.versions(author,groups,base) values(actor_id,p_data->'groups',curr) returning id into rev;
    detail:=jsonb_build_object('version',rev);
   elsif p_action='publish' then
    rev:=ref::uuid;
    update stryt_plans.versions set published=now(),approved_by=actor_id
     where id=rev and author<>actor_id and published is null and base is not distinct from curr;
    if not found then raise exception 'Requires a current draft from another administrator'; end if;
    update stryt_plans.control set current_id=rev;
    detail:=jsonb_build_object('version',rev,'previous',curr);
   elsif p_action='enrol' then
    who:=stryt_plans.listing(k,ref);
    layout:=case when t in ('grocery','fashion','electronics') then 'shop' when t in ('pro_consult','pro_services') then 'professional' else t end;
    if who->>'owner' is null or who->>'layout' is distinct from layout or
      not exists(select 1 from stryt_plans.versions v cross join lateral jsonb_array_elements(v.groups->(k||':'||t)) o
        where v.id=curr and o->>'id'='pro' and o->>'archived'='false')
    then raise exception 'Listing, trade or active Pro offer unavailable'; end if;
    insert into stryt_plans.members(kind,id,trade,owner_id,trial_version) values(k,ref,t,who->>'owner',curr);
   elsif p_action='interest' and jsonb_typeof(p_data->'value')='boolean' then
    update stryt_plans.members set interested=(p_data->>'value')::boolean where kind=k and id=ref;
    if not found then raise exception 'Unknown listing'; end if;
    detail:=detail||jsonb_build_object('interested',p_data->'value');
   elsif p_action='pause' then
    update stryt_plans.members set paused=true where kind=k and id=ref;
    if not found then raise exception 'Unknown listing'; end if;
   else raise exception 'Invalid operation'; end if;
   insert into stryt_plans.audit(actor,action,detail) values(actor_id,p_action,detail);
 end if;
 return jsonb_build_object(
 'current',(select current_id from stryt_plans.control),
 'versions',coalesce((select jsonb_agg(to_jsonb(v) order by created desc) from
 (select * from stryt_plans.versions order by (id=(select current_id from stryt_plans.control)) desc nulls last,created desc limit 20) v),'[]'),
 'members',coalesce((select jsonb_agg(jsonb_build_object(
   'kind',m.kind,'trade',m.trade,'id',m.id,'start',m.joined,'interested',m.interested,
   'mode',coalesce(a.info->>'mode','preview'),'active',case when a.info->>'mode'<>'preview' then a.info->>'tier' end,'expiry',a.info->'expires',
   'completed',stats.jobs,'week3',coalesce(stats.w3,false),'week4',coalesce(stats.w4,false),
   'firstWeek',coalesce(stats.enquiries,false) or exists(select 1 from public.leads l where
     (case when m.kind='business' then l.business_id else l.provider_id end)=m.id and
     l.created_at>=m.joined and l.created_at<m.joined+interval '7 days'
     and not exists(select 1 from public.users u where u.id=l.from_user_id and (u.phone like '%919876543210' or 'admin'=any(u.roles) or 'super_admin'=any(u.roles)))),
   'paid',payments.paid,'revenue',payments.revenue
 )) from stryt_plans.members m
 cross join lateral (select stryt_plans.access_for(m.kind,m.id) info) a
 cross join lateral (
  select count(distinct (props->>'deal_type',props->>'deal_id')) filter(where name='deal_completed' and props->>'deal_id' is not null) jobs,
    bool_or(name='deal_completed' and created_at>=m.joined+interval '14 days' and created_at<m.joined+interval '21 days') w3,
    bool_or(name='deal_completed' and created_at>=m.joined+interval '21 days') w4,
    bool_or(name in ('booking_created','deal_completed') and created_at<m.joined+interval '7 days') enquiries
  from public.events e where lower(e.seller_type)=m.kind and e.seller_id=m.id and e.source='db'
    and e.created_at>=m.joined and e.created_at<m.joined+interval '28 days'
    and not exists(select 1 from public.users u where u.id in (e.user_id::text,e.props->>'customer_id')
     and (u.phone like '%919876543210' or 'admin'=any(u.roles) or 'super_admin'=any(u.roles)))
 ) stats
 cross join lateral (select count(*) filter(where refunded<amount) paid,coalesce(sum(amount-refunded),0) revenue
   from stryt_plans.orders where kind=m.kind and listing=m.id and captured is not null) payments),'[]'));
end $$;
revoke all on function public.seller_plan_admin(text,jsonb) from public, anon, authenticated;
grant execute on function public.seller_plan_admin(text,jsonb) to authenticated;
-- Additional guard for *new* actions only. Existing RLS, feature triggers and staff scopes still apply.
create function stryt_plans.guard_addition() returns trigger language plpgsql security definer
 set search_path = public, pg_temp as $$
declare r jsonb:=to_jsonb(new); k text; ref text; feature text:=tg_argv[0]; info jsonb;
  cap integer; used integer; listing jsonb; existing text[]; opts text[]; configured boolean;
begin
 if tg_table_name in ('businesses','providers') then
   k:=case when tg_table_name='businesses' then 'business' else 'provider' end; ref:=new.id;
   existing:=case when tg_op='UPDATE' then old.enabled_features else '{}'::text[] end;
   if k='business' and 'residents'=any(new.enabled_features)
    and (tg_op='INSERT' or not coalesce('residents'=any(existing),false) or new.package_key is distinct from old.package_key or new.category_id is distinct from old.category_id)
    and (new.package_key is distinct from 'stay' or coalesce(new.category_id,'') !~ '^c-stay(-|$)')
   then raise exception 'Select a PG category and Stay layout before enabling residents'; end if;
   if tg_op='INSERT' then return new; end if;
 elsif tg_table_name in ('appointments','custom_payments') then
   k:=lower(new.target_type); ref:=new.target_id;
   if tg_table_name='appointments' then
    feature:=case when new.fulfillment_type='DELIVERY' then 'delivery' when new.package_id='cart' then 'catalog'
       when new.package_id='walkin_cart' then 'payments' else 'bookings' end;
   end if;
 elsif tg_table_name='community_posts' then k:=lower(new.author_type); ref:=new.author_ref_id;
 elsif tg_table_name='stories' then k:=lower(new.owner_type); ref:=new.owner_id;
 elsif tg_table_name='proposals' then k:=lower(new.responder_type); ref:=new.responder_entity_id;
 else
   k:=case when r->>'business_id' is not null then 'business' else 'provider' end;
   ref:=coalesce(r->>'business_id',r->>'provider_id');
 end if;
 if k not in ('business','provider') or ref is null then return new; end if;
 if tg_table_name in ('bulk_deals','pg_residents','catalog_items') and k='business' then
   listing:=stryt_plans.listing(k,ref);
   if tg_table_name='pg_residents' and (listing->>'layout' is distinct from 'stay' or coalesce(listing->>'category','') !~ '^c-stay(-|$)')
   then raise exception 'Room management requires a PG listing'; end if;
   if tg_table_name='bulk_deals' and coalesce(listing->>'layout','') not in ('shop','dining','takeaway')
   then raise exception 'Trade does not support group deals'; end if;
   select enabled_features,features_configured into opts,configured from public.businesses where id=ref for share;
   if tg_table_name='bulk_deals' and configured and not coalesce(opts @> array['bulk_deals','catalog'],false)
   then raise exception 'Turn on the catalogue and group deals first'; end if;
   if tg_table_name='catalog_items' and r->>'inventory_type'='FINITE' and configured and not coalesce('inventory'=any(opts),false)
    and (not coalesce('residents'=any(opts),false) or listing->>'layout' is distinct from 'stay' or coalesce(listing->>'category','') !~ '^c-stay(-|$)')
   then raise exception 'Finite stock requires inventory or eligible PG rooms'; end if;
 end if;
 if not exists(select 1 from stryt_plans.members where kind=k and id=ref and not paused) then return new; end if;
 -- Serialize allocation on the listing, not a client-maintained counter.
 perform 1 from stryt_plans.members where kind=k and id=ref for update;
 info:=stryt_plans.access_for(k,ref);
 if info is null or info->>'mode'<>'enforce' then return new; end if;
 if tg_table_name in ('businesses','providers') then
   if exists(select 1 from unnest(new.enabled_features) x where not (x=any(coalesce(existing,'{}'))) and not ((info->'allowed')?x))
   then raise exception 'Feature outside current plan'; end if;
   if k='business' then
     cap:=(info->'current'->>'photos')::int;
     if cardinality(new.gallery)>cap and cardinality(new.gallery)>coalesce(cardinality(old.gallery),0)
     then raise exception 'Gallery plan limit reached'; end if;
   end if;
   return new;
 end if;
 if tg_table_name='business_access_sessions' then
    if new.status not in ('PENDING','ACTIVE') then return new; end if;
    if tg_op='UPDATE' and old.status in ('PENDING','ACTIVE') and old.business_id=new.business_id then return new; end if;
    cap:=(info->'current'->>'staff')::int;
    select count(*) into used from public.business_access_sessions s where s.business_id=ref
     and s.status in ('ACTIVE','PENDING') and (s.expires_at is null or s.expires_at>now()) and s.id is distinct from new.id;
 elsif tg_table_name='catalog_items' then
    if r->>'inventory_type'='FINITE' and not (info->'allowed' ?| array['inventory','residents'])
    then raise exception 'Plan excludes stock tracking'; end if;
    if tg_op='UPDATE' and old.business_id is not distinct from new.business_id and old.provider_id is not distinct from new.provider_id then return new; end if;
    cap:=(info->'current'->>'items')::int;
    if cap is not null then
      select count(*) into used from public.catalog_items i where
        (case when k='business' then i.business_id else i.provider_id end)=ref and i.id is distinct from new.id;
    end if;
 end if;
 if not (info->'allowed' ? feature) then raise exception 'Feature outside current plan'; end if;
 if used>=cap then raise exception 'Plan limit reached'; end if;
 return new;
end $$;
create trigger zz_plan_listing before insert or update of enabled_features,package_key,category_id,gallery on public.businesses for each row execute function stryt_plans.guard_addition('listing');
create trigger zz_plan_listing before update of enabled_features on public.providers for each row execute function stryt_plans.guard_addition('listing');
create trigger zz_plan_seats before insert or update of status,business_id on public.business_access_sessions for each row execute function stryt_plans.guard_addition('team');
create trigger zz_plan_catalog before insert or update of inventory_type,business_id,provider_id on public.catalog_items for each row execute function stryt_plans.guard_addition('catalog');
create trigger zz_plan_new_work before insert on public.bulk_deals for each row execute function stryt_plans.guard_addition('bulk_deals');
create trigger zz_plan_new_work before insert on public.pg_residents for each row execute function stryt_plans.guard_addition('residents');
create trigger zz_plan_new_work before insert on public.appointments for each row execute function stryt_plans.guard_addition('bookings');
create trigger zz_plan_new_work before insert on public.queue_tokens for each row execute function stryt_plans.guard_addition('queue');
create trigger zz_plan_new_work before insert on public.business_portfolio_items for each row execute function stryt_plans.guard_addition('portfolio');
create trigger zz_plan_new_work before insert on public.portfolio_items for each row execute function stryt_plans.guard_addition('portfolio');
create trigger zz_plan_new_work before insert on public.business_qna for each row execute function stryt_plans.guard_addition('qna');
create trigger zz_plan_new_work before insert on public.custom_payments for each row execute function stryt_plans.guard_addition('payments');
create trigger zz_plan_new_work before insert on public.community_posts for each row execute function stryt_plans.guard_addition('posts');
create trigger zz_plan_new_work before insert on public.stories for each row execute function stryt_plans.guard_addition('posts');
create trigger zz_plan_new_work before insert on public.proposals for each row execute function stryt_plans.guard_addition('leads');
create trigger zz_plan_new_work before insert on public.leads for each row execute function stryt_plans.guard_addition('leads');
revoke all on all functions in schema stryt_plans from public,anon,authenticated;
commit;
