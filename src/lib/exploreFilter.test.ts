import { describe, it, expect } from "vitest";
import { categoryMatchIds, descendantCategoryIds } from "./categoryTree";
import {
  countActiveExploreFilters,
  filterBusinesses,
  filterProviders,
  mergeExploreItems,
} from "./exploreFilter";
import type { Business, Category, Provider } from "@/types";

function makeBusiness(overrides: Partial<Business> = {}): Business {
  return {
    id: "b1",
    ownerUserId: "u1",
    name: "Test Shop",
    slug: "test-shop",
    categoryId: "c1",
    categoryName: "Food",
    subCategory: "Grocery",
    description: "",
    addressLine1: "Main Road",
    city: "Pune",
    pincode: "411028",
    lat: 18.5,
    lng: 73.9,
    distanceKm: 1.5,
    phone: "9999999999",
    hours: "Mon-Sun 00:00-23:59",
    isOpenNow: true,
    isAvailableNow: true,
    openingDate: "2026-10-01",
    isNew: false,
    status: "ACTIVE",
    coverImage: "",
    gallery: [],
    ratingAvg: 4.5,
    ratingCount: 10,
    viewCount: 0,
    isFeatured: false,
    isVerified: false,
    tags: [],
    catalog: [],
    ...overrides,
  };
}

function makeProvider(overrides: Partial<Provider> = {}): Provider {
  return {
    id: "p1",
    userId: "u2",
    displayName: "Test Helper",
    categoryId: "c2",
    categoryName: "Home",
    bio: "",
    avatar: "",
    lat: 18.5,
    lng: 73.9,
    distanceKm: 1.2,
    serviceRadiusKm: 5,
    startingPrice: 299,
    availabilityNote: "Mon-Sun 00:00-23:59",
    status: "ACTIVE",
    isVerified: false,
    ratingAvg: 4.2,
    ratingCount: 8,
    jobsDone: 12,
    responseTime: "15m",
    isNew: false,
    skills: [],
    portfolio: [],
    phone: "9999999999",
    isAvailableNow: true,
    catalog: [],
    ...overrides,
  };
}

describe("categoryTree descendant matching", () => {
  const tree: Category[] = [
    {
      id: "c-food",
      parentId: null,
      name: "Food",
      slug: "food",
      kind: "BUSINESS",
      icon: "🍔",
      color: "#000",
      children: [
        {
          id: "c-food-kirana",
          parentId: "c-food",
          name: "Kirana",
          slug: "kirana",
          kind: "BUSINESS",
          icon: "🛒",
          color: "#000",
          children: [
            {
              id: "c-food-organic",
              parentId: "c-food-kirana",
              name: "Organic",
              slug: "organic",
              kind: "BUSINESS",
              icon: "🥬",
              color: "#000",
              children: [],
            },
          ],
        },
      ],
    },
  ];

  it("collects all nested child ids for a parent category", () => {
    expect(descendantCategoryIds(tree[0])).toEqual(["c-food-kirana", "c-food-organic"]);
    expect(categoryMatchIds(tree, "c-food")).toEqual(["c-food", "c-food-kirana", "c-food-organic"]);
    expect(categoryMatchIds(tree, "c-food-kirana")).toEqual(["c-food-kirana", "c-food-organic"]);
    expect(categoryMatchIds(tree, null)).toBeUndefined();
  });
});

describe("exploreFilter helpers", () => {
  it("filters businesses by openNow, deliveryOnly, and verifiedOnly", () => {
    const openDeliveryVerified = makeBusiness({
      id: "b-all",
      deliveryEnabled: true,
      isVerified: true,
      isAvailableNow: true,
    });
    const closedShop = makeBusiness({
      id: "b-closed",
      hours: "",
      isOpenNow: false,
      isAvailableNow: false,
      deliveryEnabled: true,
      isVerified: true,
    });
    const pickupOnly = makeBusiness({
      id: "b-pickup",
      deliveryEnabled: false,
      isVerified: true,
    });

    const list = [openDeliveryVerified, closedShop, pickupOnly];
    expect(filterBusinesses(list, { openNow: true, deliveryOnly: false, verifiedOnly: false }).map((b) => b.id)).toEqual([
      "b-all",
      "b-pickup",
    ]);
    expect(filterBusinesses(list, { openNow: false, deliveryOnly: true, verifiedOnly: false }).map((b) => b.id)).toEqual([
      "b-all",
      "b-closed",
    ]);
    expect(filterBusinesses(list, { openNow: true, deliveryOnly: true, verifiedOnly: true }).map((b) => b.id)).toEqual([
      "b-all",
    ]);
  });

  it("hides providers when deliveryOnly is enabled and filters by openNow/verifiedOnly", () => {
    const provs = [
      makeProvider({ id: "p-ok", isVerified: true, isAvailableNow: true }),
      makeProvider({ id: "p-off", isVerified: true, availabilityNote: "", isAvailableNow: false }),
    ];
    expect(filterProviders(provs, { openNow: false, deliveryOnly: true, verifiedOnly: false })).toEqual([]);
    expect(filterProviders(provs, { openNow: true, deliveryOnly: false, verifiedOnly: true }).map((p) => p.id)).toEqual([
      "p-ok",
    ]);
  });

  it("merges businesses and providers uniformly across nearby, rating, and new sorts", () => {
    const bNear = makeBusiness({ id: "b-near", distanceKm: 0.8, ratingAvg: 3.9, openingDate: "2026-08-01" });
    const bTop = makeBusiness({ id: "b-top", distanceKm: 3.2, ratingAvg: 4.9, openingDate: "2026-09-01" });
    const pMid = makeProvider({ id: "p-mid", distanceKm: 1.4, ratingAvg: 4.7, isNew: true });

    expect(mergeExploreItems([bNear, bTop], [pMid], "nearby").map((x) => x.data.id)).toEqual([
      "b-near",
      "p-mid",
      "b-top",
    ]);
    expect(mergeExploreItems([bNear, bTop], [pMid], "rating").map((x) => x.data.id)).toEqual([
      "b-top",
      "p-mid",
      "b-near",
    ]);
    expect(mergeExploreItems([bNear, bTop], [pMid], "new").map((x) => x.data.id)).toEqual([
      "p-mid",
      "b-top",
      "b-near",
    ]);
  });

  it("counts active filters accurately", () => {
    expect(countActiveExploreFilters(null, null, { openNow: false, deliveryOnly: false, verifiedOnly: false })).toBe(0);
    expect(countActiveExploreFilters("c-food", "c-food-kirana", { openNow: true, deliveryOnly: true, verifiedOnly: false })).toBe(4);
  });
});
