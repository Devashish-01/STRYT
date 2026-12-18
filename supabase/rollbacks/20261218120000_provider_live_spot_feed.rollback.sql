-- Restores community_posts_feed as 20260931 defined it. Run this before the 20261218110000 rollback,
-- which drops the tables the newer body reads.

create or replace function public.community_posts_feed(
  in_lng double precision default null,
  in_lat double precision default null,
  in_radius_km double precision default 5,
  in_limit integer default 20,
  in_offset integer default 0,
  in_type text default null,
  in_sort text default 'recent',
  in_query text default null
)
returns setof public.community_posts
language sql
stable
set search_path = public
as $$
  with viewer as (
    select
      case
        when in_lat is null or in_lng is null then null
        else ST_SetSRID(ST_MakePoint(in_lng, in_lat), 4326)::geography
      end as pt,
      public.community_search_tsquery(in_query) as q
  )
  select cp.*
  from public.community_posts cp
  cross join viewer v
  left join public.businesses b
    on cp.author_type = 'business' and b.id = cp.author_ref_id
  left join public.providers p
    on cp.author_type = 'provider' and p.id = cp.author_ref_id
  where
    -- Time-boxed posts drop out once they're done (20260891).
    (cp.expires_at is null or cp.expires_at > now())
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
        cp.geom is not null
        and ST_DWithin(
          cp.geom,
          v.pt,
          -- Author-radius capping, carried over verbatim from 20260866: a shop
          -- with a 2 km reach must not appear to someone 5 km away just because
          -- the viewer's own radius is wider.
          least(
            in_radius_km,
            case
              when cp.author_type = 'business' then greatest(coalesce(nullif(b.broadcast_radius, 0), 5), 0)
              when cp.author_type = 'provider'  then greatest(coalesce(nullif(p.service_radius_km, 0), 5), 0)
              else in_radius_km
            end
          ) * 1000
        )
      )
    )
  order by
    case when in_sort = 'trending' then
      public.community_post_hot_score(cp.likes_count, cp.comments_count, cp.created_at)
    end desc nulls last,
    case when in_sort = 'nearest' and v.pt is not null and cp.geom is not null then
      ST_Distance(cp.geom, v.pt)
    end asc nulls last,
    -- Always the final tiebreak, and the whole ordering for 'recent'. Without
    -- it, two posts with an identical hot score could swap places between
    -- pages and the same post would appear twice (or never).
    cp.created_at desc,
    cp.id desc
  limit greatest(coalesce(in_limit, 20), 1)
  offset greatest(coalesce(in_offset, 0), 0);
$$;
