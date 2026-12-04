-- The same account can open on multiple devices. Claim the automatic digest
-- once across that account. The manual 12-hour inbox has no cooldown.
create table if not exists private.notification_digest_state (
  user_id text primary key references public.users(id) on delete cascade,
  last_foreground_at timestamptz,
  last_presented_at timestamptz
);
alter table private.notification_digest_state enable row level security;

create or replace function public.claim_recent_notification_digest()
returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  v_user text := auth.uid()::text;
  v_last timestamptz;
  v_now timestamptz;
  v_from timestamptz;
  v_groups jsonb;
begin
  if v_user is null then raise exception 'UNAUTHENTICATED'; end if;

  insert into private.notification_digest_state(user_id)
  values (v_user) on conflict (user_id) do nothing;
  select s.last_presented_at into v_last from private.notification_digest_state s
    where s.user_id = v_user for update;

  v_now := clock_timestamp();
  update private.notification_digest_state set last_foreground_at = v_now where user_id = v_user;
  if v_last > v_now - interval '4 hours' then return null; end if;
  v_from := greatest(v_last, v_now - interval '12 hours');

  with classified as (
    select n,
      case
        when n.entity_type = 'DELIVERY' or n.deep_link ~ '^/delivery([/?#]|$)' then 'DELIVERY'
        when n.type in ('NEW_BUSINESS', 'NEW_PROVIDER', 'NEW_PLACE', 'OFFER') or n.entity_type = 'PLACE' then 'CUSTOMER'
        when n.entity_type in ('BUSINESS', 'PROVIDER') and n.entity_id is not null then n.entity_type
        when n.entity_type is null and n.deep_link ~ '^/(business|provider)/[^/?#]+/manage([/?#]|$)'
          then upper(split_part(n.deep_link, '/', 2))
        when n.entity_type = 'bulk_deal' and (n.metadata->>'businessId') is not null then 'BUSINESS'
        else 'CUSTOMER'
      end as scope,
      coalesce(n.entity_id, case
        when n.entity_type = 'bulk_deal' then n.metadata->>'businessId'
        when n.entity_type is null and n.deep_link ~ '^/(business|provider)/[^/?#]+/manage([/?#]|$)'
          then split_part(n.deep_link, '/', 3)
      end) as entity_id
    from public.notifications n
    where n.user_id = v_user and n.is_read is false and n.created_at > v_from and n.created_at <= v_now
  ), visible as (
    select c.n, c.scope, case when c.scope in ('BUSINESS','PROVIDER') then c.entity_id end as entity_id
    from classified c
    where (c.scope <> 'BUSINESS' or public.can_read_business_notification(c.entity_id, (c.n).type, (c.n).deep_link, (c.n).metadata))
      and (c.scope <> 'PROVIDER' or exists (
        select 1 from public.providers p where p.id = c.entity_id and p.user_id = v_user
      ))
  ), ranked as (
    select v.*, count(*) over (partition by v.scope, v.entity_id) as unread,
      row_number() over (partition by v.scope, v.entity_id order by (v.n).created_at desc, (v.n).id desc) as preview_rank
    from visible v
  ), grouped as (
    select r.scope, r.entity_id, r.unread, max((r.n).created_at) as latest,
      jsonb_agg(to_jsonb(r.n) order by r.preview_rank) as items
    from ranked r
    where r.preview_rank <= 5
    group by r.scope, r.entity_id, r.unread
  )
  select jsonb_agg(jsonb_build_object('scope', g.scope, 'entityId', g.entity_id, 'unread', g.unread, 'items', g.items)
                   order by g.latest desc, g.scope, g.entity_id)
    into v_groups from grouped g;

  if v_groups is null then return null; end if;

  update private.notification_digest_state set last_presented_at = v_now where user_id = v_user;
  return jsonb_build_object('groups', v_groups, 'from', v_from, 'through', v_now);
end;
$$;
revoke all on function public.claim_recent_notification_digest() from public, anon, authenticated;
grant execute on function public.claim_recent_notification_digest() to authenticated;
