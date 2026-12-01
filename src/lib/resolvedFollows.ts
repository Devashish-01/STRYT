import type { FollowedUserProfile } from "@/services/engagement/socialService";

export type BookmarksTab = "BUSINESS" | "PROVIDER" | "REQUEST" | "POST" | "FOLLOWING";
const VALID_BOOKMARKS_TABS: readonly BookmarksTab[] = ["BUSINESS", "PROVIDER", "REQUEST", "POST", "FOLLOWING"];

export function parseBookmarksTab(raw: string | null): BookmarksTab {
  const upper = raw?.toUpperCase() as BookmarksTab | undefined;
  return upper && (VALID_BOOKMARKS_TABS as readonly string[]).includes(upper) ? upper : "BUSINESS";
}

export function mergeSortedUniqueIds(...groups: readonly (readonly string[])[]): string[] {
  const set = new Set<string>();
  for (const group of groups) {
    for (const id of group) {
      if (id) set.add(id);
    }
  }
  return Array.from(set).sort();
}

export function partitionFollowIds(follows: readonly { type: string; id: string }[]): {
  businessIds: string[];
  providerIds: string[];
  userIds: string[];
} {
  const biz: string[] = [];
  const prov: string[] = [];
  const usr: string[] = [];
  for (const item of follows) {
    const kind = item.type.toUpperCase();
    if (kind === "BUSINESS") biz.push(item.id);
    else if (kind === "PROVIDER") prov.push(item.id);
    else if (kind === "USER") usr.push(item.id);
  }
  return {
    businessIds: mergeSortedUniqueIds(biz),
    providerIds: mergeSortedUniqueIds(prov),
    userIds: mergeSortedUniqueIds(usr),
  };
}

export interface MarketplaceFollowable {
  id: string;
  status?: string | null;
  ownerEnabled?: boolean | null;
  deletedAt?: string | null;
}

export function isActiveMarketplaceListing(item: MarketplaceFollowable): boolean {
  return (
    item.status !== "DELETED" &&
    item.status !== "SUSPENDED" &&
    item.status !== "REJECTED" &&
    item.ownerEnabled !== false &&
    !item.deletedAt
  );
}

/**
 * Filters fetched entities down to live followed targets so `followingCount` on
 * Profile matches the rows actually rendered on `/bookmarks?tab=following`.
 */
export function resolveFollowingEntities<B extends MarketplaceFollowable, P extends MarketplaceFollowable>(params: {
  allBusinesses: readonly B[];
  allProviders: readonly P[];
  followUsers: readonly FollowedUserProfile[];
  followBusinessIds: readonly string[];
  followProviderIds: readonly string[];
}) {
  const bizSet = new Set(params.followBusinessIds);
  const provSet = new Set(params.followProviderIds);

  const followBusinesses = params.allBusinesses.filter(
    (b) => bizSet.has(b.id) && isActiveMarketplaceListing(b)
  );
  const followProviders = params.allProviders.filter(
    (p) => provSet.has(p.id) && isActiveMarketplaceListing(p)
  );

  return {
    followBusinesses,
    followProviders,
    followUsers: params.followUsers,
    followingCount: followBusinesses.length + followProviders.length + params.followUsers.length,
  };
}
