-- SEC-01: Round user-generated location coordinates (requests, community_posts, stories)
-- to 2 decimal places (~1.1 km) on write so exact home/GPS coordinates are never persisted or broadcast.

create or replace function private.round_ugc_coordinates()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.lat is not null then
    new.lat := round(new.lat::numeric, 2)::double precision;
  end if;
  if new.lng is not null then
    new.lng := round(new.lng::numeric, 2)::double precision;
  end if;

  if new.lat is not null and new.lng is not null then
    new.geom := st_setsrid(st_makepoint(new.lng, new.lat), 4326)::geography;
  else
    new.geom := null;
  end if;

  return new;
end;
$$;

revoke all on function private.round_ugc_coordinates() from public, anon, authenticated;

-- Alphabetical prefix "aa_" guarantees rounding runs BEFORE sync_geom / sync_*_geom triggers.
drop trigger if exists aa_round_ugc_coordinates on public.requests;
create trigger aa_round_ugc_coordinates
  before insert or update on public.requests
  for each row execute function private.round_ugc_coordinates();

drop trigger if exists aa_round_ugc_coordinates on public.community_posts;
create trigger aa_round_ugc_coordinates
  before insert or update on public.community_posts
  for each row execute function private.round_ugc_coordinates();

drop trigger if exists aa_round_ugc_coordinates on public.stories;
create trigger aa_round_ugc_coordinates
  before insert or update on public.stories
  for each row execute function private.round_ugc_coordinates();

-- Backfill existing rows in-place so legacy UGC rows also stop exposing exact GPS coordinates.
update public.requests
   set lat = round(lat::numeric, 2)::double precision,
       lng = round(lng::numeric, 2)::double precision
 where lat is not null
   and lng is not null
   and (
     lat is distinct from round(lat::numeric, 2)::double precision
     or lng is distinct from round(lng::numeric, 2)::double precision
   );

update public.community_posts
   set lat = round(lat::numeric, 2)::double precision,
       lng = round(lng::numeric, 2)::double precision
 where lat is not null
   and lng is not null
   and (
     lat is distinct from round(lat::numeric, 2)::double precision
     or lng is distinct from round(lng::numeric, 2)::double precision
   );

update public.stories
   set lat = round(lat::numeric, 2)::double precision,
       lng = round(lng::numeric, 2)::double precision
 where lat is not null
   and lng is not null
   and (
     lat is distinct from round(lat::numeric, 2)::double precision
     or lng is distinct from round(lng::numeric, 2)::double precision
   );
