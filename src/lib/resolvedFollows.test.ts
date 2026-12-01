import { describe, expect, it } from "vitest";
import {
  isActiveMarketplaceListing,
  mergeSortedUniqueIds,
  parseBookmarksTab,
  partitionFollowIds,
  resolveFollowingEntities,
} from "./resolvedFollows";

describe("resolvedFollows", () => {
  it("parses valid bookmarks tabs case-insensitively and falls back to BUSINESS", () => {
    expect(parseBookmarksTab("following")).toBe("FOLLOWING");
    expect(parseBookmarksTab("PROVIDER")).toBe("PROVIDER");
    expect(parseBookmarksTab("unknown")).toBe("BUSINESS");
    expect(parseBookmarksTab(null)).toBe("BUSINESS");
  });

  it("partitions follow keys case-insensitively into deterministic sorted unique IDs", () => {
    const out = partitionFollowIds([
      { type: "business", id: "b2" },
      { type: "BUSINESS", id: "b1" },
      { type: "BUSINESS", id: "b2" },
      { type: "provider", id: "p1" },
      { type: "USER", id: "u2" },
      { type: "user", id: "u1" },
    ]);
    expect(out).toEqual({
      businessIds: ["b1", "b2"],
      providerIds: ["p1"],
      userIds: ["u1", "u2"],
    });
    expect(mergeSortedUniqueIds(["b", "a"], ["a", "c"])).toEqual(["a", "b", "c"]);
  });

  it("excludes deleted, suspended, rejected, and owner-disabled listings from following", () => {
    expect(isActiveMarketplaceListing({ id: "1", status: "ACTIVE", ownerEnabled: true, deletedAt: null })).toBe(true);
    expect(isActiveMarketplaceListing({ id: "2", status: "DELETED" })).toBe(false);
    expect(isActiveMarketplaceListing({ id: "3", status: "SUSPENDED" })).toBe(false);
    expect(isActiveMarketplaceListing({ id: "4", status: "REJECTED" })).toBe(false);
    expect(isActiveMarketplaceListing({ id: "5", status: "ACTIVE", ownerEnabled: false })).toBe(false);
    expect(isActiveMarketplaceListing({ id: "6", status: "ACTIVE", deletedAt: "2026-12-01T00:00:00Z" })).toBe(false);
  });

  it("computes followingCount solely from live resolved targets (never ghost follows)", () => {
    const resolved = resolveFollowingEntities({
      allBusinesses: [
        { id: "b_active", status: "ACTIVE", ownerEnabled: true, deletedAt: null },
        { id: "b_deleted", status: "DELETED", ownerEnabled: false, deletedAt: "2026-12-01T00:00:00Z" },
        { id: "b_bookmarked_only", status: "ACTIVE", ownerEnabled: true, deletedAt: null },
      ],
      allProviders: [
        { id: "p_active", status: "ACTIVE", ownerEnabled: true, deletedAt: null },
        { id: "p_disabled", status: "ACTIVE", ownerEnabled: false, deletedAt: null },
      ],
      followUsers: [
        {
          id: "u1",
          name: "Priya",
          alias: "priya_nair",
          avatar: "",
          area: "Amanora",
          ratingAvg: 0,
          showNamePublicly: true,
          showCityPublicly: true,
          showRatingPublicly: true,
        },
      ],
      followBusinessIds: ["b_active", "b_deleted", "b_missing"],
      followProviderIds: ["p_active", "p_disabled", "p_missing"],
    });

    expect(resolved.followBusinesses.map((b) => b.id)).toEqual(["b_active"]);
    expect(resolved.followProviders.map((p) => p.id)).toEqual(["p_active"]);
    expect(resolved.followUsers.map((u) => u.id)).toEqual(["u1"]);
    expect(resolved.followingCount).toBe(3);
  });
});
