import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Award, FileText, LayoutGrid } from "@/components/Icons";
import { AppBar, EmptyState } from "@/components/common";
import { Skeleton, ErrorView } from "@/components/states";
import AvatarActionSheet from "@/components/AvatarActionSheet";
import PhotoViewer from "@/components/PhotoViewer";
import ReportSheet from "@/components/ReportSheet";
import ShareCard from "@/components/ShareCard";
import { StoryViewer } from "@/components/Stories";
import ProfileCreateSheet from "@/components/profile/ProfileCreateSheet";
import ProfileHighlights from "@/components/profile/ProfileHighlights";
import ProfileTabs, { type ProfileTabItem } from "@/components/profile/ProfileTabs";
import ProfilePostsGrid from "@/components/profile/tabs/ProfilePostsGrid";
import PublicAsksTab from "@/components/profile/public/PublicAsksTab";
import PublicBadgesTab from "@/components/profile/public/PublicBadgesTab";
import PublicProfileHeader, { type LocationGrantStatus } from "@/components/profile/public/PublicProfileHeader";
import PublicProfileTopBar from "@/components/profile/public/PublicProfileTopBar";
import PublicVisitorSheet from "@/components/profile/public/PublicVisitorSheet";
import { useAmbientTheme } from "@/features/ambient/useAmbientTheme";
import { useQuery } from "@/hooks/useApi";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { errorMessage } from "@/lib/errorMessage";
import { useI18n } from "@/lib/i18n";
import { PLACEHOLDER_AVATAR } from "@/lib/placeholders";
import { aliasName } from "@/lib/publicName";
import {
  buildProfileImprovements,
  countPublicProfilePosts,
  filterVisiblePublicPosts,
  publicProfileTabFromParam,
  type PublicProfileTabKey,
} from "@/lib/publicProfileHelpers";
import { chatService, communityService, locationService, socialService, userService } from "@/services";
import { useApp } from "@/store";
import type { Story } from "@/types";

export default function PublicProfile() {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { showToast, user, isFollowing, refreshSocial } = useApp();
  const requireAuth = useRequireAuth();
  const { t } = useI18n();
  const ambient = useAmbientTheme(user.lat, user.lng, "customer");

  const [activeTab, setActiveTab] = useState<PublicProfileTabKey>(() =>
    publicProfileTabFromParam(searchParams.get("tab"))
  );
  const [shareOpen, setShareOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [avatarSheet, setAvatarSheet] = useState(false);
  const [viewingAvatarPhoto, setViewingAvatarPhoto] = useState(false);
  const [storyViewer, setStoryViewer] = useState<{ stories: Story[]; index: number } | null>(null);
  const [chatting, setChatting] = useState(false);
  const [togglingPostId, setTogglingPostId] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [busyBlock, setBusyBlock] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [followOverride, setFollowOverride] = useState<{ id: string; status: "NONE" | "REQUESTED" | "FOLLOWING" }>();

  const isSelf = Boolean(user.id && user.id === id);
  const { data: remoteFollowStatus, refetch: refetchFollowStatus } = useQuery(
    () => user.id && !isSelf ? socialService.personalFollowStatus(id) : Promise.resolve("NONE" as const),
    [id, user.id, isSelf],
  );
  const followStatus = followOverride && followOverride.id === id
    ? followOverride.status : remoteFollowStatus ?? (isFollowing("USER", id) ? "FOLLOWING" : "NONE");
  const following = !blocked && followStatus === "FOLLOWING";
  const followRequested = !blocked && followStatus === "REQUESTED";
  useEffect(() => { setFollowOverride(undefined); }, [id]);

  const togglePersonalFollow = requireAuth(async () => {
    if (!id || !user.id || isSelf || blocked || followBusy) return;
    setFollowBusy(true);
    try {
      const status = await socialService.setPersonalFollow(id, !following && !followRequested);
      setFollowOverride({ id, status });
      refetchFollowStatus();
      void refreshSocial?.().catch(() => {});
      if (status === "REQUESTED") showToast(t("personal_follow_sent"));
    } catch (error) {
      showToast(errorMessage(error, t("pedit_save_failed")));
    } finally {
      setFollowBusy(false);
    }
  });

  useEffect(() => {
    const fromUrl = publicProfileTabFromParam(searchParams.get("tab"));
    if (fromUrl !== activeTab) setActiveTab(fromUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  function handleTabChange(nextTab: PublicProfileTabKey) {
    setActiveTab(nextTab);
    const next = new URLSearchParams(searchParams);
    if (nextTab === "posts") next.delete("tab");
    else next.set("tab", nextTab);
    setSearchParams(next, { replace: true });
  }

  const { data: u, loading, error, refetch } = useQuery(
    () => userService.publicProfile(id),
    [id],
    `public-profile:${id}`
  );
  const { data: followersData } = useQuery(
    () => (id ? socialService.followers(id) : Promise.resolve([])),
    [id],
    `followers:${id}`
  );
  const {
    data: userStoriesData,
    loading: storiesLoading,
    refetch: refetchStories,
  } = useQuery(
    () => (id ? socialService.userStories(id) : Promise.resolve([])),
    [id],
    `user-stories:${id}`
  );
  const {
    data: userHighlightsData,
    refetch: refetchHighlights,
  } = useQuery(
    () => (id ? socialService.userHighlights(id) : Promise.resolve([])),
    [id],
    `user-highlights:${id}`
  );

  const [locStatus, setLocStatus] = useState<LocationGrantStatus>("LOADING");

  useEffect(() => {
    if (isSelf) {
      setLocStatus("SELF");
      setBlocked(false);
      return;
    }
    setLocStatus("LOADING");
    let active = true;
    locationService
      .myStatusToward(id)
      .then((s) => {
        if (active) setLocStatus(s);
      })
      .catch(() => {
        if (active) setLocStatus("NONE");
      });

    if (user.id) {
      socialService
        .hasBlocked(id)
        .then((res) => {
          if (active) setBlocked(res);
        })
        .catch(() => {
          if (active) setBlocked(false);
        });
    }
    return () => {
      active = false;
    };
  }, [id, isSelf, user.id]);

  const liveStories = useMemo(() => userStoriesData ?? [], [userStoriesData]);
  const highlights = useMemo(() => userHighlightsData ?? [], [userHighlightsData]);
  const followersCount = followersData?.length ?? 0;
  const posts = useMemo(() => u?.posts ?? [], [u?.posts]);
  const visiblePosts = useMemo(() => filterVisiblePublicPosts(posts, isSelf), [posts, isSelf]);
  const postsStatCount = useMemo(
    () => countPublicProfilePosts(posts, liveStories, highlights, isSelf),
    [posts, liveStories, highlights, isSelf]
  );

  const improvements = useMemo(() => {
    if (!isSelf || !u) return [];
    return buildProfileImprovements({
      user: u,
      visiblePostsCount: visiblePosts.length,
      highlightsCount: highlights.length,
    });
  }, [isSelf, u, visiblePosts.length, highlights.length]);

  const tabItems: ProfileTabItem<PublicProfileTabKey>[] = useMemo(() => {
    const reqCount = !isSelf && u?.showAsksPublicly === false ? null : (u?.requests ?? []).length;
    const badgeCount = !isSelf && u?.showBadgesPublicly === false ? null : (u?.badges ?? []).length;
    return [
      {
        key: "posts",
        label: t("tab_posts_profile"),
        icon: <LayoutGrid size={17} />,
        count: !isSelf && u?.showPostsPublicly === false ? null : postsStatCount,
      },
      {
        key: "asks",
        label: t("tab_asks_profile"),
        icon: <FileText size={17} />,
        count: reqCount,
      },
      {
        key: "badges",
        label: t("tab_badges_profile"),
        icon: <Award size={17} />,
        count: badgeCount,
      },
    ];
  }, [isSelf, u?.showAsksPublicly, u?.showBadgesPublicly, u?.showPostsPublicly, u?.requests, u?.badges, postsStatCount, t]);

  async function toggleHidePost(postId: string, currentlyHidden: boolean) {
    setTogglingPostId(postId);
    try {
      await communityService.setShowOnProfile(postId, currentlyHidden);
      showToast(currentlyHidden ? "Post is now visible on public profile" : "Post hidden from public profile");
      refetch();
    } catch (e) {
      showToast(errorMessage(e, "Couldn't update — try again"));
    } finally {
      setTogglingPostId(null);
    }
  }

  async function handleStartChat() {
    if (chatting) return;
    if (isSelf) {
      showToast("You cannot message yourself");
      return;
    }
    setChatting(true);
    try {
      const conv = await chatService.getOrCreate(id);
      nav(`/chat/${conv.id}`);
    } catch (err) {
      showToast(errorMessage(err, "Couldn't start chat"));
    } finally {
      setChatting(false);
    }
  }

  async function handleToggleBlock() {
    if (busyBlock || isSelf) return;
    setBusyBlock(true);
    try {
      if (blocked) {
        await socialService.unblockUser(id);
        setBlocked(false);
        refetch();
        showToast(t("pub_ig_unblocked_toast"));
      } else {
        await socialService.blockUser(id);
        setBlocked(true);
        setFollowOverride({ id, status: "NONE" });
        refetchFollowStatus();
        void refreshSocial?.().catch(() => {});
        showToast(t("pub_ig_blocked_toast"));
      }
    } catch (err) {
      showToast(errorMessage(err, "Couldn't update block status"));
    } finally {
      setBusyBlock(false);
    }
  }

  function handleTapAvatar() {
    if (isSelf) {
      setAvatarSheet(true);
      return;
    }
    if (liveStories.length > 0) {
      setStoryViewer({ stories: liveStories, index: 0 });
      return;
    }
    if (u?.avatar) setViewingAvatarPhoto(true);
  }

  if (loading) {
    return (
      <div className="screen">
        <AppBar title={t("profile_title")} />
        <div className="page-pad col gap-16" style={{ paddingTop: 18 }}>
          <div className="row center-v gap-16">
            <Skeleton h={84} w={84} r={42} />
            <div className="row grow space-around gap-8">
              <Skeleton h={44} w={60} r={10} />
              <Skeleton h={44} w={60} r={10} />
              <Skeleton h={44} w={60} r={10} />
            </div>
          </div>
          <Skeleton h={18} w="48%" />
          <Skeleton h={14} w="65%" />
          <div className="pf-ig-actions">
            <Skeleton h={36} r={10} />
            <Skeleton h={36} r={10} />
            <Skeleton h={36} w={38} r={10} />
          </div>
          <div className="pf-grid pf-grid--skel" style={{ padding: 0 }}>
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} h={115} r={8} />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="screen">
        <AppBar title={t("profile_title")} />
        <ErrorView error={error} onRetry={refetch} />
      </div>
    );
  }

  if (!u) {
    return (
      <div className="screen">
        <AppBar title={t("profile_title")} />
        <EmptyState emoji="👤" title={t("profile_not_found")} text={t("profile_not_found_desc")} />
      </div>
    );
  }

  const headerTitle = u.alias ? `@${u.alias}` : aliasName(u);
  const canSeePosts = isSelf || u.showPostsPublicly !== false;

  const renderTabBody = () => {
    if (activeTab === "asks") {
      return <PublicAsksTab profile={u} isSelf={isSelf} />;
    }
    if (activeTab === "badges") {
      return <PublicBadgesTab profile={u} isSelf={isSelf} />;
    }
    if (!canSeePosts) {
      return (
        <div id="pub-panel-posts" role="tabpanel" aria-labelledby="pub-tab-posts" className="pf-tab-panel page-pad">
          <EmptyState emoji="🔒" title={t("posts_private_title")} text={t("posts_private_desc")} />
        </div>
      );
    }
    return (
      <ProfilePostsGrid
        posts={visiblePosts}
        activeStories={liveStories}
        highlights={highlights}
        loading={storiesLoading}
        error={null}
        onRetry={() => {
          refetch();
          refetchStories();
          refetchHighlights();
        }}
        onOpenStory={(stories, index) => setStoryViewer({ stories, index })}
        isPublicView
        canCreate={isSelf}
        canManageVisibility={isSelf}
        togglingPostId={togglingPostId}
        onToggleVisibility={toggleHidePost}
        panelIdPrefix="pub"
      />
    );
  };

  return (
    <div className="screen" style={{ background: "var(--bg)", paddingTop: 0, paddingLeft: 0, paddingRight: 0 }}>
      {/* Mobile Instagram-style Public Profile */}
      <div className="mobile-only pf-mobile-shell pf-mobile-shell--no-nav">
        <PublicProfileTopBar
          title={headerTitle}
          isSelf={isSelf}
          isVerified={u.verifications.length > 0}
          ambient={ambient}
          onOpenShare={() => setShareOpen(true)}
          onOpenCreate={isSelf ? () => setCreateOpen(true) : undefined}
          onOpenMore={!isSelf ? () => setMoreOpen(true) : undefined}
        />

        <div className="screen-scroll">
          <PublicProfileHeader
            profile={u}
            isSelf={isSelf}
            customerHidden={user.customerEnabled === false}
            postsCount={postsStatCount}
            followersCount={followersCount}
            hasActiveStory={liveStories.length > 0}
            following={following}
            followRequested={followRequested}
            followBusy={followBusy}
            blocked={blocked}
            chatting={chatting}
            locStatus={locStatus}
            setLocStatus={setLocStatus}
            improvements={improvements}
            onToggleFollow={togglePersonalFollow}
            onStartChat={handleStartChat}
            onOpenShare={() => setShareOpen(true)}
            onTapAvatar={handleTapAvatar}
            onTapAddStory={() => nav("/story/new")}
            onTapPostsStat={() => handleTabChange("posts")}
            onTapBadgesStat={() => handleTabChange("badges")}
          />

          <ProfileHighlights
            highlights={highlights}
            canCreate={isSelf}
            onSelect={(idx) => setStoryViewer({ stories: highlights, index: idx })}
          />

          <ProfileTabs
            activeTab={activeTab}
            onChange={handleTabChange}
            tabs={tabItems}
            panelPrefix="pub"
          />

          {renderTabBody()}

          <div style={{ height: 24 }} />
        </div>
      </div>

      {/* Desktop 2-Column Instagram Showcase */}
      <div className="desktop-only pf-desktop-wrap">
        <PublicProfileTopBar
          isDesktop
          title={headerTitle}
          isSelf={isSelf}
          isVerified={u.verifications.length > 0}
          ambient={ambient}
          onOpenShare={() => setShareOpen(true)}
          onOpenCreate={isSelf ? () => setCreateOpen(true) : undefined}
          onOpenMore={!isSelf ? () => setMoreOpen(true) : undefined}
        />

        <div className="pf-desktop-grid">
          <div className="pf-desktop-left">
            <PublicProfileHeader
              isDesktop
              profile={u}
              isSelf={isSelf}
              customerHidden={user.customerEnabled === false}
              postsCount={postsStatCount}
              followersCount={followersCount}
              hasActiveStory={liveStories.length > 0}
              following={following}
              followRequested={followRequested}
              followBusy={followBusy}
              blocked={blocked}
              chatting={chatting}
              locStatus={locStatus}
              setLocStatus={setLocStatus}
              improvements={improvements}
              onToggleFollow={togglePersonalFollow}
              onStartChat={handleStartChat}
              onOpenShare={() => setShareOpen(true)}
              onTapAvatar={handleTapAvatar}
              onTapAddStory={() => nav("/story/new")}
              onTapPostsStat={() => handleTabChange("posts")}
              onTapBadgesStat={() => handleTabChange("badges")}
            />
          </div>

          <div className="pf-desktop-right">
            <ProfileHighlights
              isDesktop
              highlights={highlights}
              canCreate={isSelf}
              onSelect={(idx) => setStoryViewer({ stories: highlights, index: idx })}
            />

            <div className="card pf-desktop-showcase">
              <ProfileTabs
                isDesktop
                activeTab={activeTab}
                onChange={handleTabChange}
                tabs={tabItems}
                panelPrefix="pub"
              />
              {renderTabBody()}
            </div>
          </div>
        </div>
      </div>

      {isSelf && (
        <ProfileCreateSheet
          isOpen={createOpen}
          onClose={() => setCreateOpen(false)}
          askReturnTo={`/u/${id}?tab=asks`}
        />
      )}

      {!isSelf && (
        <PublicVisitorSheet
          isOpen={moreOpen}
          onClose={() => setMoreOpen(false)}
          targetName={aliasName(u)}
          blocked={blocked}
          busyBlock={busyBlock}
          onOpenShare={() => setShareOpen(true)}
          onToggleBlock={handleToggleBlock}
          onOpenReport={() => setReportOpen(true)}
        />
      )}

      {reportOpen && (
        <ReportSheet
          targetType="USER"
          targetId={u.id}
          name={aliasName(u)}
          onClose={() => setReportOpen(false)}
        />
      )}

      {storyViewer && storyViewer.stories.length > 0 && (
        <StoryViewer
          stories={storyViewer.stories}
          startIndex={storyViewer.index}
          onClose={() => setStoryViewer(null)}
          onChanged={() => {
            refetchStories();
            refetchHighlights();
          }}
        />
      )}

      {avatarSheet && isSelf && (
        <AvatarActionSheet
          onClose={() => setAvatarSheet(false)}
          onViewStory={
            liveStories.length > 0
              ? () => {
                  setAvatarSheet(false);
                  setStoryViewer({ stories: liveStories, index: 0 });
                }
              : undefined
          }
          onViewPhoto={() => {
            setAvatarSheet(false);
            setViewingAvatarPhoto(true);
          }}
        />
      )}

      {viewingAvatarPhoto && (
        <PhotoViewer
          photos={[{ url: u.avatar || PLACEHOLDER_AVATAR, caption: aliasName(u) }]}
          startIndex={0}
          onClose={() => setViewingAvatarPhoto(false)}
        />
      )}

      {shareOpen && (
        <ShareCard
          subjects={{
            kind: "person",
            id: u.id,
            title: aliasName(u),
            subtitle: t("stryt_member_subtitle"),
            image: u.avatar,
            meta: `📍 ${u.area || t("neighborhood_fallback")} • ⭐ ${u.ratingAvg}`,
          }}
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
  );
}
