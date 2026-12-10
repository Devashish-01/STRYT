import { useMemo } from "react";
import { useApp } from "@/store";
import { useQuery, useQueryWithRealtime } from "@/hooks/useApi";
import { useResolvedFollows } from "@/hooks/useResolvedFollows";
import {
  appointmentService,
  businessService,
  communityService,
  pgService,
  providerService,
  requestService,
  socialService,
} from "@/services";
import type { ProfileTabKey } from "@/lib/profileGrid";
import type { Business, Provider, RequestPost } from "@/types";
import { useEngagementSummary } from "@/hooks/useEngagementSummary";
import { needsPgData } from "@/lib/optInSurfaces";

/**
 * Consolidates eager above-the-fold/Tab-1 queries and lazy Tab-2/3/4 queries
 * for the customer Profile page, reusing shared SWR cache keys (`home:*`).
 */
export function useProfileData(activeTab: ProfileTabKey) {
  const { user, bookmarks, follows, ownedBusinessIds } = useApp();
  const uid = user.id;

  const { data: myBizList } = useQuery(
    () => (ownedBusinessIds.length > 0 ? businessService.mine() : Promise.resolve([])),
    [ownedBusinessIds.join(","), uid],
    uid ? `profile:my-biz:${uid}` : undefined
  );

  const { data: followerCount } = useQuery(
    () => (uid ? socialService.followerCount(uid) : Promise.resolve(0)),
    [uid],
    uid ? `profile:follower-count:${uid}` : undefined
  );

  const { data: myStoriesData, loading: storiesLoading, refetch: refetchStories } = useQuery(
    () => (uid ? socialService.myStories() : Promise.resolve([])),
    [uid],
    uid ? `profile:my-stories:${uid}` : undefined
  );

  const { data: highlightsData, loading: highlightsLoading, refetch: refetchHighlights } = useQuery(
    () => (uid ? socialService.myHighlights() : Promise.resolve([])),
    [uid],
    uid ? `profile:highlights:${uid}` : undefined
  );

  const { data: myPostsData, loading: postsLoading, error: postsError, refetch: refetchPosts } = useQuery(
    () => (uid ? communityService.byAuthor(uid) : Promise.resolve([])),
    [uid],
    uid ? `profile:my-posts:${uid}` : undefined
  );

  // Live utility sources (shared cache keys with Home so navigating from Home is instant).
  const { data: myQueuesData } = useQueryWithRealtime(
    () => businessService.myQueues(),
    "queue_tokens",
    [uid],
    uid ? `customer_user_id=eq.${uid}` : undefined,
    uid ? `home:queues:${uid}` : undefined
  );

  const { data: agreementsData } = useQuery(
    () => (uid ? requestService.agreements() : Promise.resolve([])),
    [uid],
    uid ? `home:agreements:${uid}` : undefined
  );

  const { data: myAppointments } = useQuery(
    () => (uid ? appointmentService.listForCustomer(uid) : Promise.resolve([])),
    [uid],
    uid ? `home:appointments:${uid}` : undefined
  );

  // PG stay data only for residents / invitees — same rule and cache keys as Home.
  const { summary: engagement, loading: engagementLoading } = useEngagementSummary(uid);
  const wantPg = Boolean(uid) && !engagementLoading && needsPgData(engagement);
  const { data: pgStaysData } = useQuery(
    () => (wantPg ? pgService.myStays() : Promise.resolve([])),
    [uid, wantPg],
    wantPg ? `home:pg-stays:${uid}` : undefined
  );

  const { data: pgInvitesData } = useQuery(
    () => (wantPg ? pgService.myPendingInvites() : Promise.resolve([])),
    [uid, wantPg],
    wantPg ? `home:pg-invites:${uid}` : undefined
  );

  // Tab 2 (Activity) lazy query: user's own requests.
  const activityActive = activeTab === "activity";
  const { data: myRequestsData, loading: requestsLoading, refetch: refetchRequests } = useQuery(
    () => (activityActive && uid ? requestService.mine() : Promise.resolve([])),
    [activityActive, uid],
    activityActive && uid ? `profile:my-requests:${uid}` : undefined
  );

  // Tab 3 (Saved) lazy queries.
  const savedActive = activeTab === "saved";
  const savedBizIds = useMemo(
    () => Array.from(new Set(bookmarks.filter((b) => b.type.toUpperCase() === "BUSINESS").map((b) => b.id))),
    [bookmarks]
  );
  const savedProvIds = useMemo(
    () => Array.from(new Set(bookmarks.filter((b) => b.type.toUpperCase() === "PROVIDER").map((b) => b.id))),
    [bookmarks]
  );
  const savedReqIds = useMemo(
    () => Array.from(new Set(bookmarks.filter((b) => b.type.toUpperCase() === "REQUEST").map((b) => b.id))),
    [bookmarks]
  );

  const { data: savedPostsData, loading: savedPostsLoading, refetch: refetchSavedPosts } = useQuery(
    () => (savedActive && uid ? communityService.savedPosts() : Promise.resolve([])),
    [savedActive, uid],
    savedActive && uid ? `saved-posts:${uid}` : undefined
  );

  const { data: savedBizData, loading: savedBizLoading } = useQuery<Business[]>(
    () => (savedActive && savedBizIds.length > 0 ? businessService.byIds(savedBizIds) : Promise.resolve([])),
    [savedActive, savedBizIds.join(","), uid],
    savedActive && uid ? `profile:saved-biz:${uid}:${savedBizIds.join(",")}` : undefined
  );

  const { data: savedProvData, loading: savedProvLoading } = useQuery<Provider[]>(
    () => (savedActive && savedProvIds.length > 0 ? providerService.byIds(savedProvIds) : Promise.resolve([])),
    [savedActive, savedProvIds.join(","), uid],
    savedActive && uid ? `profile:saved-prov:${uid}:${savedProvIds.join(",")}` : undefined
  );

  const { data: savedReqData } = useQuery<RequestPost[]>(
    async () => {
      if (!savedActive || savedReqIds.length === 0) return [];
      const rows = await Promise.all(savedReqIds.map((reqId) => requestService.get(reqId)));
      return rows.filter((r): r is RequestPost => Boolean(r));
    },
    [savedActive, savedReqIds.join(","), uid],
    savedActive && uid ? `profile:saved-req:${uid}:${savedReqIds.join(",")}` : undefined
  );

  // Tab 4 (Badges) lazy query.
  const badgesActive = activeTab === "badges";
  const { data: achievementsData, loading: achievementsLoading } = useQuery(
    () => (badgesActive && uid ? socialService.achievements() : Promise.resolve([])),
    [badgesActive, uid],
    badgesActive && uid ? `profile:achievements:${uid}` : undefined
  );

  const { followingCount } = useResolvedFollows({ userId: uid, follows });

  return {
    myBizList: myBizList ?? [],
    followersCount: followerCount ?? 0,
    followingCount,
    myStories: myStoriesData ?? [],
    highlights: highlightsData ?? [],
    myPosts: myPostsData ?? [],
    storiesLoading,
    highlightsLoading,
    postsLoading,
    postsError,
    refetchStories,
    refetchHighlights,
    refetchPosts,
    myQueues: myQueuesData ?? [],
    agreements: agreementsData ?? [],
    appointments: myAppointments ?? [],
    pgStays: pgStaysData ?? [],
    pgInvites: pgInvitesData ?? [],
    myRequests: myRequestsData ?? [],
    requestsLoading,
    refetchRequests,
    savedPosts: savedPostsData ?? [],
    savedBusinesses: savedBizData ?? [],
    savedProviders: savedProvData ?? [],
    savedRequests: savedReqData ?? [],
    savedLoading: savedPostsLoading || savedBizLoading || savedProvLoading,
    refetchSavedPosts,
    achievements: achievementsData ?? [],
    achievementsLoading,
  };
}
