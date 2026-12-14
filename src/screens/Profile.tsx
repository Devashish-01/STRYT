import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useApp } from "@/store";
import { useI18n } from "@/lib/i18n";
import { displayName } from "@/lib/publicName";
import { PLACEHOLDER_AVATAR, PLACEHOLDER_AVATAR_ALT, PLACEHOLDER_BUSINESS_COVER } from "@/lib/placeholders";
import { useAmbientTheme } from "@/features/ambient/useAmbientTheme";
import { useProfileData } from "@/hooks/useProfileData";
import {
  buildProfileLiveItems,
  mergeUniqueStories,
  profileTabFromParam,
  type ProfileTabKey,
} from "@/lib/profileGrid";
import type { ShareSubject } from "@/lib/share";
import type { Story } from "@/types";
import AccountSwitcher from "@/components/AccountSwitcher";
import AvatarActionSheet from "@/components/AvatarActionSheet";
import HatSwitcherCard from "@/components/HatSwitcherCard";
import PhotoViewer from "@/components/PhotoViewer";
import ShareCard from "@/components/ShareCard";
import { StoryViewer } from "@/components/Stories";
import ProfileTopBar from "@/components/profile/ProfileTopBar";
import ProfileHeader from "@/components/profile/ProfileHeader";
import ProfileHighlights from "@/components/profile/ProfileHighlights";
import ProfileRightNow from "@/components/profile/ProfileRightNow";
import ProfileTabs from "@/components/profile/ProfileTabs";
import ProfileCreateSheet from "@/components/profile/ProfileCreateSheet";
import ProfileMenuSheet from "@/components/profile/ProfileMenuSheet";
import ProfilePostsGrid from "@/components/profile/tabs/ProfilePostsGrid";
import ProfileActivityTab from "@/components/profile/tabs/ProfileActivityTab";
import ProfileSavedTab from "@/components/profile/tabs/ProfileSavedTab";
import ProfileBadgesTab from "@/components/profile/tabs/ProfileBadgesTab";

export default function Profile() {
  const nav = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    user,
    bookmarks,
    lists,
    ownedBusinessIds,
    ownedProviderId,
    manageableBusinessIds,
    chatUnread,
    notifUnread,
  } = useApp();
  const { t, tf } = useI18n();
  const ambient = useAmbientTheme(user.lat, user.lng, "customer");

  const [activeTab, setActiveTab] = useState<ProfileTabKey>(() => profileTabFromParam(searchParams.get("tab")));
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [avatarSheet, setAvatarSheet] = useState(false);
  const [viewingAvatarPhoto, setViewingAvatarPhoto] = useState(false);
  const [storyViewer, setStoryViewer] = useState<{ stories: Story[]; index: number } | null>(null);

  useEffect(() => {
    const fromUrl = profileTabFromParam(searchParams.get("tab"));
    if (fromUrl !== activeTab) setActiveTab(fromUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  function handleTabChange(nextTab: ProfileTabKey) {
    setActiveTab(nextTab);
    const next = new URLSearchParams(searchParams);
    if (nextTab === "posts") next.delete("tab");
    else next.set("tab", nextTab);
    setSearchParams(next, { replace: true });
  }

  const data = useProfileData(activeTab);

  const hasSellerRole =
    ownedBusinessIds.length > 0 || Boolean(ownedProviderId) || manageableBusinessIds.length > 0;
  const handleLabel = user.alias ? `@${user.alias}` : displayName(user.name);
  const uniqueStoriesCount = useMemo(
    () => mergeUniqueStories(data.myStories, data.highlights).length,
    [data.myStories, data.highlights]
  );
  const postsStatCount = data.myPosts.length + uniqueStoriesCount;

  const liveItems = useMemo(
    () =>
      buildProfileLiveItems({
        queues: data.myQueues,
        appointments: data.appointments,
        agreements: data.agreements,
        currentUserId: user.id,
        pgStays: data.pgStays,
        pgInvites: data.pgInvites,
      }),
    [data.myQueues, data.appointments, data.agreements, user.id, data.pgStays, data.pgInvites]
  );

  const shareSubjects: ShareSubject[] = useMemo(() => {
    const firstName = displayName(user.name, "My").split(" ")[0] || "My";
    const list: ShareSubject[] = [
      {
        kind: "person",
        id: user.id,
        label: "Personal Profile",
        title: displayName(user.name),
        subtitle: `Customer • ${user.area || "No location"}`,
        image: user.avatar || PLACEHOLDER_AVATAR,
        meta: (user.ratingCount ?? 0) > 0 ? `⭐ ${user.ratingAvg} (${user.ratingCount})` : "New member",
      },
    ];

    ownedBusinessIds.forEach((bizId, idx) => {
      const biz = data.myBizList.find((b) => b.id === bizId);
      list.push({
        kind: "business",
        id: bizId,
        viewerManages: true,
        upiId: biz?.upiId,
        label: ownedBusinessIds.length > 1 ? (biz?.name ?? `Business Profile ${idx + 1}`) : "Business Profile",
        title: biz?.name ?? `${firstName}'s Business`,
        subtitle: "Local Business on Stryt",
        image: biz?.coverImage || PLACEHOLDER_BUSINESS_COVER,
        meta: "Shops & Deals",
      });
    });

    if (ownedProviderId) {
      list.push({
        kind: "provider",
        id: ownedProviderId,
        viewerManages: true,
        label: "Provider Profile",
        title: displayName(user.name, "Service Provider"),
        subtitle: "Professional Provider on Stryt",
        image: user.avatar || PLACEHOLDER_AVATAR_ALT,
        meta: "Services & Work",
      });
    }

    return list;
  }, [user.id, user.name, user.area, user.avatar, user.ratingAvg, user.ratingCount, ownedBusinessIds, ownedProviderId, data.myBizList]);

  const badgesSummary =
    data.achievements.length > 0
      ? tf("prof_ig_badges_progress", {
          unlocked: data.achievements.filter((a) => a.unlocked).length,
          total: data.achievements.length,
        })
      : undefined;

  if (!user.id) return null;

  const renderTabBody = () => {
    if (activeTab === "activity") {
      return (
        <ProfileActivityTab
          currentUserId={user.id}
          requests={data.myRequests}
          appointments={data.appointments}
          agreements={data.agreements}
          queues={data.myQueues}
          loading={data.requestsLoading}
        />
      );
    }
    if (activeTab === "saved") {
      return (
        <ProfileSavedTab
          lists={lists}
          savedPosts={data.savedPosts}
          savedBusinesses={data.savedBusinesses}
          savedProviders={data.savedProviders}
          savedRequests={data.savedRequests}
          loading={data.savedLoading}
        />
      );
    }
    if (activeTab === "badges") {
      return (
        <ProfileBadgesTab
          user={user}
          achievements={data.achievements}
          loading={data.achievementsLoading}
        />
      );
    }
    return (
      <ProfilePostsGrid
        posts={data.myPosts}
        activeStories={data.myStories}
        highlights={data.highlights}
        loading={data.postsLoading || data.storiesLoading}
        error={data.postsError}
        onRetry={data.refetchPosts}
        onOpenStory={(stories, index) => setStoryViewer({ stories, index })}
      />
    );
  };

  return (
    <div className="screen" style={{ paddingTop: 0, paddingLeft: 0, paddingRight: 0, paddingBottom: 0 }}>
      {/* Mobile Instagram-style Profile */}
      <div className="mobile-only pf-mobile-shell">
        <ProfileTopBar
          handleLabel={handleLabel}
          hasSellerRole={hasSellerRole}
          ambient={ambient}
          chatUnread={chatUnread}
          notifUnread={notifUnread}
          onOpenSwitcher={() => setSwitcherOpen(true)}
          onOpenCreate={() => setCreateOpen(true)}
          onOpenMenu={() => setMenuOpen(true)}
        />

        <div className="screen-scroll">
          <ProfileHeader
            user={user}
            ambient={ambient}
            postsCount={postsStatCount}
            followersCount={data.followersCount}
            followingCount={data.followingCount}
            hasActiveStory={data.myStories.length > 0}
            myBusinesses={data.myBizList}
            ownedProviderId={ownedProviderId}
            onTapAvatar={() => setAvatarSheet(true)}
            onTapAddStory={() => nav("/story/new")}
            onTapPostsStat={() => handleTabChange("posts")}
            onOpenShare={() => setShareOpen(true)}
          />

          <ProfileHighlights
            highlights={data.highlights}
            onSelect={(idx) => setStoryViewer({ stories: data.highlights, index: idx })}
          />

          <ProfileRightNow items={liveItems} />

          <ProfileTabs activeTab={activeTab} onChange={handleTabChange} />

          {renderTabBody()}

          <p className="tiny muted" style={{ textAlign: "center", padding: "18px 0 28px" }}>
            STRYT v{__APP_VERSION__} · Made for your street
          </p>
        </div>
      </div>

      {/* Desktop 2-Column Adaptation */}
      <div className="desktop-only pf-desktop-wrap">
        <ProfileTopBar
          isDesktop
          handleLabel={handleLabel}
          hasSellerRole={hasSellerRole}
          ambient={ambient}
          chatUnread={chatUnread}
          notifUnread={notifUnread}
          onOpenSwitcher={() => setSwitcherOpen(true)}
          onOpenCreate={() => setCreateOpen(true)}
          onOpenMenu={() => setMenuOpen(true)}
        />

        <div className="pf-desktop-grid">
          <div className="pf-desktop-left">
            <ProfileHeader
              isDesktop
              user={user}
              ambient={ambient}
              postsCount={postsStatCount}
              followersCount={data.followersCount}
              followingCount={data.followingCount}
              hasActiveStory={data.myStories.length > 0}
              myBusinesses={data.myBizList}
              ownedProviderId={ownedProviderId}
              onTapAvatar={() => setAvatarSheet(true)}
              onTapAddStory={() => nav("/story/new")}
              onTapPostsStat={() => handleTabChange("posts")}
              onOpenShare={() => setShareOpen(true)}
            />
            <HatSwitcherCard />
          </div>

          <div className="pf-desktop-right">
            <ProfileRightNow isDesktop items={liveItems} />

            <ProfileHighlights
              isDesktop
              highlights={data.highlights}
              onSelect={(idx) => setStoryViewer({ stories: data.highlights, index: idx })}
            />

            <div className="card pf-desktop-showcase">
              <ProfileTabs isDesktop activeTab={activeTab} onChange={handleTabChange} />
              {renderTabBody()}
            </div>

            <p className="tiny muted" style={{ textAlign: "center", padding: "8px 0 20px" }}>
              STRYT v{__APP_VERSION__} · Made for your street
            </p>
          </div>
        </div>
      </div>

      {switcherOpen && <AccountSwitcher onClose={() => setSwitcherOpen(false)} />}

      <ProfileCreateSheet isOpen={createOpen} onClose={() => setCreateOpen(false)} />

      <ProfileMenuSheet
        isOpen={menuOpen}
        onClose={() => setMenuOpen(false)}
        onOpenSwitcher={() => setSwitcherOpen(true)}
        bookmarksCount={bookmarks.length}
        listsCount={lists.length}
        badgesSummary={badgesSummary}
      />

      {storyViewer && storyViewer.stories.length > 0 && (
        <StoryViewer
          stories={storyViewer.stories}
          startIndex={storyViewer.index}
          onClose={() => setStoryViewer(null)}
          onChanged={() => {
            data.refetchStories();
            data.refetchHighlights();
          }}
        />
      )}

      {avatarSheet && (
        <AvatarActionSheet
          onClose={() => setAvatarSheet(false)}
          onViewStory={
            data.myStories.length > 0
              ? () => {
                  setAvatarSheet(false);
                  setStoryViewer({ stories: data.myStories, index: 0 });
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
          photos={[{ url: user.avatar || PLACEHOLDER_AVATAR }]}
          startIndex={0}
          onClose={() => setViewingAvatarPhoto(false)}
        />
      )}

      {shareOpen && <ShareCard subjects={shareSubjects} onClose={() => setShareOpen(false)} />}
    </div>
  );
}
