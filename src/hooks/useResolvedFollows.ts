import { useEffect, useMemo } from "react";
import { useApp } from "@/store";
import { useQuery } from "@/hooks/useApi";
import { businessService, providerService, socialService } from "@/services";
import type { FollowedUserProfile } from "@/services/engagement/socialService";
import {
  mergeSortedUniqueIds,
  partitionFollowIds,
  resolveFollowingEntities,
} from "@/lib/resolvedFollows";
import type { FollowKey } from "@/store/sliceTypes";
import type { Business, Provider } from "@/types";

interface UseResolvedFollowsOptions {
  userId: string;
  follows: FollowKey[];
  extraBizIds?: string[];
  extraProvIds?: string[];
}

/**
 * Resolves the user's followed businesses, providers, and neighbors against live
 * backend records so deleted or orphaned targets never inflate Profile's count
 * while rendering empty on `/bookmarks?tab=following`.
 */
export function useResolvedFollows({
  userId,
  follows,
  extraBizIds = [],
  extraProvIds = [],
}: UseResolvedFollowsOptions) {
  const { refreshSocial } = useApp();

  // Keep `follows` fresh from Supabase when Profile or Bookmarks mounts so
  // external or server-side changes are reflected without requiring a reload.
  useEffect(() => {
    if (userId) void refreshSocial?.();
  }, [userId, refreshSocial]);

  const { businessIds: followBizIds, providerIds: followProvIds, userIds: followUserIds } = useMemo(
    () => partitionFollowIds(follows),
    [follows]
  );

  const extraBizKey = mergeSortedUniqueIds(extraBizIds).join(",");
  const extraProvKey = mergeSortedUniqueIds(extraProvIds).join(",");

  const bizIds = useMemo(
    () => mergeSortedUniqueIds(extraBizKey ? extraBizKey.split(",") : [], followBizIds),
    [extraBizKey, followBizIds]
  );
  const provIds = useMemo(
    () => mergeSortedUniqueIds(extraProvKey ? extraProvKey.split(",") : [], followProvIds),
    [extraProvKey, followProvIds]
  );

  const bizKey = bizIds.join(",");
  const provKey = provIds.join(",");
  const userKey = followUserIds.join(",");

  const { data: bizData, loading: bizLoading, error: bizError, refetch: refetchBiz } = useQuery<Business[]>(
    async () => (bizIds.length === 0 ? [] : businessService.byIds(bizIds)),
    [bizKey],
    userId ? `bookmarks:biz-by-id:${userId}:${bizKey}` : undefined
  );

  const { data: provData, loading: provLoading, error: provError, refetch: refetchProv } = useQuery<Provider[]>(
    async () => (provIds.length === 0 ? [] : providerService.byIds(provIds)),
    [provKey],
    userId ? `bookmarks:prov-by-id:${userId}:${provKey}` : undefined
  );

  const { data: usersData, loading: usersLoading, error: usersError, refetch: refetchUsers } = useQuery<FollowedUserProfile[]>(
    async () => (followUserIds.length === 0 ? [] : socialService.followedUserProfiles(followUserIds)),
    [userKey],
    userId ? `bookmarks:followed-users:${userId}:${userKey}` : undefined
  );

  const allBusinesses = useMemo(() => bizData ?? [], [bizData]);
  const allProviders = useMemo(() => provData ?? [], [provData]);
  const followUsers = useMemo(() => usersData ?? [], [usersData]);

  const resolved = useMemo(
    () =>
      resolveFollowingEntities({
        allBusinesses,
        allProviders,
        followUsers,
        followBusinessIds: followBizIds,
        followProviderIds: followProvIds,
      }),
    [allBusinesses, allProviders, followUsers, followBizIds, followProvIds]
  );

  return {
    allBusinesses,
    allProviders,
    ...resolved,
    bizLoading,
    provLoading,
    usersLoading,
    bizError,
    provError,
    usersError,
    refetchBiz,
    refetchProv,
    refetchUsers,
  };
}
