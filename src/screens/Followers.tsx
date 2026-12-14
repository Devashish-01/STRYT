import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppBar, EmptyState, SafeImg } from "@/components/common";
import { ListSkeleton, ErrorView } from "@/components/states";
import { ChevronRight } from "@/components/Icons";
import { invalidateQueryCacheByPrefix, useQuery } from "@/hooks/useApi";
import { useRealtimeInserts } from "@/hooks/useRealtimeInserts";
import { socialService } from "@/services";
import { FOLLOWERS_PAGE, FOLLOW_REQUESTS_PAGE } from "@/services/engagement/socialService";
import { useLoadMore, type Page } from "@/hooks/useLoadMore";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { useApp } from "@/store";
import { useI18n } from "@/lib/i18n";

export default function Followers() {
  const nav = useNavigate();
  const { user, showToast, refreshNotifBadges } = useApp();
  const { t, tf } = useI18n();
  const [respondingTo, setRespondingTo] = useState<string | null>(null);
  // Paged 100 at a time; this used to stop at 100 and call that the total.
  const followersPage = async (offset: number): Promise<Page<{ id: string; name: string; avatar: string }, number>> => {
    const items = await socialService.followers(user.id, offset);
    return { items, next: items.length === FOLLOWERS_PAGE ? offset + FOLLOWERS_PAGE : null };
  };
  const { data: firstPage, loading, error, refetch } = useQuery(() => followersPage(0), [user.id], `followers:p:${user.id}`);
  const more = useLoadMore(firstPage, followersPage);
  const data = firstPage ? more.items : undefined;

  const requestsPage = async (offset: number): Promise<Page<{ id: string; name: string; avatar: string }, number>> => {
    const items = await socialService.incomingFollowRequests(user.id, offset);
    return { items, next: items.length === FOLLOW_REQUESTS_PAGE ? offset + FOLLOW_REQUESTS_PAGE : null };
  };
  const requests = useQuery(
    () => requestsPage(0),
    [user.id],
    `follow-requests:${user.id}`,
  );
  const moreRequests = useLoadMore(requests.data, requestsPage);
  const requestItems = requests.data ? moreRequests.items : [];
  // A new request writes a notification for this user; reload the list when one arrives or on resume.
  const incoming = useRealtimeInserts("notifications", {
    filter: `user_id=eq.${user.id}`,
    enabled: !!user.id,
    accept: (row) => !!(row.metadata as { followRequesterId?: string } | null)?.followRequesterId,
  });
  const arrived = incoming.newIds.length;
  const reloadRequests = requests.refetch;
  useEffect(() => {
    if (arrived) reloadRequests();
  }, [arrived, reloadRequests]);
  useEffect(() => {
    const onWake = () => {
      if (document.visibilityState === "visible") {
        reloadRequests();
        refetch();
      }
    };
    window.addEventListener("focus", onWake);
    document.addEventListener("visibilitychange", onWake);
    return () => {
      window.removeEventListener("focus", onWake);
      document.removeEventListener("visibilitychange", onWake);
    };
  }, [reloadRequests, refetch]);
  const pending = requestItems.length;

  async function respond(requesterId: string, accept: boolean) {
    if (respondingTo) return;
    setRespondingTo(requesterId);
    try {
      await socialService.respondToFollowRequest(requesterId, accept);
      invalidateQueryCacheByPrefix("notif:");
      requests.refetch();
      if (accept) refetch();
      void refreshNotifBadges();
    } catch {
      showToast(t("pedit_save_failed"));
    } finally {
      setRespondingTo(null);
    }
  }

  return (
    <div className="screen">
      <AppBar title={t("followers_label")}
        subtitle={data ? tf("followers_following_you", { count: `${data.length}${more.hasMore ? "+" : ""}` }) : undefined} />
      <div className="screen-scroll page-pad col gap-10" style={{ paddingTop: 14 }}>
        {requests.error && <ErrorView error={requests.error} onRetry={requests.refetch} />}
        {pending > 0 && (
          <section className="col gap-8" aria-label={t("personal_follow_requests")}>
            <h2 className="h3">{t("personal_follow_requests")}</h2>
            {requestItems.map((request) => (
              <div key={request.id} className="card row gap-8 center-v page-pad wrap">
                <button
                  type="button"
                  className="btn btn-ghost grow row gap-8 center-v"
                  style={{ minWidth: 0, justifyContent: "flex-start", paddingLeft: 4, minHeight: 44 }}
                  onClick={() => nav(`/u/${request.id}`)}
                >
                  <SafeImg src={request.avatar} variant="avatar" className="avatar" style={{ width: 36, height: 36, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} />
                  <span className="ellipsis semi small" style={{ textAlign: "left" }}>{request.name}</span>
                </button>
                <div className="row gap-6" style={{ flexShrink: 0 }}>
                  <button type="button" className="btn btn-primary btn-sm" style={{ minHeight: 44 }} disabled={Boolean(respondingTo)}
                    onClick={() => void respond(request.id, true)}>{t("notif_apt_accept")}</button>
                  <button type="button" className="btn btn-outline btn-sm" style={{ minHeight: 44 }} disabled={Boolean(respondingTo)}
                    onClick={() => void respond(request.id, false)}>{t("notif_apt_decline")}</button>
                </div>
              </div>
            ))}
            <LoadMoreButton hasMore={moreRequests.hasMore} loading={moreRequests.loadingMore} failed={moreRequests.failed} onClick={() => void moreRequests.loadMore()} />
          </section>
        )}
        {loading && <ListSkeleton count={4} />}
        {error && <ErrorView error={error} onRetry={refetch} />}
        {!loading && !error && !requests.loading && pending === 0 && (data ?? []).length === 0 && (
          <EmptyState emoji="👥" title={t("followers_empty_title")} text={t("followers_empty_text")} />
        )}
        {(data ?? []).map((f) => (
          <button
            key={f.id}
            type="button"
            className="card row gap-12 center-v"
            style={{ padding: 14, borderRadius: 16, textAlign: "left", cursor: "pointer", width: "100%", border: "none" }}
            onClick={() => nav(`/u/${f.id}`)}
            aria-label={tf("followers_view_profile", { name: f.name })}
          >
            <SafeImg
              src={f.avatar}
              variant="avatar"
              style={{ width: 46, height: 46, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }}
            />
            <span className="bold small grow ellipsis" style={{ minWidth: 0 }}>{f.name}</span>
            <ChevronRight size={18} color="var(--ink-300)" style={{ flexShrink: 0 }} />
          </button>
        ))}
        <LoadMoreButton hasMore={more.hasMore} loading={more.loadingMore} failed={more.failed} onClick={() => void more.loadMore()} />
      </div>
    </div>
  );
}

