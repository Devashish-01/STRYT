-- ISSUE-051, part 2: the Community screen reads posts through community_posts_feed, not community_posts_nearby,
-- so provider posts must travel with the provider there too.
--
-- Same signature and grants as 20260931 (older apps keep working). Changes only:
--  * a provider's post is placed at the provider's live or last online spot (else the base spot);
--  * a provider's post leaves the feed after about 7 days (it stays on the profile);
--  * at World radius every provider is included, and "recent" reads nearest to farthest.
-- Needs 20261218110000_provider_live_spot.sql.

create or replace function public.community_posts_feed(
  in_lng double precision default null::double precision,
  in_lat double precision default null::double precision,
  in_radius_km double precision default 5,
  in_limit integer default 20,
  in_offset integer default 0,
  in_type text default null::text,
  in_sort text default 'recent'::text,
  in_query text default null::text
)
returns setof public.community_posts
language sql
stable
security invoker
set search_path = public
as $$
  with viewer as (
    select
      case
        when in_lat is null or in_lng is null then null
        else ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography
      end as pt,
      public.community_search_tsquery(in_query) as q,
      coalesce((select sw.enabled from public.platform_switches sw where sw.key = 'provider_live_spot'), false) as spots_on
  )
  select cp.*
  from public.community_posts cp
  cross join viewer v
  left join public.businesses b
    on cp.author_type = 'business' and b.id = cp.author_ref_id
  left join public.providers p
    on cp.author_type = 'provider' and p.id = cp.author_ref_id
  left join public.provider_live_spots ls
    on v.spots_on and p.id is not null and ls.provider_id = p.id and ls.enabled and ls.geom is not null and not ls.in_home_zone
  -- A provider's post sits where the provider is (live or last online spot, else the base spot); everything else stays put.
  cross join lateral (
    select case when cp.author_type = 'provider' then coalesce(ls.geom, p.geom, cp.geom) else cp.geom end as g
  ) eff
  where
    -- Time-boxed posts drop out once they're done (20260891).
    (cp.expires_at is null or cp.expires_at > now())
    -- A provider's post leaves the feed after about 7 days; it stays on the provider's profile.
    and (cp.author_type is distinct from 'provider' or cp.created_at > now() - interval '7 days')
    and (in_type is null or cp.type = in_type)
    -- A query of only punctuation scrubs down to nothing; v.q is then null and
    -- the search is treated as absent rather than as "match nothing".
    and (
      v.q is null
      or to_tsvector(
           'simple',
           coalesce(cp.title, '') || ' ' || coalesce(cp.body, '') || ' ' || coalesce(cp.author_name, '')
         ) @@ v.q
    )
    and (
      -- No viewer location: fall back to the global feed, the same behaviour
      -- communityService.feed() had on its no-coords branch.
      v.pt is null
      or (
        eff.g is not null
        and ST_DWithin(
          eff.g,
          v.pt,
          case
            -- World shows every provider; the app labels the ones outside their service area.
            when cp.author_type = 'provider' and in_radius_km >= 20000 then in_radius_km
            -- Author-radius capping, carried over verbatim from 20260866: a shop
            -- with a 2 km reach must not appear to someone 5 km away just because
            -- the viewer's own radius is wider.
            else least(
              in_radius_km,
              case
                when cp.author_type = 'business' then greatest(coalesce(nullif(b.broadcast_radius, 0), 5), 0)
                when cp.author_type = 'provider'  then greatest(coalesce(nullif(p.service_radius_km, 0), 5), 0)
                else in_radius_km
              end
            )
          end * 1000
        )
      )
    )
  order by
    case when in_sort = 'trending' then
      public.community_post_hot_score(cp.likes_count, cp.comments_count, cp.created_at)
    end desc nulls last,
    case when in_sort = 'nearest' and v.pt is not null and eff.g is not null then
      ST_Distance(eff.g, v.pt)
    end asc nulls last,
    -- At World radius "recent" reads nearest to farthest: distance bands, newest first inside each.
    case when in_sort = 'recent' and in_radius_km >= 20000 and v.pt is not null and eff.g is not null then
      case
        when ST_Distance(eff.g, v.pt) < 1000  then 0
        when ST_Distance(eff.g, v.pt) < 3000  then 1
        when ST_Distance(eff.g, v.pt) < 10000 then 2
        when ST_Distance(eff.g, v.pt) < 50000 then 3
        else 4
      end
    end asc nulls last,
    -- Always the final tiebreak, and the whole ordering for 'recent'. Without
    -- it, two posts with an identical hot score could swap places between
    -- pages and the same post would appear twice (or never).
    cp.created_at desc,
    cp.id desc
  limit greatest(coalesce(in_limit, 20), 1)
  offset greatest(coalesce(in_offset, 0), 0);
$$;
