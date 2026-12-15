import { describe, expect, it } from "vitest";
import type { Business, Provider } from "@/types";
import { distanceLabel } from "@/lib/format";
import {
  compareSearchListings,
  computeExactDistanceKm,
  formatSearchRadius,
  hasValidCoordinates,
  partitionSearchListings,
} from "./searchResults";
import { WORLD_RADIUS_KM } from "@/utils/constants";

// Origin: Pimpri-Chinchwad / Pune sample point
const ORIGIN = { lat: 18.6298, lng: 73.7997 };

// 1 degree latitude ~= 111.1949 km at the equator / along a meridian
function pointNorthKm(km: number): { lat: number; lng: number } {
  // Binary search latitude delta so exact spherical distance matches km within 1 mm
  let lo = 0;
  let hi = 0.2;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    const d = computeExactDistanceKm(ORIGIN.lat, ORIGIN.lng, ORIGIN.lat + mid, ORIGIN.lng)!;
    if (d < km) lo = mid;
    else hi = mid;
  }
  return { lat: ORIGIN.lat + (lo + hi) / 2, lng: ORIGIN.lng };
}

function makeBiz(id: string, name: string, coords?: { lat?: number; lng?: number }, overrides: Partial<Business> = {}): Business {
  return {
    id,
    ownerUserId: "owner-1",
    name,
    categoryId: "c1",
    categoryName: "Services",
    lat: coords?.lat as number,
    lng: coords?.lng as number,
    phone: "9876543210",
    ratingAvg: 4.5,
    ratingCount: 10,
    isOpenNow: true,
    isAvailableNow: true,
    hours: "24x7",
    isVerified: true,
    coverImage: "",
    gallery: [],
    operatingModel: "SERVICE_APPOINTMENT",
    packageKey: "generic",
    enabledFeatures: ["bookings"],
    catalog: [],
    portfolio: [],
    broadcastRadius: 25,
    ...overrides,
  } as unknown as Business;
}

function makeProv(id: string, displayName: string, coords?: { lat?: number; lng?: number }, overrides: Partial<Provider> = {}): Provider {
  return {
    id,
    userId: `u-${id}`,
    displayName,
    categoryId: "c1",
    categoryName: "Services",
    lat: coords?.lat as number,
    lng: coords?.lng as number,
    bio: "",
    ratingAvg: 4.5,
    ratingCount: 10,
    startingPrice: 300,
    experienceYears: 3,
    isAvailableNow: true,
    availabilityNote: "24x7",
    isVerified: true,
    avatar: "",
    serviceRadiusKm: 25,
    portfolio: [],
    ...overrides,
  } as unknown as Provider;
}

describe("ISSUE-040 unrounded boundary, formatting, merge sort and partitioning", () => {
  it("separates 499 m, 500 m and 501 m cleanly against a 0.5 km radius without rounding 501 m down to 0.5 km", () => {
    const b499 = makeBiz("b-499", "Pool Club 499", pointNorthKm(0.499));
    const b500 = makeBiz("b-500", "Pool Club 500", pointNorthKm(0.500));
    const b501 = makeBiz("b-501", "Pool Club 501", pointNorthKm(0.501));

    const res = partitionSearchListings({
      businesses: [b501, b500, b499],
      providers: [],
      query: "pool",
      radiusKm: 0.5,
      origin: ORIGIN,
    });

    expect(res.local.map((x) => x.id)).toEqual(["b-499", "b-500"]);
    expect(res.farther.map((x) => x.id)).toEqual(["b-501"]);
    expect(distanceLabel(res.farther[0].distanceKm)).toBe("501 m");
    expect(formatSearchRadius(0.5, "World")).toBe("500 m");

    // Analytic 500 m float64 / PostGIS sphere-radius boundary must remain within 500 m while 501 m stays farther
    const exactAnalytic500 = makeBiz("b-exact-500", "Exact Analytic 500", {
      lat: ORIGIN.lat + 500 / ((Math.PI / 180) * 6371000),
      lng: ORIGIN.lng,
    });
    const resAnalytic = partitionSearchListings({
      businesses: [b501, exactAnalytic500],
      providers: [],
      query: "pool",
      radiusKm: 0.5,
      origin: ORIGIN,
    });
    expect(resAnalytic.local.map((x) => x.id)).toEqual(["b-exact-500"]);
    expect(resAnalytic.farther.map((x) => x.id)).toEqual(["b-501"]);
  });

  it("handles the 5 farther matches (0.7, 0.9, 0.9, 1.2, 1.3 km) mixed between businesses and providers with zero local matches at 500 m", () => {
    const b13 = makeBiz("b-13", "Pool Arena", pointNorthKm(1.3));
    const p09b = makeProv("p-09b", "Coach Alpha", pointNorthKm(0.9), { ratingAvg: 4.9 });
    const b07 = makeBiz("b-07", "Cue Lounge", pointNorthKm(0.7));
    const p12 = makeProv("p-12", "Snooker Mentor", pointNorthKm(1.2));
    const b09a = makeBiz("b-09a", "Pool Academy", pointNorthKm(0.9), { ratingAvg: 4.2 });

    const res = partitionSearchListings({
      businesses: [b13, b07, b09a],
      providers: [p09b, p12],
      query: "pool",
      radiusKm: 0.5,
      origin: ORIGIN,
    });

    expect(res.local).toHaveLength(0);
    expect(res.farther.map((x) => distanceLabel(x.distanceKm))).toEqual([
      "0.7 km",
      "0.9 km",
      "0.9 km",
      "1.2 km",
      "1.3 km",
    ]);
    // Equal 0.9 km broken deterministically: "Pool Academy" matches "pool" (tier 1 prefix) ahead of "Coach Alpha" (tier 3)
    expect(res.farther.map((x) => x.id)).toEqual(["b-07", "b-09a", "p-09b", "p-12", "b-13"]);
  });

  it("merges mixed local and farther results nearest-first within each section", () => {
    const bLocal = makeBiz("b-loc", "Pool Hall", pointNorthKm(0.35));
    const pLocal = makeProv("p-loc", "Pool Trainer", pointNorthKm(0.18));
    const bFar = makeBiz("b-far", "Pool Resort", pointNorthKm(1.1));
    const pFar = makeProv("p-far", "Pool Pro", pointNorthKm(0.75));

    const res = partitionSearchListings({
      businesses: [bFar, bLocal],
      providers: [pFar, pLocal],
      query: "pool",
      radiusKm: 0.5,
      origin: ORIGIN,
    });

    expect(res.local.map((x) => `${x.kind}:${x.id}`)).toEqual(["provider:p-loc", "business:b-loc"]);
    expect(res.farther.map((x) => `${x.kind}:${x.id}`)).toEqual(["provider:p-far", "business:b-far"]);
  });

  it("breaks equal distances by name match tier -> rating -> stable kind:id tie-breaker", () => {
    const a = { kind: "business" as const, id: "b-2", name: "Patel Classes", distanceKm: 1.0, ratingAvg: 4.2 };
    const b = { kind: "business" as const, id: "b-1", name: "Patel Classes Coaching", distanceKm: 1.0, ratingAvg: 5.0 };
    const c = { kind: "provider" as const, id: "p-1", name: "Other Coaching", distanceKm: 1.0, ratingAvg: 5.0 };
    const items = [c, b, a].sort((x, y) => compareSearchListings(x, y, "Patel Classes"));
    expect(items.map((x) => x.id)).toEqual(["b-2", "b-1", "p-1"]);
  });

  it("puts missing/invalid coordinates in unknown section and never labels them 0 km or nearby", () => {
    const missingCoords = makeBiz("b-missing", "No Pin Pool", undefined);
    const nullIsland = makeProv("p-zero", "Null Island Pro", { lat: 0, lng: 0 });
    const valid = makeBiz("b-valid", "Near Pool", pointNorthKm(0.25));

    expect(hasValidCoordinates(0, 0)).toBe(false);
    expect(hasValidCoordinates(null, undefined)).toBe(false);
    expect(distanceLabel(undefined)).toBe("Distance unknown");
    expect(distanceLabel(null)).toBe("Distance unknown");

    const res = partitionSearchListings({
      businesses: [missingCoords, valid],
      providers: [nullIsland],
      query: "pool",
      radiusKm: 0.5,
      origin: ORIGIN,
    });

    expect(res.local.map((x) => x.id)).toEqual(["b-valid"]);
    expect(res.farther).toHaveLength(0);
    expect(res.unknown.map((x) => x.id)).toEqual(["b-missing", "p-zero"]);
    expect(res.unknown.every((x) => x.distanceKm === undefined)).toBe(true);
  });

  it("puts all results in unknown when the viewer origin is missing", () => {
    const b = makeBiz("b-1", "Banyan Roast & Bake", pointNorthKm(0.3));
    const res = partitionSearchListings({
      businesses: [b],
      providers: [],
      query: "banyan",
      radiusKm: 5,
      origin: undefined,
    });

    expect(res.local).toHaveLength(0);
    expect(res.farther).toHaveLength(0);
    expect(res.unknown).toHaveLength(1);
    expect(res.unknown[0].distanceKm).toBeUndefined();
  });

  it("applies openOnly consistently before counting sections", () => {
    const openB = makeBiz("b-open", "Open Pool", pointNorthKm(0.2), { isAvailableNow: true, hours: "24x7" });
    const closedB = makeBiz("b-closed", "Closed Pool", pointNorthKm(0.1), { isAvailableNow: false, hours: "Closed" });
    const closedFarP = makeProv("p-closed", "Closed Far Pro", pointNorthKm(0.9), { isAvailableNow: false, availabilityNote: "Closed" });

    const res = partitionSearchListings({
      businesses: [openB, closedB],
      providers: [closedFarP],
      query: "pool",
      radiusKm: 0.5,
      origin: ORIGIN,
      openOnly: true,
    });

    expect(res.local.map((x) => x.id)).toEqual(["b-open"]);
    expect(res.farther).toHaveLength(0);
    expect(res.totalCount).toBe(1);
  });

  it("holds back items past a paginated stream frontier until load more advances that stream", () => {
    const b04 = makeBiz("b-04", "Pool B1", pointNorthKm(0.4));
    const b08 = makeBiz("b-08", "Pool B2", pointNorthKm(0.8));
    const p06 = makeProv("p-06", "Pool P1", pointNorthKm(0.6));
    const p11 = makeProv("p-11", "Pool P2", pointNorthKm(1.1));

    // Businesses stream is truncated at 0.8 km while providers ended at 1.1 km -> p-11 waits in deferred
    const page1 = partitionSearchListings({
      businesses: [b04, b08],
      providers: [p06, p11],
      query: "pool",
      radiusKm: 0.5,
      origin: ORIGIN,
      frontier: { bizHasMore: true, provHasMore: false, lastRawBiz: b08, lastRawProv: p11 },
    });

    expect(page1.local.map((x) => x.id)).toEqual(["b-04"]);
    expect(page1.farther.map((x) => x.id)).toEqual(["p-06", "b-08"]);
    expect(page1.deferred.map((x) => x.id)).toEqual(["p-11"]);
    expect(page1.isComplete).toBe(false);

    // Once page 2 delivers b-09 at 0.9 km and exhausts businesses, b-09 renders before p-11 cleanly
    const b09 = makeBiz("b-09", "Pool B3", pointNorthKm(0.9));
    const page2 = partitionSearchListings({
      businesses: [b04, b08, b09],
      providers: [p06, p11],
      query: "pool",
      radiusKm: 0.5,
      origin: ORIGIN,
      frontier: { bizHasMore: false, provHasMore: false, lastRawBiz: b09, lastRawProv: p11 },
    });
    expect(page2.farther.map((x) => x.id)).toEqual(["p-06", "b-08", "b-09", "p-11"]);
    expect(page2.deferred).toHaveLength(0);
    expect(page2.isComplete).toBe(true);
  });

  it("supports World discovery (Bengaluru viewer -> Pimpri-Chinchwad Patel Classes) while excluding missing coords from distance sort", () => {
    const bengaluruOrigin = { lat: 12.9716, lng: 77.5946 };
    const patelClasses = makeBiz("b-patel", "Patel Classes", { lat: 18.6298, lng: 73.7997 }, { broadcastRadius: 20000 });
    const noPin = makeBiz("b-nopin", "Patel Online", undefined);

    const res = partitionSearchListings({
      businesses: [noPin, patelClasses],
      providers: [],
      query: "Patel classes",
      radiusKm: WORLD_RADIUS_KM,
      origin: bengaluruOrigin,
    });

    expect(res.local.map((x) => x.id)).toEqual(["b-patel"]);
    expect(res.local[0].distanceKm).toBeGreaterThan(700);
    expect(res.unknown.map((x) => x.id)).toEqual(["b-nopin"]);
  });
});
