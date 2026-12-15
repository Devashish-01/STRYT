import { haversineExactKm } from "@/lib/geocode";
import { normalizeSearchText } from "@/lib/searchText";
import { evaluateProviderAvailability } from "@/utils/availability";
import { WORLD_RADIUS_KM } from "@/utils/constants";
import type { Business, Provider } from "@/types";

export type SearchListingItem =
  | {
      kind: "business";
      id: string;
      name: string;
      distanceKm?: number;
      isOpenNow: boolean;
      ratingAvg: number;
      business: Business;
    }
  | {
      kind: "provider";
      id: string;
      name: string;
      distanceKm?: number;
      isOpenNow: boolean;
      ratingAvg: number;
      provider: Provider;
    };

export interface PartitionedSearchResults {
  local: SearchListingItem[];
  farther: SearchListingItem[];
  unknown: SearchListingItem[];
  deferred: SearchListingItem[];
  allOrdered: SearchListingItem[];
  totalCount: number;
  isComplete: boolean;
}

export function hasValidCoordinates(lat?: number | null, lng?: number | null): boolean {
  return (
    typeof lat === "number" &&
    Number.isFinite(lat) &&
    typeof lng === "number" &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

/**
 * Unrounded distance in km from a single search origin, or undefined when either end lacks valid coordinates.
 * Never returns 0 for missing coordinates.
 */
export function computeExactDistanceKm(
  originLat: number | undefined | null,
  originLng: number | undefined | null,
  itemLat: number | undefined | null,
  itemLng: number | undefined | null,
): number | undefined {
  if (!hasValidCoordinates(originLat, originLng) || !hasValidCoordinates(itemLat, itemLng)) {
    return undefined;
  }
  return haversineExactKm(originLat!, originLng!, itemLat!, itemLng!);
}

export function nameMatchTier(name: string, query: string): number {
  const normQ = normalizeSearchText(query).toLowerCase();
  if (!normQ) return 0;
  const normName = normalizeSearchText(name).toLowerCase();
  if (normName === normQ) return 0;
  if (normName.startsWith(normQ)) return 1;
  if (normName.includes(normQ)) return 2;
  const alnumQ = normQ.replace(/[^a-z0-9]+/g, " ").trim();
  const alnumName = normName.replace(/[^a-z0-9]+/g, " ").trim();
  if (alnumQ && alnumName.includes(alnumQ)) return 2;
  return 3;
}

const DISTANCE_EPSILON_KM = 1e-6; // 1 millimetre tolerance for float equality tie-breaking
const BOUNDARY_EPSILON_KM = 1e-5; // 1 cm tolerance aligns PostGIS sphere (6370986m) and JS (6371000m) at exact 500m boundaries

export function compareSearchListings(
  a: Pick<SearchListingItem, "kind" | "id" | "name" | "distanceKm" | "ratingAvg">,
  b: Pick<SearchListingItem, "kind" | "id" | "name" | "distanceKm" | "ratingAvg">,
  query: string,
): number {
  const da = a.distanceKm != null && Number.isFinite(a.distanceKm) ? a.distanceKm : Infinity;
  const db = b.distanceKm != null && Number.isFinite(b.distanceKm) ? b.distanceKm : Infinity;
  if (da !== db && Math.abs(da - db) > DISTANCE_EPSILON_KM) {
    return da - db;
  }
  const tierDiff = nameMatchTier(a.name, query) - nameMatchTier(b.name, query);
  if (tierDiff !== 0) return tierDiff;
  const ratingDiff = (b.ratingAvg ?? 0) - (a.ratingAvg ?? 0);
  if (Math.abs(ratingDiff) > 1e-6) return ratingDiff;
  return `${a.kind}:${a.id}`.localeCompare(`${b.kind}:${b.id}`);
}

export function toBusinessListingItem(
  b: Business,
  origin?: { lat?: number | null; lng?: number | null },
): SearchListingItem {
  const hasOrigin = origin ? hasValidCoordinates(origin.lat, origin.lng) : false;
  const distanceKm = hasOrigin
    ? computeExactDistanceKm(origin!.lat, origin!.lng, b.lat, b.lng)
    : b.distanceKm != null && Number.isFinite(b.distanceKm) && hasValidCoordinates(b.lat, b.lng)
      ? b.distanceKm
      : undefined;
  return {
    kind: "business",
    id: b.id,
    name: b.name,
    distanceKm,
    isOpenNow: evaluateProviderAvailability(b.hours, b.isAvailableNow, b.availableUntil).isOpenNow,
    ratingAvg: b.ratingAvg ?? 0,
    business: distanceKm !== b.distanceKm ? { ...b, distanceKm } : b,
  };
}

export function toProviderListingItem(
  p: Provider,
  origin?: { lat?: number | null; lng?: number | null },
): SearchListingItem {
  const hasOrigin = origin ? hasValidCoordinates(origin.lat, origin.lng) : false;
  const distanceKm = hasOrigin
    ? computeExactDistanceKm(origin!.lat, origin!.lng, p.lat, p.lng)
    : p.distanceKm != null && Number.isFinite(p.distanceKm) && hasValidCoordinates(p.lat, p.lng)
      ? p.distanceKm
      : undefined;
  return {
    kind: "provider",
    id: p.id,
    name: p.displayName,
    distanceKm,
    isOpenNow: evaluateProviderAvailability(p.availabilityNote, p.isAvailableNow, p.availableUntil).isOpenNow,
    ratingAvg: p.ratingAvg ?? 0,
    provider: distanceKm !== p.distanceKm ? { ...p, distanceKm } : p,
  };
}

type SearchBucket = 0 | 1 | 2;

function bucketOf(item: SearchListingItem, radiusKm: number, hasOrigin: boolean, isWorld: boolean): SearchBucket {
  if (!hasOrigin || item.distanceKm == null || !Number.isFinite(item.distanceKm)) return 2;
  // 1 cm tolerance prevents IEEE-754 mantissa drift or PostGIS/JS earth-radius variance from
  // pushing an exact 500 m point into "Farther away" while keeping 500.1+ m / 501 m excluded.
  if (isWorld || item.distanceKm <= radiusKm + BOUNDARY_EPSILON_KM) return 0;
  return 1;
}

function comparePartitioned(
  a: SearchListingItem,
  b: SearchListingItem,
  query: string,
  radiusKm: number,
  hasOrigin: boolean,
  isWorld: boolean,
): number {
  const ba = bucketOf(a, radiusKm, hasOrigin, isWorld);
  const bb = bucketOf(b, radiusKm, hasOrigin, isWorld);
  if (ba !== bb) return ba - bb;
  return compareSearchListings(a, b, query);
}

/**
 * Unifies businesses + providers under a single origin and unrounded radius,
 * applying `openOnly` consistently before counting and sorting every section nearest-first.
 * When either underlying stream is still paginated (`frontier.*HasMore`), holds back items
 * strictly beyond the certified monotone merge frontier so nearest-first cross-entity order
 * never shifts backwards when additional pages arrive.
 */
export function formatSearchRadius(km: number, worldLabel: string): string {
  if (km >= WORLD_RADIUS_KM) return worldLabel;
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km} km`;
}

export function partitionSearchListings(params: {
  businesses: readonly Business[];
  providers: readonly Provider[];
  query: string;
  radiusKm: number;
  origin?: { lat?: number | null; lng?: number | null };
  openOnly?: boolean;
  frontier?: {
    bizHasMore: boolean;
    provHasMore: boolean;
    lastRawBiz?: Business;
    lastRawProv?: Provider;
  };
}): PartitionedSearchResults {
  const hasOrigin = params.origin ? hasValidCoordinates(params.origin.lat, params.origin.lng) : false;
  const deduped = new Map<string, SearchListingItem>();
  for (const b of params.businesses) {
    const item = toBusinessListingItem(b, hasOrigin ? params.origin : undefined);
    deduped.set(`business:${item.id}`, item);
  }
  for (const p of params.providers) {
    const item = toProviderListingItem(p, hasOrigin ? params.origin : undefined);
    deduped.set(`provider:${item.id}`, item);
  }

  const allItems = [...deduped.values()].filter((item) => !params.openOnly || item.isOpenNow);
  const isWorld = params.radiusKm >= WORLD_RADIUS_KM;

  let cutoff: SearchListingItem | null = null;
  if (params.frontier) {
    const bizTail = params.frontier.bizHasMore && params.frontier.lastRawBiz
      ? toBusinessListingItem(params.frontier.lastRawBiz, hasOrigin ? params.origin : undefined)
      : null;
    const provTail = params.frontier.provHasMore && params.frontier.lastRawProv
      ? toProviderListingItem(params.frontier.lastRawProv, hasOrigin ? params.origin : undefined)
      : null;

    // Confirm a stream is sorted in the same bucket+distance order before enforcing its frontier,
    // so pre-migration unsorted responses still surface all rows rather than hiding near matches.
    const firstBiz = params.businesses[0] ? toBusinessListingItem(params.businesses[0], hasOrigin ? params.origin : undefined) : null;
    const firstProv = params.providers[0] ? toProviderListingItem(params.providers[0], hasOrigin ? params.origin : undefined) : null;
    const bizSorted = !bizTail || !firstBiz || comparePartitioned(firstBiz, bizTail, params.query, params.radiusKm, hasOrigin, isWorld) <= 0;
    const provSorted = !provTail || !firstProv || comparePartitioned(firstProv, provTail, params.query, params.radiusKm, hasOrigin, isWorld) <= 0;

    if (bizSorted && bizTail) cutoff = bizTail;
    if (provSorted && provTail) {
      cutoff = cutoff == null || comparePartitioned(provTail, cutoff, params.query, params.radiusKm, hasOrigin, isWorld) < 0
        ? provTail
        : cutoff;
    }
  }

  const local: SearchListingItem[] = [];
  const farther: SearchListingItem[] = [];
  const unknown: SearchListingItem[] = [];
  const deferred: SearchListingItem[] = [];

  for (const item of allItems) {
    if (cutoff && comparePartitioned(item, cutoff, params.query, params.radiusKm, hasOrigin, isWorld) > 0) {
      deferred.push(item);
      continue;
    }
    const bucket = bucketOf(item, params.radiusKm, hasOrigin, isWorld);
    if (bucket === 2) unknown.push(item);
    else if (bucket === 0) local.push(item);
    else farther.push(item);
  }

  local.sort((a, b) => compareSearchListings(a, b, params.query));
  farther.sort((a, b) => compareSearchListings(a, b, params.query));
  unknown.sort((a, b) => compareSearchListings(a, b, params.query));
  deferred.sort((a, b) => comparePartitioned(a, b, params.query, params.radiusKm, hasOrigin, isWorld));

  const allOrdered = [...local, ...farther, ...unknown];
  const isComplete = !params.frontier?.bizHasMore && !params.frontier?.provHasMore && deferred.length === 0;
  return {
    local,
    farther,
    unknown,
    deferred,
    allOrdered,
    totalCount: allOrdered.length,
    isComplete,
  };
}
