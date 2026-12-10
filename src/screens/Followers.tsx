import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppBar, EmptyState, SafeImg } from "@/components/common";
import { ListSkeleton, ErrorView } from "@/components/states";
import { ChevronRight } from "@/components/Icons";
import { useQuery } from "@/hooks/useApi";
import { socialService } from "@/services";
import { FOLLOWERS_PAGE } from "@/services/engagement/socialService";
import { useLoadMore, type Page } from "@/hooks/useLoadMore";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { useApp } from "@/store";
import { useI18n } from "@/lib/i18n";

export default function Followers() {
  const nav = useNavigate();
  const { user, showToast, refreshNotifBadges } = useApp();
  const { t } = useI18n();
  const [respondingTo, setRespondingTo] = useState<string | null>(null);
  // Paged 100 at a time; this used to stop at 100 and call that the total.
  const followersPage = async (offset: number): Promise<Page<{ id: string; name: string; avatar: string }, number>> => {
    const items = await socialService.followers(user.id, offset);
    return { items, next: items.length === FOLLOWERS_PAGE ? offset + FOLLOWERS_PAGE : null };
  };
  const { data: firstPage, loading, error, refetch } = useQuery(() => followersPage(0), [user.id], `followers:p:${user.id}`);
  const more = useLoadMore(firstPage, followersPage);
  const data = firstPage ? more.items : undefined;
  const requests = useQuery(
    () => socialService.incomingFollowRequests(user.id),
    [user.id],
    `follow-requests:${user.id}`,
  );

  async function respond(requesterId: string, accept: boolean) {
    if (respondingTo) return;
    setRespondingTo(requesterId);
    try {
      await socialService.respondToFollowRequest(requesterId, accept);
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
      <AppBar title="Followers" subtitle={data ? `${data.length}${more.hasMore ? "+" : ""} following you` : undefined} />
      <div className="screen-scroll page-pad col gap-10" style={{ paddingTop: 14 }}>
        {requests.error && <ErrorView error={requests.error} onRetry={requests.refetch} />}
        {!!requests.data?.length && (
          <section className="col gap-8" aria-label={t("personal_follow_requests")}>
            <h2 className="h3">{t("personal_follow_requests")}</h2>
            {requests.data.map((request) => (
              <div key={request.id} className="card row gap-8 center-v page-pad wrap">
                <button type="button" className="btn btn-ghost grow row gap-6" onClick={() => nav(`/u/${request.id}`)}>
                  <SafeImg src={request.avatar} variant="avatar" className="av av-sm" />
                  <span>{request.name}</span>
                </button>
                <button type="button" className="btn btn-primary btn-sm" disabled={Boolean(respondingTo)}
                  onClick={() => void respond(request.id, true)}>{t("notif_apt_accept")}</button>
                <button type="button" className="btn btn-outline btn-sm" disabled={Boolean(respondingTo)}
                  onClick={() => void respond(request.id, false)}>{t("notif_apt_decline")}</button>
              </div>
            ))}
          </section>
        )}
        {loading && <ListSkeleton count={4} />}
        {error && <ErrorView error={error} onRetry={refetch} />}
        {!loading && !error && (data ?? []).length === 0 && (
          <EmptyState emoji="👥" title="No followers yet" text="When neighbors follow you, they'll show up here." />
        )}
        {(data ?? []).map((f) => (
          <button
            key={f.id}
            type="button"
            className="card row gap-12 center-v"
            style={{ padding: 14, borderRadius: 16, textAlign: "left", cursor: "pointer", width: "100%", border: "none" }}
            onClick={() => nav(`/u/${f.id}`)}
            aria-label={`View ${f.name}'s profile`}
          >
            <SafeImg
              src={f.avatar}
              variant="avatar"
              style={{ width: 46, height: 46, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }}
            />
            <span className="bold small grow">{f.name}</span>
            <ChevronRight size={18} color="var(--ink-300)" />
          </button>
        ))}
        <LoadMoreButton hasMore={more.hasMore} loading={more.loadingMore} failed={more.failed} onClick={() => void more.loadMore()} />
      </div>
    </div>
  );
}

