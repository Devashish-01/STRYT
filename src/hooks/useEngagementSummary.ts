import { useEffect } from "react";
import { useQuery } from "@/hooks/useApi";
import { userService } from "@/services";
import { ENGAGEMENT_CHANGED_EVENT, type EngagementSummary } from "@/lib/optInSurfaces";

/**
 * Which opt-in features the signed-in user uses (see `src/lib/optInSurfaces.ts`). One cached
 * call shared by Home, Profile, the profile menu and Settings. `undefined` while loading and
 * `null` for guests or on failure — `showOptIn` shows everything in both cases.
 */
export function useEngagementSummary(userId: string | null | undefined): {
  summary: EngagementSummary | null | undefined;
  loading: boolean;
} {
  const { data, loading, refetch } = useQuery(
    () => (userId ? userService.engagementSummary() : Promise.resolve(null)),
    [userId],
    userId ? `engagement-summary:${userId}` : undefined,
  );
  useEffect(() => {
    if (!userId) return;
    const onChange = () => refetch();
    window.addEventListener(ENGAGEMENT_CHANGED_EVENT, onChange);
    return () => window.removeEventListener(ENGAGEMENT_CHANGED_EVENT, onChange);
  }, [userId, refetch]);
  return { summary: data, loading: Boolean(userId) && loading };
}
