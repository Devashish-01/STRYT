-- Old clients can continue writing the booking/delivery settings. Explicit feature
-- edits win when both representations are present in the same statement.
alter table public.businesses
  add column if not exists enabled_features text[],
  add column if not exists features_configured boolean not null default false;

alter table public.providers
  add column if not exists enabled_features text[],
  add column if not exists features_configured boolean not null default false;

update public.businesses b
set features_configured = true,
    enabled_features = array_remove(array[
      case when coalesce(b.bookings_enabled, coalesce(b.package_key, c.package_key) is null or coalesce(b.package_key, c.package_key) not in ('shop','dining','takeaway'))
        or exists (select 1 from public.appointments a where a.target_type = 'BUSINESS' and a.target_id = b.id and a.status in ('PENDING','ACCEPTED') and a.fulfillment_type = 'IN_STORE' and coalesce(a.package_id, '') not in ('cart','walkin_cart')) then 'bookings' end,
      case when coalesce(b.package_key, c.package_key) in ('shop','dining','takeaway') or b.delivery_enabled
        or exists (select 1 from public.catalog_items i where i.business_id = b.id)
        or exists (select 1 from public.appointments a where a.target_type = 'BUSINESS' and a.target_id = b.id and a.status in ('PENDING','ACCEPTED') and (a.fulfillment_type = 'DELIVERY' or a.package_id in ('cart','walkin_cart'))) then 'catalog' end,
      case when exists (select 1 from public.catalog_items i where i.business_id = b.id and i.inventory_type = 'FINITE') then 'inventory' end,
      case when b.delivery_enabled or exists (select 1 from public.appointments a where a.target_type = 'BUSINESS' and a.target_id = b.id and a.status in ('PENDING','ACCEPTED') and a.fulfillment_type = 'DELIVERY') then 'delivery' end,
      case when exists (select 1 from public.queue_settings q where q.business_id = b.id)
        or exists (select 1 from public.queue_tokens q where q.business_id = b.id and q.status in ('WAITING','CALLED')) then 'queue' end,
      case when exists (select 1 from public.bulk_deals d where d.business_id = b.id) then 'bulk_deals' end,
      case when exists (select 1 from public.leads l where l.business_id = b.id) then 'leads' end,
      case when exists (select 1 from public.business_qna q where q.business_id = b.id) then 'qna' end,
      case when nullif(b.upi_id, '') is not null or b.upi_qr_path is not null
        or exists (select 1 from public.custom_payments p where p.target_type = 'BUSINESS' and p.target_id = b.id)
        or exists (select 1 from public.appointments a where a.target_type = 'BUSINESS' and a.target_id = b.id and a.payment_status = 'PENDING_CONFIRM')
        or exists (select 1 from public.queue_tokens q where q.business_id = b.id and q.payment_status = 'PENDING_CONFIRM') then 'payments' end,
      case when cardinality(b.gallery) > 0 or exists (select 1 from public.business_portfolio_items p where p.business_id = b.id) then 'portfolio' end,
      case when exists (select 1 from public.community_posts p where p.author_type = 'business' and p.author_ref_id = b.id)
        or exists (select 1 from public.stories s where s.owner_type = 'business' and s.owner_id = b.id) then 'posts' end,
      case when exists (select 1 from public.business_access_sessions s where s.business_id = b.id and s.status in ('ACTIVE','PENDING') and (s.expires_at is null or s.expires_at > now()))
        or exists (select 1 from public.business_login_credentials c where c.business_id = b.id and c.is_enabled) then 'team' end
    ], null)
from public.businesses original
left join public.categories c on c.id = original.category_id
where original.id = b.id and not b.features_configured;

update public.providers p
set features_configured = true,
    enabled_features = array_remove(array[
      case when coalesce(p.bookings_enabled, true) or exists (select 1 from public.appointments a where a.target_type = 'PROVIDER' and a.target_id = p.id and a.status in ('PENDING','ACCEPTED')) then 'bookings' end,
      case when p.starting_price > 0 or exists (select 1 from public.catalog_items i where i.provider_id = p.id) then 'catalog' end,
      case when exists (select 1 from public.catalog_items i where i.provider_id = p.id and i.inventory_type = 'FINITE') then 'inventory' end,
      case when exists (select 1 from public.leads l where l.provider_id = p.id) then 'leads' end,
      case when nullif(p.upi_id,'') is not null
        or exists (select 1 from public.custom_payments x where x.target_type = 'PROVIDER' and x.target_id = p.id)
        or exists (select 1 from public.appointments a where a.target_type = 'PROVIDER' and a.target_id = p.id and a.payment_status = 'PENDING_CONFIRM') then 'payments' end,
      case when exists (select 1 from public.portfolio_items i where i.provider_id = p.id) then 'portfolio' end,
      case when exists (select 1 from public.community_posts c where c.author_type = 'provider' and c.author_ref_id = p.id)
        or exists (select 1 from public.stories s where s.owner_type = 'provider' and s.owner_id = p.id) then 'posts' end
    ], null)
where not p.features_configured;

create or replace function public.sync_seller_features()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_business boolean := tg_table_name = 'businesses';
  v_owner text;
  v_features text[];
  v_removed text[] := '{}';
  v_target_type text;
  v_active_work boolean;
begin
  if v_business then
    v_owner := new.owner_user_id;
    v_target_type := 'BUSINESS';
  else
    v_owner := new.user_id;
    v_target_type := 'PROVIDER';
  end if;

  if tg_op = 'UPDATE' then
    if old.features_configured and not new.features_configured then
      raise exception 'Feature settings cannot be reset';
    end if;
    if new.enabled_features is distinct from old.enabled_features or new.features_configured is distinct from old.features_configured then
      if auth.uid() is not null and auth.uid()::text is distinct from v_owner then
        raise exception 'Only the listing owner can manage features' using errcode = '42501';
      end if;
    elsif new.features_configured then
      -- During rollout, reconcile older settings writers into the feature list.
      if new.bookings_enabled is distinct from old.bookings_enabled then
        new.enabled_features := array_remove(new.enabled_features, 'bookings');
        if new.bookings_enabled then new.enabled_features := array_append(new.enabled_features, 'bookings'); end if;
      end if;
      if v_business then
        if new.delivery_enabled is distinct from old.delivery_enabled then
          new.enabled_features := array_remove(new.enabled_features, 'delivery');
          if new.delivery_enabled then new.enabled_features := array_append(new.enabled_features, 'delivery'); end if;
        end if;
      end if;
      if new.enabled_features is distinct from old.enabled_features and auth.uid() is not null and auth.uid()::text is distinct from v_owner then
        raise exception 'Only the listing owner can manage features' using errcode = '42501';
      end if;
    end if;
  end if;

  -- Older clients creating a listing remain on legacy behavior until configured.
  if not new.features_configured then return new; end if;

  v_features := coalesce(new.enabled_features, '{}');
  if array_position(v_features, null) is not null or not v_features <@ (
    case when v_business then array['catalog','inventory','bookings','queue','delivery','bulk_deals','leads','qna','payments','portfolio','posts','team']
    else array['catalog','inventory','bookings','leads','payments','portfolio','posts'] end
  ) then
    raise exception 'Unknown or unsupported seller feature';
  end if;
  if v_features && array['delivery','inventory'] then
    v_features := array_append(v_features, 'catalog');
  end if;
  select coalesce(array_agg(distinct feature order by feature), '{}')
    into v_features from unnest(v_features) as feature;

  if tg_op = 'UPDATE' then
    select coalesce(array_agg(feature), '{}') into v_removed
    from unnest(coalesce(old.enabled_features, '{}')) as feature where not feature = any(v_features);

    if v_removed && array['bookings','catalog','delivery','payments'] then
      select exists (
        select 1 from public.appointments a
        where a.target_type = v_target_type and a.target_id = new.id
          and ((a.payment_status = 'PENDING_CONFIRM' and 'payments' = any(v_removed))
            or (a.status in ('PENDING','ACCEPTED') and
              case
                when a.fulfillment_type = 'DELIVERY' then v_removed && array['delivery','catalog']
                when v_business and a.package_id in ('cart','walkin_cart') then 'catalog' = any(v_removed)
                else 'bookings' = any(v_removed)
              end))
      ) into v_active_work;
      if v_active_work then raise exception 'Finish active bookings, orders or payments before turning off this feature'; end if;
    end if;
    if 'payments' = any(v_removed) then
      if exists (select 1 from public.custom_payments p where p.target_type = v_target_type and p.target_id = new.id and p.status = 'PENDING_CONFIRM')
        or (v_business and exists (select 1 from public.queue_tokens q where q.business_id = new.id and q.payment_status = 'PENDING_CONFIRM')) then
        raise exception 'Resolve pending payment claims before turning off payments';
      end if;
    end if;
    if 'queue' = any(v_removed) and exists (select 1 from public.queue_tokens q where q.business_id = new.id and q.status in ('WAITING','CALLED')) then
      raise exception 'Serve or close active queue tickets before turning off the queue';
    end if;
    if 'bulk_deals' = any(v_removed) and exists (
      select 1 from public.bulk_deals d
      where d.business_id = new.id and (
        (d.status = 'ACTIVE' and d.closed_at is null)
        or exists (select 1 from public.bulk_deal_tokens t where t.deal_id = d.id and t.status = 'ISSUED' and (t.valid_until is null or t.valid_until > now()))
        or exists (select 1 from public.bulk_deal_pledges p where p.deal_id = d.id and p.deposit_status = 'PENDING_CONFIRM')
      )
    ) then
      raise exception 'Resolve open deals, deposits and collection passes before turning off bulk deals';
    end if;
    if 'team' = any(v_removed) and (
      exists (select 1 from public.business_access_sessions s
        where s.business_id = new.id and s.status in ('ACTIVE','PENDING') and (s.expires_at is null or s.expires_at > now()))
      or exists (select 1 from public.business_login_credentials c where c.business_id = new.id and c.is_enabled)
    ) then
      raise exception 'Disable shop-terminal login and remove active team access before turning off staff access';
    end if;
  end if;

  new.enabled_features := v_features;
  new.bookings_enabled := 'bookings' = any(v_features);
  if v_business then
    new.delivery_enabled := 'delivery' = any(v_features);
    new.fulfillment_capabilities := coalesce(new.fulfillment_capabilities, '{}'::jsonb) || jsonb_build_object(
      'appointments', new.bookings_enabled, 'delivery', new.delivery_enabled,
      'pickup', 'catalog' = any(v_features), 'queue', 'queue' = any(v_features)
    );
  end if;
  return new;
end;
$$;

revoke all on function public.sync_seller_features() from public, anon, authenticated;
create trigger sync_business_seller_features
  before insert or update of enabled_features, features_configured, bookings_enabled, delivery_enabled, fulfillment_capabilities
  on public.businesses for each row execute function public.sync_seller_features();
create trigger sync_provider_seller_features
  before insert or update of enabled_features, features_configured, bookings_enabled
  on public.providers for each row execute function public.sync_seller_features();

-- Normalize the backfill through the same compatibility path as owner changes.
update public.businesses set enabled_features = enabled_features where features_configured;
update public.providers set enabled_features = enabled_features where features_configured;

-- Guard creation of operational records in the database, including calls from
-- installed clients that predate the feature picker. The parent SHARE lock
-- serializes creation with feature updates. Existing records can still complete.
create or replace function public.require_seller_feature_on_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_feature text := tg_argv[0];
  v_business_id text;
  v_provider_id text;
  v_configured boolean;
  v_features text[];
  v_row jsonb := to_jsonb(new);
begin
  v_business_id := v_row ->> 'business_id';
  v_provider_id := v_row ->> 'provider_id';
  if tg_table_name in ('appointments','custom_payments') then
    if new.target_type = 'BUSINESS' then v_business_id := new.target_id;
    elsif new.target_type = 'PROVIDER' then v_provider_id := new.target_id;
    end if;
  elsif tg_table_name = 'community_posts' then
    if new.author_type = 'business' then v_business_id := new.author_ref_id;
    elsif new.author_type = 'provider' then v_provider_id := new.author_ref_id;
    end if;
  elsif tg_table_name = 'stories' then
    if new.owner_type = 'business' then v_business_id := new.owner_id;
    elsif new.owner_type = 'provider' then v_provider_id := new.owner_id;
    end if;
  end if;

  if v_business_id is not null then
    select features_configured, enabled_features into v_configured, v_features
    from public.businesses where id = v_business_id for share;
  elsif v_provider_id is not null then
    select features_configured, enabled_features into v_configured, v_features
    from public.providers where id = v_provider_id for share;
  end if;

  if not coalesce(v_configured, false) then return new; end if;
  if tg_table_name = 'appointments' and v_business_id is not null then
    if new.fulfillment_type = 'DELIVERY' then v_feature := 'delivery';
    elsif new.package_id = 'cart' then v_feature := 'catalog';
    elsif new.package_id = 'walkin_cart' then v_feature := 'payments';
    end if;
  end if;
  if not coalesce(v_feature = any(v_features), false) then
    raise exception 'Seller feature % is turned off', v_feature;
  end if;
  return new;
end;
$$;

revoke all on function public.require_seller_feature_on_insert() from public, anon, authenticated;
create trigger seller_bookings_enabled before insert on public.appointments
  for each row execute function public.require_seller_feature_on_insert('bookings');
create trigger seller_queue_enabled before insert on public.queue_tokens
  for each row execute function public.require_seller_feature_on_insert('queue');
create trigger seller_catalog_enabled before insert on public.catalog_items
  for each row execute function public.require_seller_feature_on_insert('catalog');
create trigger seller_business_portfolio_enabled before insert on public.business_portfolio_items
  for each row execute function public.require_seller_feature_on_insert('portfolio');
create trigger seller_provider_portfolio_enabled before insert on public.portfolio_items
  for each row execute function public.require_seller_feature_on_insert('portfolio');
create trigger seller_bulk_deals_enabled before insert on public.bulk_deals
  for each row execute function public.require_seller_feature_on_insert('bulk_deals');
create trigger seller_qna_enabled before insert on public.business_qna
  for each row execute function public.require_seller_feature_on_insert('qna');
create trigger seller_payments_enabled before insert on public.custom_payments
  for each row execute function public.require_seller_feature_on_insert('payments');
create trigger seller_posts_enabled before insert on public.community_posts
  for each row execute function public.require_seller_feature_on_insert('posts');
create trigger seller_stories_enabled before insert on public.stories
  for each row execute function public.require_seller_feature_on_insert('posts');
create trigger seller_team_enabled before insert on public.business_access_sessions
  for each row execute function public.require_seller_feature_on_insert('team');

-- Public listings, feed queries, and embedded PostgREST reads share this gate.
-- Existing per-table visibility policies still apply.
create or replace function public.seller_content_visible(p_kind text, p_id text, p_feature text)
returns boolean
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select case p_kind
    when 'business' then exists (
      select 1 from public.businesses b where b.id = p_id and
        (not b.features_configured or p_feature = any(b.enabled_features) or b.owner_user_id = (select auth.uid())::text)
    )
    when 'provider' then exists (
      select 1 from public.providers p where p.id = p_id and
        (not p.features_configured or p_feature = any(p.enabled_features) or p.user_id = (select auth.uid())::text)
    )
    else true
  end;
$$;

revoke all on function public.seller_content_visible(text, text, text) from public;
grant execute on function public.seller_content_visible(text, text, text) to anon, authenticated;

create policy seller_catalog_visible on public.catalog_items as restrictive for select
using (
  (business_id is null or public.seller_content_visible('business', business_id, 'catalog'))
  and (provider_id is null or public.seller_content_visible('provider', provider_id, 'catalog'))
);
create policy seller_business_portfolio_visible on public.business_portfolio_items as restrictive for select
using (public.seller_content_visible('business', business_id, 'portfolio'));
create policy seller_provider_portfolio_visible on public.portfolio_items as restrictive for select
using (public.seller_content_visible('provider', provider_id, 'portfolio'));
create policy seller_public_qna_visible on public.business_qna as restrictive for select
using (public.seller_content_visible('business', business_id, 'qna'));
create policy seller_feed_posts_visible on public.community_posts as restrictive for select
using (public.seller_content_visible(author_type, author_ref_id, 'posts'));
create policy seller_feed_stories_visible on public.stories as restrictive for select
using (public.seller_content_visible(owner_type, owner_id, 'posts'));
