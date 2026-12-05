-- Customers who receive an owner reply to their review get a RATING_REPLY row
-- stamped with the reviewed seller's entity_type ('BUSINESS' or 'PROVIDER') and
-- entity_id (reply_to_rating). Allow the recipient to read RATING_REPLY rows in
-- public.notifications and classify them under CUSTOMER in recent digests, just
-- like NEW_BUSINESS, NEW_PROVIDER, and OFFER.

create or replace function public.can_read_business_notification(p_business_id text, p_type text, p_link text, p_metadata jsonb)
returns boolean language sql stable security definer set search_path = public
as $$
  select p_type in ('BUSINESS_ACCESS', 'NEW_BUSINESS', 'NEW_PROVIDER', 'OFFER', 'RATING_REPLY')
    or case when private.notification_business_scope(p_type, p_link, p_metadata) is null
      then public.has_business_access(p_business_id, (select auth.uid())::text)
      else public.has_business_scope(p_business_id, (select auth.uid())::text,
                                    private.notification_business_scope(p_type, p_link, p_metadata))
    end;
$$;
revoke all on function public.can_read_business_notification(text, text, text, jsonb) from public, anon;
grant execute on function public.can_read_business_notification(text, text, text, jsonb) to authenticated;

create or replace function private.recent_digest_candidates(p_user_id text, p_from timestamptz, p_through timestamptz)
returns table (n public.notifications, scope text, entity_id text)
language sql stable set search_path = public
as $$
  with classified as (
    select n,
      case
        when n.entity_type = 'DELIVERY' or n.deep_link ~ '^/delivery([/?#]|$)' then 'DELIVERY'
        when n.type in ('NEW_BUSINESS', 'NEW_PROVIDER', 'NEW_PLACE', 'OFFER', 'RATING_REPLY') or n.entity_type = 'PLACE' then 'CUSTOMER'
        when n.entity_type in ('BUSINESS', 'PROVIDER') and n.entity_id is not null then n.entity_type
        when n.entity_type is null and n.deep_link ~ '^/(business|provider)/[^/?#]+/manage([/?#]|$)'
          then upper(split_part(n.deep_link, '/', 2))
        when n.entity_type = 'bulk_deal' and (n.metadata->>'businessId') is not null then 'BUSINESS'
        else 'CUSTOMER'
      end as scope,
      case
        when n.entity_type = 'bulk_deal' then n.metadata->>'businessId'
        when n.entity_type is null and n.deep_link ~ '^/(business|provider)/[^/?#]+/manage([/?#]|$)'
          then split_part(n.deep_link, '/', 3)
        else n.entity_id
      end as entity_id
    from public.notifications n
    where n.user_id = p_user_id and n.is_read is false and n.created_at > p_from and n.created_at <= p_through
  ), visible as (
    select c.n, c.scope, case when c.scope in ('BUSINESS','PROVIDER') then c.entity_id end as entity_id
    from classified c
    where (c.scope <> 'BUSINESS' or (
        (c.n).type in ('BUSINESS_ACCESS', 'NEW_BUSINESS', 'NEW_PROVIDER', 'OFFER', 'RATING_REPLY')
        or case
          when private.notification_business_scope((c.n).type, (c.n).deep_link, (c.n).metadata) is null
            then public.has_business_access(c.entity_id, p_user_id)
          else public.has_business_scope(c.entity_id, p_user_id,
            private.notification_business_scope((c.n).type, (c.n).deep_link, (c.n).metadata))
        end
      ))
      and (c.scope <> 'PROVIDER' or exists (
        select 1 from public.providers p where p.id = c.entity_id and p.user_id = p_user_id
      ))
  )
  select v.n, v.scope, v.entity_id from visible v;
$$;
revoke all on function private.recent_digest_candidates(text, timestamptz, timestamptz) from public, anon, authenticated;
