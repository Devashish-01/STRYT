import { syncStore } from "@/core/adapters/storage";
import { type Page } from "@/core/lib/apiError";
import { getSupabase, currentUserId } from "@/core/supabaseClient";
import { cursorToRange, toPage, throwIfError } from "@/core/lib/apiError";
import { toCamel } from "@/core/lib/caseMap";
import type { Business, Provider, Place } from "@/core/types";
import { haversineKm } from "@/core/lib/geocode";
import { clampRadiusForViewer } from "@/core/lib/guestMode";
import { config } from "@/core/config";
import { getRelatableBusinessCover, getRelatableBusinessGallery, getRelatableProviderAvatar } from "@/core/lib/curatedImages";
import { visibleMarketplaceEntries } from "./catalogService";

export interface SavedSearch {
  id: string;
  query: string;
  radiusKm: number;
  // Nullable in the column; the app type said otherwise and an `any` kept the two from meeting.
  createdAt: string | null;
}

interface FeedParams {
  lat?: number;
  lng?: number;
  radius?: number;
  category?: string;
  /** Match any of these category ids (e.g. a parent category + all its leaf
   *  subcategories) — independent of `category`, use whichever fits the caller. */
  categoryIds?: string[];
  cursor?: string | null;
  sort?: "nearby" | "rating" | "new";
}

const DEFAULT_LAT = config.defaultLocation.lat;
const DEFAULT_LNG = config.defaultLocation.lng;

// Discovery is viewer-radius-only — a listing's own broadcast_radius/
// serviceRadiusKm no longer gates general discovery (it still governs booking
// eligibility and content/lead-matching reach, just not this). GLOBAL_RADIUS_KM
// is only the RPC's own fallback when the viewer has no radius preference set.
const GLOBAL_RADIUS_KM = 20000;

function savedViewerRadius(): number | undefined {
  const saved = syncStore.getItem("settings_radius");
  if (!saved) return undefined;
  const parsed = Number(saved);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

/**
 * The radius this feed should actually use. Clamped LAST, after the explicit
 * param and the saved preference have been resolved, so neither an explicit
 * `p.radius` from a caller nor a `settings_radius` left in syncStore by a
 * previous signed-in session on this device can widen a guest past 1 km.
 */
function resolveViewerRadius(explicit: number | undefined): number | undefined {
  return clampRadiusForViewer(explicit ?? savedViewerRadius());
}

function withDistance<T extends { lat?: number; lng?: number; distanceKm?: number }>(row: T, userLat: number, userLng: number): T {
  return {
    ...row,
    distanceKm: (row.lat && row.lng) ? haversineKm(userLat, userLng, row.lat, row.lng) : 0,
  };
}

function isMissingSortOverloadError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  const code = String(err.code ?? "");
  const msg = String(err.message ?? "").toLowerCase();
  return code === "PGRST202" || code === "42883" || msg.includes("in_sort") || msg.includes("could not find the function");
}

function sortNearbyRows<T extends { ratingAvg?: number; ratingCount?: number; isNew?: boolean; distanceKm?: number; isBoosted?: boolean; openingDate?: string }>(
  rows: T[],
  sort: "nearby" | "rating" | "new"
): T[] {
  if (sort === "nearby") return rows;
  return [...rows].sort((a, b) => {
    if (sort === "rating") {
      const boostDiff = Number(Boolean(b.isBoosted)) - Number(Boolean(a.isBoosted));
      if (boostDiff !== 0) return boostDiff;
      const ratingDiff = (b.ratingAvg ?? 0) - (a.ratingAvg ?? 0);
      if (ratingDiff !== 0) return ratingDiff;
      const countDiff = (b.ratingCount ?? 0) - (a.ratingCount ?? 0);
      if (countDiff !== 0) return countDiff;
    } else if (sort === "new") {
      const newDiff = Number(Boolean(b.isNew)) - Number(Boolean(a.isNew));
      if (newDiff !== 0) return newDiff;
      const dateDiff = (b.openingDate ? Date.parse(b.openingDate) : 0) - (a.openingDate ? Date.parse(a.openingDate) : 0);
      if (dateDiff !== 0) return dateDiff;
    }
    return (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity);
  });
}

async function queryNearbyRpc(
  rpcName: "businesses_nearby" | "providers_nearby",
  params: FeedParams,
  userLat: number,
  userLng: number,
  viewerRadius: number | undefined,
  from: number,
  limit: number
): Promise<{ rows: unknown[]; usedFallbackSort: boolean }> {
  const sb = getSupabase();
  const sort = params.sort ?? "nearby";
  const baseArgs = {
    in_lng: userLng,
    in_lat: userLat,
    in_radius_km: viewerRadius ?? GLOBAL_RADIUS_KM,
    in_category: params.category ?? undefined,
    in_category_ids: params.categoryIds ?? undefined,
  };

  if (sort === "nearby") {
    const { data, error } = await sb.rpc(rpcName, {
      ...baseArgs,
      in_limit: limit,
      in_offset: from,
    });
    throwIfError(error);
    return { rows: (data as unknown[]) ?? [], usedFallbackSort: false };
  }

  const sortedArgs = {
    ...baseArgs,
    in_limit: limit,
    in_offset: from,
    in_sort: sort,
  } as typeof baseArgs & { in_limit: number; in_offset: number };
  const sortedRes = await sb.rpc(rpcName, sortedArgs);

  if (!sortedRes.error) {
    return { rows: (sortedRes.data as unknown[]) ?? [], usedFallbackSort: false };
  }

  if (!isMissingSortOverloadError(sortedRes.error)) {
    throwIfError(sortedRes.error);
  }

  // Fallback when the 8-arg RPC migration has not yet been applied: fetch up to
  // the 100-row RPC cap inside the same ST_DWithin radius and sort client-side.
  const fallbackRes = await sb.rpc(rpcName, {
    ...baseArgs,
    in_limit: 100,
    in_offset: 0,
  });
  throwIfError(fallbackRes.error);
  return { rows: (fallbackRes.data as unknown[]) ?? [], usedFallbackSort: true };
}

function paginateNearby<T>(
  visible: T[],
  rawCount: number,
  usedFallbackSort: boolean,
  sort: "nearby" | "rating" | "new",
  from: number,
  limit: number,
  sortFn: (rows: T[]) => T[]
): Page<T> {
  const data = usedFallbackSort ? sortFn(visible).slice(from, from + limit) : visible;
  const hasMore = usedFallbackSort ? from + limit < visible.length : rawCount === limit;
  return {
    data,
    page: {
      next_cursor: hasMore ? String(from + limit) : null,
      has_more: hasMore,
    },
  };
}

export const discoveryService = {
  async businesses(p: FeedParams = {}): Promise<Page<Business>> {
    const { from, limit } = cursorToRange(p.cursor);
    const userLat = p.lat ?? DEFAULT_LAT;
    const userLng = p.lng ?? DEFAULT_LNG;
    const viewerRadius = resolveViewerRadius(p.radius);
    const sort = p.sort ?? "nearby";

    const { rows, usedFallbackSort } = await queryNearbyRpc(
      "businesses_nearby",
      p,
      userLat,
      userLng,
      viewerRadius,
      from,
      limit
    );
    const visible = (await visibleMarketplaceEntries(toCamel<Business[]>(rows))).map((b) => ({
      ...withDistance(b, userLat, userLng),
      coverImage: getRelatableBusinessCover(b),
      gallery: getRelatableBusinessGallery(b),
    }));

    return paginateNearby(visible, rows.length, usedFallbackSort, sort, from, limit, (r) => sortNearbyRows(r, sort));
  },

  async providers(p: FeedParams = {}): Promise<Page<Provider>> {
    if (syncStore.getItem("settings_new_prov") === "false") {
      return toPage<Provider>([], 0, 0, 10);
    }
    const { from, limit } = cursorToRange(p.cursor);
    const userLat = p.lat ?? DEFAULT_LAT;
    const userLng = p.lng ?? DEFAULT_LNG;
    const viewerRadius = resolveViewerRadius(p.radius);
    const sort = p.sort ?? "nearby";

    const { rows, usedFallbackSort } = await queryNearbyRpc(
      "providers_nearby",
      p,
      userLat,
      userLng,
      viewerRadius,
      from,
      limit
    );
    const visible = (await visibleMarketplaceEntries(toCamel<Provider[]>(rows))).map((prov) => ({
      ...withDistance(prov, userLat, userLng),
      avatar: getRelatableProviderAvatar(prov),
    }));

    return paginateNearby(visible, rows.length, usedFallbackSort, sort, from, limit, (r) => sortNearbyRows(r, sort));
  },

  // Plain public select + client-side distance filter, not a PostGIS RPC like
  // businesses/providers use — admin-vetted public POIs don't carry the same
  // scraping/privacy motivation that justified hiding lat/lng behind an RPC
  // for those, and the expected place count is far lower.
  async places(p: { lat?: number; lng?: number; radius?: number } = {}): Promise<Place[]> {
    const sb = getSupabase();
    // Bounded: this used to pull every active place row on every call (P7). 200 is far above what any screen shows,
    // and the nearest-first ordering happens below.
    const { data, error } = await sb.from("places").select("*").eq("status", "ACTIVE").limit(200);
    throwIfError(error);
    const rows = await visibleMarketplaceEntries(toCamel<Place[]>(data ?? []));
    if (!p.lat || !p.lng) return rows;
    const userLat = p.lat, userLng = p.lng;
    const withDist = rows.map((r) => ({ ...r, distanceKm: (r.lat && r.lng) ? haversineKm(userLat, userLng, r.lat, r.lng) : Infinity }));
    return p.radius ? withDist.filter((r) => r.distanceKm <= p.radius!) : withDist;
  },

  async getPlace(id: string): Promise<Place | undefined> {
    const sb = getSupabase();
    const { data, error } = await sb.from("places").select("*").eq("id", id).maybeSingle();
    throwIfError(error);
    return data ? (await visibleMarketplaceEntries([toCamel<Place>(data)]))[0] : undefined;
  },

  async getBusiness(id: string, lat?: number, lng?: number): Promise<Business | undefined> {
    const sb = getSupabase();
    // Pull the business plus its child catalog + offers in one round-trip,
    // then reshape to the nested Business type the screens expect.
    const { data, error } = await sb
      .from("businesses")
      .select("*, catalog:catalog_items(*), portfolio:business_portfolio_items(*)")
      .eq("id", id)
      .maybeSingle();
    throwIfError(error);
    if (!data) return undefined;
    const b = toCamel<Business>(data);
    if (!(await visibleMarketplaceEntries([b])).length) return undefined;
    b.distanceKm = (lat && lng && b.lat && b.lng) ? haversineKm(lat, lng, b.lat, b.lng) : 0;
    return b;
  },

  async getProvider(id: string, lat?: number, lng?: number): Promise<Provider | undefined> {
    const sb = getSupabase();
    const { data, error } = await sb
      .from("providers")
      .select("*, portfolio:portfolio_items(*)")
      .eq("id", id)
      .maybeSingle();
    throwIfError(error);
    if (!data) return undefined;
    const prov = toCamel<Provider>(data);
    if (!(await visibleMarketplaceEntries([prov])).length) return undefined;
    prov.distanceKm = (lat && lng && prov.lat && prov.lng) ? haversineKm(lat, lng, prov.lat, prov.lng) : 0;
    return prov;
  },

  async search(
    q: string,
    opts: { lat?: number; lng?: number; radius?: number; bizCursor?: string | null; provCursor?: string | null } = {}
  ): Promise<{ businesses: Page<Business>; providers: Page<Provider> }> {
    const sb = getSupabase();
    // PostgREST .or() takes a `,`-delimited list of `column.op.value`
    // conditions — a raw `,` `(` or `)` in user input could inject an extra
    // condition (e.g. break the status=ACTIVE/deleted_at-is-null intent) or
    // surface suspended/deleted listings (Security Audit M-2). Strip the
    // filter metacharacters before building the %term% pattern.
    const safeQ = q.replace(/[,()]/g, "").trim();
    const term = `%${safeQ}%`;
    const { from: bizFrom, to: bizTo, limit: bizLimit } = cursorToRange(opts.bizCursor);
    const { from: provFrom, to: provTo, limit: provLimit } = cursorToRange(opts.provCursor);

    // With a location, search runs in the database (20260986): bounded by radius, ordered nearest first, and matching
    // what a shop sells as well as its name (S1, S2). The plain filter below stays for the no-location case.
    if (opts.lat != null && opts.lng != null) {
      const args = { in_q: safeQ, in_lat: opts.lat, in_lng: opts.lng, in_radius_km: clampRadiusForViewer(opts.radius ?? 25) ?? 25 };
      const [bizRpc, provRpc] = await Promise.all([
        sb.rpc("search_businesses_nearby", { ...args, in_limit: bizLimit, in_offset: bizFrom }),
        sb.rpc("search_providers_nearby", { ...args, in_limit: provLimit, in_offset: provFrom }),
      ]);
      if (!bizRpc.error && !provRpc.error) {
        // Same photo enrichment as the Explore feeds: without it a shop that has no cover photo is a blank tile here
        // but a curated image in Explore.
        const bizRows = toCamel<Business[]>(bizRpc.data ?? []).map((b) => ({
          ...withDistance(b, opts.lat!, opts.lng!),
          coverImage: getRelatableBusinessCover(b),
          gallery: getRelatableBusinessGallery(b),
        }));
        const provRows = toCamel<Provider[]>(provRpc.data ?? []).map((p) => ({
          ...withDistance(p, opts.lat!, opts.lng!),
          avatar: getRelatableProviderAvatar(p),
        }));
        // A page shorter than the limit is the last one — the RPC doesn't count the whole set, and counting it would
        // cost a second scan for a number the UI only uses to decide whether to offer "Load more".
        const pageOf = <T,>(rows: T[], from: number, limit: number): Page<T> => ({
          data: rows,
          page: { next_cursor: rows.length === limit ? String(from + limit) : null, has_more: rows.length === limit },
        });
        const businesses = pageOf(bizRows, bizFrom, bizLimit);
        const providers = pageOf(provRows, provFrom, provLimit);
        // Keep cursors based on the unfiltered server pages.
        [businesses.data, providers.data] = await Promise.all([
          visibleMarketplaceEntries(businesses.data),
          visibleMarketplaceEntries(providers.data),
        ]);
        return { businesses, providers };
      }
      // Fall through to the filter search if the functions aren't deployed yet.
    }

    const [bizRes, provRes] = await Promise.all([
      sb.from("businesses").select("*", { count: "exact" }).eq("status", "ACTIVE").eq("owner_enabled", true).is("deleted_at", null).or(`name.ilike.${term},category_name.ilike.${term}`).range(bizFrom, bizTo),
      sb.from("providers").select("*", { count: "exact" }).eq("status", "ACTIVE").eq("owner_enabled", true).is("deleted_at", null).or(`display_name.ilike.${term},category_name.ilike.${term}`).range(provFrom, provTo),
    ]);
    throwIfError(bizRes.error);
    throwIfError(provRes.error);

    const userLat = opts.lat ?? DEFAULT_LAT;
    const userLng = opts.lng ?? DEFAULT_LNG;

    const bizPage = toPage<Business>(bizRes.data, bizRes.count, bizFrom, bizLimit);
    bizPage.data = (await visibleMarketplaceEntries(bizPage.data)).map((b) => ({
      ...withDistance(b, userLat, userLng),
      coverImage: getRelatableBusinessCover(b),
      gallery: getRelatableBusinessGallery(b),
    }));

    const provPage = toPage<Provider>(provRes.data, provRes.count, provFrom, provLimit);
    provPage.data = (await visibleMarketplaceEntries(provPage.data)).map((prov) => ({ ...withDistance(prov, userLat, userLng), avatar: getRelatableProviderAvatar(prov) }));

    return { businesses: bizPage, providers: provPage };
  },

  /** Save a search term so the user is notified when a new nearby listing matches it. */
  async saveSearch(query: string, lat?: number, lng?: number, radiusKm = 5): Promise<void> {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) throw new Error("Sign in to save a search and get told when something new matches it.");
    const { error } = await sb.from("saved_searches").upsert(
      { user_id: uid, query: query.trim(), lat: lat ?? null, lng: lng ?? null, radius_km: radiusKm },
      { onConflict: "user_id,query" }
    );
    throwIfError(error);
  },

  async savedSearches(): Promise<SavedSearch[]> {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) return [];
    const { data, error } = await sb
      .from("saved_searches")
      .select("id, query, radius_km, created_at")
      .eq("user_id", uid)
      .order("created_at", { ascending: false });
    if (error) return [];
    return (data ?? []).map((r) => ({ id: r.id, query: r.query, radiusKm: r.radius_km, createdAt: r.created_at }));
  },

  async removeSavedSearch(id: string): Promise<void> {
    const sb = getSupabase();
    const uid = await currentUserId();
    if (!uid) return;
    await sb.from("saved_searches").delete().eq("id", id).eq("user_id", uid);
  },
};
