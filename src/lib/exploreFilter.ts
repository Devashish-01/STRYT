import { evaluateProviderAvailability } from "@/utils/availability";
import type { Business, Provider } from "@/types";

export type ExploreTab = "all" | "business" | "provider" | "requests";
export type ExploreSort = "nearby" | "rating" | "new";

export interface ExploreQuickFilters {
  openNow: boolean;
  deliveryOnly: boolean;
  verifiedOnly: boolean;
}

export type ExploreItem =
  | { kind: "business"; data: Business }
  | { kind: "provider"; data: Provider };

export function filterBusinesses(list: Business[], filters: ExploreQuickFilters): Business[] {
  return list.filter((b) => {
    if (filters.openNow && !evaluateProviderAvailability(b.hours, b.isAvailableNow, b.availableUntil).isOpenNow) {
      return false;
    }
    if (filters.deliveryOnly && !b.deliveryEnabled && !b.fulfillmentCapabilities?.delivery) {
      return false;
    }
    if (filters.verifiedOnly && !b.isVerified) {
      return false;
    }
    return true;
  });
}

export function filterProviders(list: Provider[], filters: ExploreQuickFilters): Provider[] {
  if (filters.deliveryOnly) return [];
  return list.filter((p) => {
    if (filters.openNow && !evaluateProviderAvailability(p.availabilityNote, p.isAvailableNow, p.availableUntil).isOpenNow) {
      return false;
    }
    if (filters.verifiedOnly && !p.isVerified) {
      return false;
    }
    return true;
  });
}

export function mergeExploreItems(
  businesses: Business[],
  providers: Provider[],
  sort: ExploreSort
): ExploreItem[] {
  const items: ExploreItem[] = [
    ...businesses.map((b): ExploreItem => ({ kind: "business", data: b })),
    ...providers.map((p): ExploreItem => ({ kind: "provider", data: p })),
  ];

  return items.sort((a, b) => {
    if (sort === "rating") {
      const aBoost = a.kind === "business" && Boolean(a.data.isBoosted) ? 1 : 0;
      const bBoost = b.kind === "business" && Boolean(b.data.isBoosted) ? 1 : 0;
      if (bBoost !== aBoost) return bBoost - aBoost;
      const ratingDiff = (b.data.ratingAvg ?? 0) - (a.data.ratingAvg ?? 0);
      if (ratingDiff !== 0) return ratingDiff;
      const countDiff = (b.data.ratingCount ?? 0) - (a.data.ratingCount ?? 0);
      if (countDiff !== 0) return countDiff;
    } else if (sort === "new") {
      const newDiff = Number(Boolean(b.data.isNew)) - Number(Boolean(a.data.isNew));
      if (newDiff !== 0) return newDiff;
      const aDate = a.kind === "business" && a.data.openingDate ? Date.parse(a.data.openingDate) : 0;
      const bDate = b.kind === "business" && b.data.openingDate ? Date.parse(b.data.openingDate) : 0;
      if (bDate !== aDate) return bDate - aDate;
    }
    return (a.data.distanceKm ?? Infinity) - (b.data.distanceKm ?? Infinity);
  });
}

export function countActiveExploreFilters(
  cat: string | null,
  sub: string | null,
  filters: ExploreQuickFilters
): number {
  return (
    (cat ? 1 : 0) +
    (sub ? 1 : 0) +
    (filters.openNow ? 1 : 0) +
    (filters.deliveryOnly ? 1 : 0) +
    (filters.verifiedOnly ? 1 : 0)
  );
}
