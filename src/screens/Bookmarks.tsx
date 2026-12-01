import { useEffect, useState } from "react";
import { AppBar, EmptyState, SafeImg } from "@/components/common";
import { useApp } from "@/store";
import { requestService } from "@/services";
import { communityService } from "@/services/engagement/communityService";
import { useQuery } from "@/hooks/useApi";
import { useResolvedFollows } from "@/hooks/useResolvedFollows";
import { BusinessCardWide, ProviderCard, RequestCard, CommunityCard } from "@/components/cards";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ListSkeleton, ErrorView } from "@/components/states";
import { UserCheck, Star } from "@/components/Icons";
import { aliasName } from "@/lib/publicName";
import { parseBookmarksTab, type BookmarksTab as Tab } from "@/lib/resolvedFollows";
import type { RequestPost } from "@/types";
import { useI18n } from "@/lib/i18n";

export default function Bookmarks() {
  const { bookmarks, follows, user, toggleFollow } = useApp();
  const { t } = useI18n();
  const nav = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => parseBookmarksTab(searchParams.get("tab")));

  useEffect(() => {
    const next = parseBookmarksTab(searchParams.get("tab"));
    setTab((prev) => (prev === next ? prev : next));
  }, [searchParams]);

  function handleTabChange(nextTab: Tab) {
    setTab(nextTab);
    const next = new URLSearchParams(searchParams);
    if (nextTab === "BUSINESS") next.delete("tab");
    else next.set("tab", nextTab.toLowerCase());
    setSearchParams(next, { replace: true });
  }

  // Fetched by ID, not from the generic "nearby" discovery feed filtered
  // client-side — that feed is capped (DEFAULT_LIMIT=20) and radius-scoped,
  // so a bookmark outside the first page (or a saved request that's since
  // closed, since feed() only returns OPEN/AGREED) silently vanished from
  // this screen even though the bookmark itself was untouched. Fetching by
  // ID means "saved" always shows what's actually saved.
  const savedBizIds = bookmarks.filter((m) => m.type.toUpperCase() === "BUSINESS").map((m) => m.id);
  const savedProvIds = bookmarks.filter((m) => m.type.toUpperCase() === "PROVIDER").map((m) => m.id);
  const reqIds = Array.from(new Set(bookmarks.filter((m) => m.type.toUpperCase() === "REQUEST").map((m) => m.id))).sort();

  const {
    allBusinesses: allBiz,
    allProviders: allProv,
    followBusinesses: followBiz,
    followProviders: followProv,
    followUsers,
    followingCount,
    bizLoading,
    provLoading,
    usersLoading,
    bizError,
    provError,
    usersError,
    refetchBiz,
    refetchProv,
    refetchUsers,
  } = useResolvedFollows({
    userId: user.id,
    follows,
    extraBizIds: savedBizIds,
    extraProvIds: savedProvIds,
  });

  const reqKey = reqIds.join(",");
  const { data: reqData, loading: reqLoading, error: reqError, refetch: refetchReq } = useQuery(async () => {
    if (reqIds.length === 0) return [];
    const rows = await Promise.all(reqIds.map((id) => requestService.get(id)));
    return rows.filter((r): r is RequestPost => !!r);
  }, [reqKey], `bookmarks:req-by-id:${user.id}:${reqKey}`);

  const allReq = reqData ?? [];

  const savedBiz = allBiz.filter((b) => bookmarks.some((m) => m.type.toUpperCase() === "BUSINESS" && m.id === b.id));
  const savedProv = allProv.filter((p) => bookmarks.some((m) => m.type.toUpperCase() === "PROVIDER" && m.id === p.id));
  const savedReq = allReq.filter((r) => bookmarks.some((m) => m.type.toUpperCase() === "REQUEST" && m.id === r.id));

  // Saved posts were write-only until now: toggleSave() persisted into
  // post_saves and communityService.savedPosts() was fully built, but had zero
  // callers anywhere — nothing in the app could show them back.
  // Server-backed, unlike the other tabs: saves live in post_saves, not in the
  // client-side `bookmarks` store, so there are no ids to fetch by.
  const { data: savedPostsData, loading: postsLoading, error: postsError, refetch: refetchPosts } = useQuery(
    () => (user.id ? communityService.savedPosts() : Promise.resolve([])),
    [user.id],
    user.id ? `saved-posts:${user.id}` : undefined
  );
  const savedPosts = savedPostsData ?? [];

  const counts = {
    BUSINESS: savedBiz.length,
    PROVIDER: savedProv.length,
    REQUEST: savedReq.length,
    POST: savedPosts.length,
    FOLLOWING: followingCount,
  };


  return (
    <div className="screen">
      <AppBar title={t("saved_and_following")} />
      <div
        className="row"
        style={{ borderBottom: "1px solid var(--line)", background: "#fff", overflowX: "auto" }}
      >
        {(
          [
            ["BUSINESS", t("tab_shops")],
            ["PROVIDER", t("tab_providers")],
            ["REQUEST", t("tab_requests")],
            ["POST", t("tab_posts_saved")],
            ["FOLLOWING", t("tab_following")],
          ] as [Tab, string][]
        ).map(([tabKey, label]) => (
          <button
            key={tabKey}
            onClick={() => handleTabChange(tabKey)}
            className="semi"
            style={{
              flex: 1,
              minWidth: 90,
              padding: "12px 0",
              fontSize: 13.5,
              whiteSpace: "nowrap",
              color: tab === tabKey ? "var(--brand-700)" : "var(--ink-500)",
              borderBottom: tab === tabKey ? "2.5px solid var(--brand-700)" : "2.5px solid transparent",
            }}
          >
            {label} {counts[tabKey] > 0 && `(${counts[tabKey]})`}
          </button>
        ))}
      </div>

      <div className="screen-scroll page-pad col gap-14" style={{ paddingTop: 14 }}>
        {tab === "BUSINESS" && (
          bizLoading ? (
            <ListSkeleton count={3} />
          ) : bizError ? (
            <ErrorView error={bizError} onRetry={refetchBiz} />
          ) : savedBiz.length ? (
            savedBiz.map((b) => <BusinessCardWide key={b.id} b={b} />)
          ) : (
            <Empty nav={nav} />
          )
        )}

        {tab === "PROVIDER" && (
          provLoading ? (
            <ListSkeleton count={3} />
          ) : provError ? (
            <ErrorView error={provError} onRetry={refetchProv} />
          ) : savedProv.length ? (
            savedProv.map((p) => <ProviderCard key={p.id} p={p} />)
          ) : (
            <Empty nav={nav} />
          )
        )}

        {tab === "REQUEST" && (
          reqLoading ? (
            <ListSkeleton count={3} />
          ) : reqError ? (
            <ErrorView error={reqError} onRetry={refetchReq} />
          ) : savedReq.length ? (
            savedReq.map((r) => <RequestCard key={r.id} r={r} />)
          ) : (
            <Empty nav={nav} />
          )
        )}

        {tab === "POST" && (
          postsLoading ? (
            <ListSkeleton count={3} />
          ) : postsError ? (
            <ErrorView error={postsError} onRetry={refetchPosts} />
          ) : savedPosts.length ? (
            savedPosts.map((p) => <CommunityCard key={p.id} post={p} />)
          ) : (
            <Empty nav={nav} />
          )
        )}

        {tab === "FOLLOWING" && (
          (usersLoading || bizLoading || provLoading) ? (
            <ListSkeleton count={3} />
          ) : (usersError || bizError || provError) ? (
            <ErrorView
              error={usersError || bizError || provError!}
              onRetry={() => {
                if (usersError) refetchUsers();
                if (bizError) refetchBiz();
                if (provError) refetchProv();
              }}
            />
          ) : counts.FOLLOWING > 0 ? (
            <>
              {followUsers.map((u) => {
                const label = aliasName(u);
                const areaLabel = u.showCityPublicly && u.area ? u.area : t("member_word");
                return (
                <div
                  key={u.id}
                  className="card row space-between center-v"
                  style={{ padding: 14, borderRadius: 16 }}
                >
                  <button
                    type="button"
                    onClick={() => nav(`/u/${u.id}`)}
                    className="row gap-12 center-v"
                    style={{
                      background: "none",
                      border: 0,
                      padding: 0,
                      textAlign: "left",
                      cursor: "pointer",
                      flex: 1,
                      minWidth: 0,
                    }}
                    aria-label={`View ${label}'s profile`}
                  >
                    <SafeImg
                      src={u.avatar}
                      variant="avatar"
                      style={{ width: 48, height: 48, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div className="bold small ellipsis">{label}</div>
                      <div className="tiny muted row gap-4 center-v" style={{ marginTop: 2 }}>
                        {u.showRatingPublicly && (
                          <>
                            <Star size={11} fill="var(--amber-500)" stroke="none" /> {u.ratingAvg} •{" "}
                          </>
                        )}
                        📍 {areaLabel}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm row gap-4 center"
                    onClick={() => toggleFollow("USER", u.id, label)}
                    style={{
                      borderRadius: 999,
                      padding: "6px 12px",
                      fontSize: 12,
                      fontWeight: 700,
                      background: "var(--brand-100)",
                      color: "var(--brand-700)",
                      border: "none",
                      flexShrink: 0,
                    }}
                  >
                    <UserCheck size={14} /> {t("following")}
                  </button>
                </div>
                );
              })}
              {followProv.map((p) => (
                <ProviderCard key={p.id} p={p} />
              ))}
              {followBiz.map((b) => (
                <BusinessCardWide key={b.id} b={b} />
              ))}
            </>
          ) : (
            <EmptyState
              emoji="➕"
              title={t("not_following_anyone")}
              text={t("not_following_desc")}
              action={
                <button className="btn btn-ghost btn-sm" onClick={() => nav("/explore")}>
                  {t("find_some")}
                </button>
              }
            />
          )
        )}
      </div>
    </div>
  );
}

function Empty({ nav }: { nav: ReturnType<typeof useNavigate> }) {
  const { t } = useI18n();
  return (
    <EmptyState
      emoji="🤍"
      title={t("nothing_saved_yet")}
      text={t("nothing_saved_bookmarks_desc")}
      action={
        <button className="btn btn-ghost btn-sm" onClick={() => nav("/explore")}>
          {t("explore_now")}
        </button>
      }
    />
  );
}
