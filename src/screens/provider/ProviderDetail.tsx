import { canStartSellerWork } from "@/lib/sellerFeatures";
import { useState, useEffect, useMemo, type ReactNode } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Award,
  BadgeCheck,
  Briefcase,
  Camera,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  Flag,
  Info,
  LayoutGrid,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Share2,
  Star,
  ThumbsUp,
  Wallet,
  Zap,
} from "@/components/Icons";
import { providerService, socialService, communityService } from "@/services";
import { chatService } from "@/services/engagement/chatService";
import ReviewSheet from "@/components/ReviewSheet";
import AddToListSheet from "@/components/AddToListSheet";
import { useQuery, useQueryWithRealtime } from "@/hooks/useApi";
import { Skeleton, ErrorView } from "@/components/states";
import { StarRow, VegDot, EmptyState, SafeImg, RatingBars } from "@/components/common";
import { inr } from "@/lib/format";
import PhotoViewer, { type PhotoViewerItem } from "@/components/PhotoViewer";
import { useApp } from "@/store";
import ReportSheet from "@/components/ReportSheet";
import ShareCard from "@/components/ShareCard";
import { StoryViewer } from "@/components/Stories";
import { AppointmentSheet } from "@/components/AppointmentSheet";
import RegularVisitOffer from "@/components/appointments/RegularVisitOffer";
import { PaymentSheet } from "@/components/PaymentSheet";
import { evaluateProviderAvailability, formatHoursForDisplay } from "@/utils/availability";
import { appointmentService } from "@/services/engagement/appointmentService";
import type { AppointmentRecord, Story } from "@/types";
import { PROVIDER_BADGE_THRESHOLDS } from "@/lib/badges";
import { displayName as safeName } from "@/lib/publicName";
import { pushRecentlyViewed } from "@/lib/recentlyViewed";
import MiniMap from "@/components/MiniMap";
import { resolvePackage, BUSINESS_PACKAGES } from "@/lib/businessPackages";
import { BizCatalogGrid } from "@/screens/business/BizCatalogGrid";
import { useI18n } from "@/lib/i18n";
import { errorMessage } from "@/lib/errorMessage";
import UnderReviewNotice from "@/features/moderation/UnderReviewNotice";
import { track, EVENTS } from "@/lib/analytics";
import { useAmbientTheme } from "@/features/ambient/useAmbientTheme";
import ProfileHighlights from "@/components/profile/ProfileHighlights";
import ProfileTabs, { type ProfileTabItem } from "@/components/profile/ProfileTabs";
import ProfilePostsGrid from "@/components/profile/tabs/ProfilePostsGrid";
import StorefrontTopBar from "@/components/profile/storefront/StorefrontTopBar";
import ProviderHeaderCard from "@/components/profile/storefront/ProviderHeaderCard";
import type { StorefrontQuickTag } from "@/components/profile/storefront/StorefrontHeaderShared";
import StorefrontMoreSheet from "@/components/profile/storefront/StorefrontMoreSheet";
import {
  buildProviderStats,
  resolveStorefrontPayLabel,
  scrollToVisibleTarget,
  splitLiveAndHighlightedStories,
} from "@/lib/storefrontProfileHelpers";

type ProviderTabKey = "about" | "posts" | "portfolio" | "reviews";

type ProviderDetailProps = {
  view?: "public" | "owner" | "preview";
  ownerActions?: ReactNode;
  toolbarActions?: ReactNode;
  footer?: ReactNode;
};

export default function ProviderDetail(props: ProviderDetailProps = {}) {
  const { id = "" } = useParams();
  const { user } = useApp();
  return <ProviderDetailContent key={JSON.stringify([user.id, id, props.view])} id={id} {...props} />;
}

function ProviderDetailContent({ id, view = "public", ownerActions, toolbarActions, footer }: ProviderDetailProps & { id: string }) {
  const nav = useNavigate();
  const {
    user,
    isBookmarked, toggleBookmark, showToast,
    isFollowing, toggleFollow, vouched, toggleVouch, endorsed, toggleEndorse,
    ownedProviderId,
  } = useApp();
  const { t, tf } = useI18n();
  const ambient = useAmbientTheme(user.lat, user.lng, "customer");
  const ownerView = view === "owner";
  const preview = view === "preview";
  const profilePath = `/provider/${encodeURIComponent(id)}/manage/profile`;
  const manageBase = `/provider/${encodeURIComponent(id)}/manage`;
  const backMode = preview ? "manage-link" : ownerView ? "none" : "pop";
  const screenClass = footer ? "screen storefront-screen with-nav" : "screen storefront-screen";

  const { data: p, loading, error, refetch } = useQuery(
    () => providerService.get(id, user.lat || undefined, user.lng || undefined),
    [id, user.lat, user.lng],
    `provider:${id}`
  );
  const { data: reviews, refetch: refetchReviews } = useQueryWithRealtime(
    () => providerService.reviews(id),
    "ratings",
    [id],
    `ratee_id=eq.${id}`,
    `provider:${id}:reviews`
  );
  // What this viewer wrote before, so the review sheet edits it instead of starting blank (CRAT-8).
  const { data: myReview, refetch: refetchMyReview } = useQuery(
    () => providerService.myReview(id),
    [id, user.id],
    `provider:${id}:my-review:${user.id}`
  );
  const { data: vouches } = useQueryWithRealtime(
    () => socialService.vouches(id),
    "vouches",
    [id],
    `provider_id=eq.${id}`,
    `provider:${id}:vouches`
  );
  // Counted separately from the avatar list, which is capped (VOUCH-5).
  const { data: vouchTotal } = useQueryWithRealtime(
    () => socialService.vouchCount(id),
    "vouches",
    [id],
    `provider_id=eq.${id}`,
    `provider:${id}:vouch-count`
  );
  const { data: endorsements } = useQueryWithRealtime(
    () => socialService.endorsements(id),
    "endorsements",
    [id],
    `provider_id=eq.${id}`,
    `provider:${id}:endorsements`
  );
  const { data: availList } = useQuery(() => socialService.availableNow(), [], "available-now");
  const { data: provPosts, refetch: refetchProvPosts } = useQueryWithRealtime(
    () => communityService.byAuthorRef("provider", id),
    "community_posts",
    [id],
    `author_ref_id=eq.${id}`,
    `provider:${id}:posts`
  );
  const { data: storiesData, refetch: refetchStories } = useQuery(
    () => socialService.activeFor("provider", id),
    [id],
    `provider:${id}:stories`
  );
  const visibleStories = useMemo(
    () =>
      (storiesData ?? []).filter(
        (story) => view === "owner" || (!story.hiddenAt && (view !== "preview" || story.visibility !== "close_friends"))
      ),
    [storiesData, view]
  );
  const { liveStories: rawLiveStories, highlights: rawHighlights } = useMemo(
    () => splitLiveAndHighlightedStories(visibleStories),
    [visibleStories]
  );
  const visibleProvPosts = useMemo(
    () => (provPosts ?? []).filter((post) => view === "owner" || !post.hiddenAt),
    [provPosts, view]
  );
  const visibleReviews = useMemo(
    () => (reviews ?? []).filter((rv) => view === "owner" || !rv.hiddenAt),
    [reviews, view]
  );

  const { data: myAppointments, refetch: refetchMyAppointments } = useQuery(
    () => (view === "public" && user.id ? appointmentService.listForCustomer(user.id) : Promise.resolve([])),
    [user.id, view],
    view === "public" ? `home:appointments:${user.id}` : undefined
  );

  useEffect(() => {
    if (view !== "public") return;
    providerService.recordView(id).catch(() => {});
  }, [id, view]);

  useEffect(() => {
    if (view !== "public" || !p) return;
    pushRecentlyViewed({ type: "provider", id: p.id, name: p.displayName, image: p.avatar });
    if (p.userId !== user.id && ownedProviderId !== p.id) {
      track(EVENTS.SELLER_VIEWED, { is_guest: false }, { type: "provider", id: p.id });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p?.id, view]);

  const [tab, setTab] = useState<ProviderTabKey>("about");
  const [report, setReport] = useState(false);
  const [share, setShare] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [addList, setAddList] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  // The catalog item tapped to book, so the sheet opens with it already chosen.
  const [bookItem, setBookItem] = useState<{ id: string; name: string; price: number } | null>(null);
  const [storyViewer, setStoryViewer] = useState<{ stories: Story[]; index: number } | null>(null);
  const [viewingPhotos, setViewingPhotos] = useState<{ photos: PhotoViewerItem[]; startIndex: number } | null>(null);
  const [payingApt, setPayingApt] = useState<AppointmentRecord | null>(null);

  if (loading) {
    return (
      <div className={screenClass} style={{ paddingTop: 0, paddingLeft: 0, paddingRight: 0 }} data-sf-persona="provider">
        <StorefrontTopBar
          variant="provider"
          title={preview ? t("business_profile_customer_preview") : t("local_provider_fallback")}
          ambient={ambient}
          backMode={backMode}
          backTo={profilePath}
          backAriaLabel={preview ? t("prov_profile_back") : t("back_word")}
          ownerToolbarActions={ownerView ? toolbarActions : undefined}
        />
        <div className="page-pad col gap-14" style={{ paddingTop: 18 }}>
          <div className="row center-v gap-14">
            <Skeleton h={76} w={76} r={38} />
            <div className="col grow gap-6">
              <Skeleton h={20} w="56%" />
              <Skeleton h={14} w="38%" />
              <Skeleton h={22} w="68%" r={999} />
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
            <Skeleton h={52} r={12} />
            <Skeleton h={52} r={12} />
            <Skeleton h={52} r={12} />
          </div>
          <div className="pf-ig-actions">
            <Skeleton h={36} r={10} />
            <Skeleton h={36} r={10} />
            <Skeleton h={36} w={72} r={10} />
          </div>
        </div>
        {footer}
      </div>
    );
  }

  if (error) {
    return (
      <div className={screenClass} style={{ paddingTop: 0, paddingLeft: 0, paddingRight: 0 }} data-sf-persona="provider">
        <StorefrontTopBar
          variant="provider"
          title={t("local_provider_fallback")}
          ambient={ambient}
          backMode={backMode}
          backTo={profilePath}
          ownerToolbarActions={ownerView ? toolbarActions : undefined}
        />
        <div className="screen-scroll"><ErrorView error={error} onRetry={refetch} /></div>
        {footer}
      </div>
    );
  }

  if (!p) {
    return (
      <div className={screenClass} style={{ paddingTop: 0, paddingLeft: 0, paddingRight: 0 }} data-sf-persona="provider">
        <StorefrontTopBar
          variant="provider"
          title={t("local_provider_fallback")}
          ambient={ambient}
          backMode={backMode}
          backTo={profilePath}
          ownerToolbarActions={ownerView ? toolbarActions : undefined}
        />
        <div className="screen-scroll">
          <EmptyState emoji="👤" title={t("provider_not_found")} text={t("provider_not_found_desc")} />
        </div>
        {footer}
      </div>
    );
  }

  const saved = isBookmarked("PROVIDER", p.id);
  const postsOn = canStartSellerWork(p, "posts");
  const catalogOn = canStartSellerWork(p, "catalog");
  const portfolioOn = canStartSellerWork(p, "portfolio");
  const portfolio = portfolioOn && Array.isArray(p.portfolio) ? p.portfolio : [];
  const liveStories = postsOn ? rawLiveStories : [];
  const highlights = postsOn ? rawHighlights : [];
  const following = isFollowing("PROVIDER", p.id);
  const isOwner = view !== "public" || (Boolean(user.id) && p.userId === user.id);
  const showVisitorActions = !isOwner || preview;
  const outOfRange =
    typeof p.distanceKm === "number" &&
    typeof p.serviceRadiusKm === "number" &&
    p.serviceRadiusKm > 0 &&
    p.distanceKm > p.serviceRadiusKm;
  const payableApt = !isOwner
    ? (myAppointments ?? []).find(
        (a) =>
          a.targetId === p.id &&
          a.targetType === "PROVIDER" &&
          a.status !== "CANCELLED" &&
          a.status !== "REJECTED" &&
          ((a.paymentStatus ?? "UNPAID") === "UNPAID" || a.paymentStatus === "REJECTED")
      ) ?? null
    : null;
  const vouchList = vouches ?? [];
  const hasVouched = vouched.includes(p.id);
  const isUserInVouchList = vouchList.some((v) => v.byUserId === user.id);
  const displayVouches = hasVouched && !isUserInVouchList
    ? [...vouchList, { byUserId: user.id, byName: user.name || "You", byAvatar: user.avatar || "", createdAt: new Date().toISOString() }]
    : !hasVouched && isUserInVouchList
      ? vouchList.filter((v) => v.byUserId !== user.id)
      : vouchList;
  const effectiveVouchCount = vouchList.length > 0
    ? Math.max(vouchTotal ?? 0, vouchList.length) + (hasVouched && !isUserInVouchList ? 1 : 0) - (!hasVouched && isUserInVouchList ? 1 : 0)
    : Math.max(0, (vouchTotal ?? 0) + (hasVouched ? 1 : 0));
  const endorseList = (() => {
    const rows = endorsements ?? [];
    const known = new Set(rows.map((e) => e.skill));
    const unendorsed = (p.skills ?? [])
      .filter((s) => s && !known.has(s))
      .map((skill) => ({ skill, count: 0, endorsed: false }));
    return [...rows, ...unendorsed];
  })();
  const avail = (availList ?? []).find((a) => a.providerId === p.id);
  const evalRes = evaluateProviderAvailability(p.availabilityNote, p.isAvailableNow, p.availableUntil);
  const bizThemeKey = resolvePackage(p);
  const bizTheme = BUSINESS_PACKAGES[bizThemeKey];
  const accent = bizThemeKey === "generic" ? "var(--green-600)" : "var(--biz-accent-strong)";
  const accentSoft = bizThemeKey === "generic" ? "var(--green-100)" : "var(--biz-accent-soft)";
  const bookingsOn = canStartSellerWork(p, "bookings", p.bookingsEnabled ?? bizTheme.bookingsDefault);

  async function handleStartChat() {
    if (!p?.userId) {
      showToast("Provider info unavailable");
      return;
    }
    try {
      const conv = await chatService.getOrCreate(p.userId, {
        type: "provider",
        id: p.id,
        name: p.displayName,
        avatar: p.avatar,
        ownerUserId: p.userId,
      });
      providerService.recordInteraction(p.id, "MESSAGE").catch(() => {});
      nav(`/chat/${conv.id}`);
    } catch (e) {
      showToast(errorMessage(e, "Couldn't open chat. Try again."));
    }
  }

  const sellerRouteState = {
    providerId: p.id,
    providerName: p.displayName,
    providerAvatar: p.avatar,
  };
  const openProviderStoryComposer = () => nav("/story/new", { state: sellerRouteState });
  const openProviderPostComposer = () => nav("/community/new", { state: sellerRouteState });

  function handleAvatarTap() {
    if (liveStories.length > 0) {
      if (preview) {
        setViewingPhotos({
          photos: liveStories.map((s) => ({ url: s.image, caption: s.caption })),
          startIndex: 0,
        });
      } else {
        setStoryViewer({ stories: liveStories, index: 0 });
      }
      return;
    }
    const gallery: PhotoViewerItem[] = [
      ...(p?.avatar ? [{ url: p.avatar, caption: p.displayName }] : []),
      ...portfolio.map((it) => ({ url: it.url, caption: it.caption })),
    ];
    if (gallery.length > 0) {
      setViewingPhotos({ photos: gallery, startIndex: 0 });
    }
  }

  const displayName = safeName(p.displayName, t("local_provider_fallback"));
  const isOnline = Boolean(avail) || (p.isOpenNow !== false && evalRes.isOpenNow);
  const statusPill = avail
    ? { open: true, label: `⚡ Free till ${avail.availableUntil}`, pulse: true }
    : p.isOpenNow === false
    ? { open: false, label: t("not_accepting_appointments"), pulse: false }
    : !evalRes.isOpenNow
    ? { open: false, label: t("provider_offline"), pulse: false }
    : { open: true, label: t("open_now"), pulse: true };

  const formattedDistKm = p.distanceKm != null && p.distanceKm > 0
    ? (p.distanceKm > 0.5 && p.distanceKm < 0.55
        ? (Math.round(p.distanceKm * 1000) / 1000).toFixed(3)
        : Math.round(p.distanceKm * 10) / 10)
    : null;
  const locationLine = `${tf("serves_within_km", { km: p.serviceRadiusKm })}${formattedDistKm != null ? tf("km_from_you", { km: formattedDistKm }) : ""}`;
  const hoursLine = p.availabilityNote ? formatHoursForDisplay(p.availabilityNote) : t("available_on_request");

  const quickTags: StorefrontQuickTag[] = [];
  if (isOwner && !preview) {
    quickTags.push({
      id: "owner-services",
      label: t("pphub_services"),
      icon: <LayoutGrid size={13} style={{ flexShrink: 0 }} />,
      tone: "green",
      onClick: () => nav(`${manageBase}/catalog`),
    });
    quickTags.push({
      id: "owner-availability",
      label: t("pphub_hours"),
      icon: <Clock size={13} style={{ flexShrink: 0 }} />,
      onClick: () => nav(`${manageBase}/availability`),
    });
    quickTags.push({
      id: "owner-portfolio",
      label: t("pon_step_portfolio"),
      icon: <Camera size={13} style={{ flexShrink: 0 }} />,
      onClick: () => nav(`${manageBase}/portfolio`),
    });
    if (!p.isVerified) {
      quickTags.push({
        id: "owner-verify",
        label: t("prov_tag_verify"),
        icon: <BadgeCheck size={13} style={{ flexShrink: 0 }} />,
        tone: "amber",
        onClick: () => nav(`${manageBase}/verify`),
      });
    }
  }
  if (showVisitorActions && p.phone && p.showPhonePublicly !== false) {
    quickTags.push({
      id: "call",
      label: t("call"),
      icon: <Phone size={13} style={{ flexShrink: 0 }} />,
      tone: "green",
      href: preview ? undefined : `tel:${p.phone}`,
      disabled: preview,
      onClick: preview
        ? undefined
        : () => {
            providerService.recordInteraction(p.id, "CALL").catch(() => {});
            track(EVENTS.SELLER_CONTACTED, { contact_method: "call" }, { type: "provider", id: p.id });
          },
    });
  }
  if (showVisitorActions) {
    quickTags.push({
      id: "map",
      label: t("service_area_label"),
      icon: <MapPin size={13} style={{ flexShrink: 0 }} />,
      disabled: preview,
      onClick: () => {
        setTab("about");
        setTimeout(() => {
          scrollToVisibleTarget("prov-map", "center");
        }, 60);
      },
    });
  }
  if (payableApt && showVisitorActions) {
    quickTags.push({
      id: "vouch",
      label: hasVouched ? t("vouched") : t("vouch"),
      icon: <ThumbsUp size={13} weight={hasVouched ? "fill" : "regular"} style={{ flexShrink: 0 }} />,
      tone: hasVouched ? "green" : "default",
      disabled: preview,
      ariaPressed: hasVouched,
      onClick: () => toggleVouch(p.id),
    });
  }

  const effectiveOwnerActions =
    isOwner && !preview
      ? ownerActions ?? (
          <>
            <button
              type="button"
              className="btn btn-sm pf-ig-action-btn grow"
              onClick={() => nav(`${manageBase}/edit-profile`)}
            >
              <Edit3 size={14} /> {t("pdash_edit_profile")}
            </button>
            <button
              type="button"
              className="btn btn-sm pf-ig-action-btn grow"
              aria-label={t("prov_profile_preview")}
              onClick={() => nav(`${manageBase}/profile/preview`)}
            >
              <Eye size={14} /> {t("biz_preview_short")}
            </button>
            <button
              type="button"
              className="btn btn-sm pf-ig-action-icon"
              aria-label={t("share_word")}
              onClick={() => setShare(true)}
            >
              <Share2 size={15} />
            </button>
          </>
        )
      : undefined;

  const thirdVisitorAction =
    showVisitorActions
      ? payableApt
        ? {
            label: resolveStorefrontPayLabel({ payableAmount: payableApt.packagePrice, t, tf }),
            icon: <Wallet size={15} />,
            tone: "brand" as const,
            active: true,
            onClick: () => setPayingApt(payableApt),
          }
        : {
            label: hasVouched ? t("vouched") : t("vouch"),
            icon: <ThumbsUp size={15} weight={hasVouched ? "fill" : "regular"} />,
            tone: (hasVouched ? "green" : "default") as "green" | "default",
            active: hasVouched,
            onClick: () => toggleVouch(p.id),
          }
      : undefined;

  const ownerConversionCta =
    isOwner && !preview && bookingsOn
      ? {
          label: t("view_jobs_appointments"),
          icon: <Briefcase size={15} />,
          onClick: () => nav(`${manageBase}/jobs`),
        }
      : undefined;

  const stats = buildProviderStats(p, t);
  const tabItems: ProfileTabItem<ProviderTabKey>[] = [
    { key: "about", label: t("tab_about"), icon: <Info size={16} /> },
    ...(postsOn ? [{ key: "posts" as const, label: t("prof_ig_posts"), icon: <MessageCircle size={16} />, count: visibleProvPosts.length }] : []),
    ...(portfolioOn ? [{ key: "portfolio" as const, label: t("pon_step_portfolio"), icon: <Camera size={16} />, count: portfolio.length }] : []),
    { key: "reviews", label: t("tab_reviews"), icon: <Award size={16} />, count: visibleReviews.length },
  ];

  const activeTab = tabItems.some((item) => item.key === tab) ? tab : "about";
  const headerProps = {
    title: displayName,
    category: [p.categoryName, p.subCategory].filter(Boolean).join(" • "),
    avatarUrl: p.avatar,
    isVerified: p.isVerified,
    isNew: p.isNew,
    isOnline,
    statusPill,
    startingPriceLabel: catalogOn && p.startingPrice > 0 ? tf("prov_starting_from", { price: inr(p.startingPrice) }) : undefined,
    responseTime: p.responseTime,
    locationLine,
    hoursLine,
    bio: p.bio,
    skills: p.skills ?? [],
    vouchCount: effectiveVouchCount,
    vouchAvatars: displayVouches.map((v) => ({ id: v.byUserId, avatar: v.byAvatar })),
    hasLiveStory: liveStories.length > 0,
    onTapAvatar: liveStories.length > 0 || p.avatar || portfolio.length > 0 ? handleAvatarTap : undefined,
    stats,
    onSelectStatTab: (target: string) => {
      setTab(target as ProviderTabKey);
      scrollToVisibleTarget("provider-sections", "start");
    },
    quickTags,
    isOwner,
    preview,
    ownerActions: effectiveOwnerActions,
    following,
    onToggleFollow: () => toggleFollow("PROVIDER", p.id, p.displayName),
    onMessage: () => void handleStartChat(),
    thirdAction: thirdVisitorAction,
    conversionCta: ownerConversionCta,
  };

  const topBarProps = {
    variant: "provider" as const,
    title: displayName,
    isVerified: p.isVerified,
    badgeLabel: preview ? t("business_profile_customer_preview") : isOwner && !ownerView ? t("owner_badge") : undefined,
    ambient,
    backMode: backMode as "pop" | "manage-link" | "none",
    backTo: profilePath,
    backAriaLabel: preview ? t("prov_profile_back") : t("back_word"),
    showVisitorSocial: !preview,
    showSaveActions: !isOwner,
    saved,
    onShare: () => setShare(true),
    onOpenList: () => setAddList(true),
    onToggleFavorite: () => toggleBookmark("PROVIDER", p.id),
    onOpenMore: () => setMoreOpen(true),
    ownerToolbarActions: ownerView ? toolbarActions : undefined,
  };

  const renderTabBody = () => {
    if (activeTab === "posts") {
      const hasPostsOrStories = visibleProvPosts.length + liveStories.length + highlights.length > 0;
      return (
        <>
          {isOwner && !preview && hasPostsOrStories && (
            <div className="row gap-8 page-pad" style={{ paddingTop: 12 }}>
              <button type="button" className="btn btn-primary btn-sm grow" onClick={openProviderStoryComposer}>
                <Plus size={13} /> {t("create_story_title")}
              </button>
              <button type="button" className="btn btn-outline btn-sm grow" onClick={openProviderPostComposer}>
                <Plus size={13} /> {t("create_post_title")}
              </button>
            </div>
          )}
          <ProfilePostsGrid
            posts={visibleProvPosts}
            activeStories={liveStories}
            highlights={highlights}
            loading={false}
            error={null}
            onRetry={refetchProvPosts}
            onOpenStory={(stories, index) => {
              if (preview) {
                setViewingPhotos({
                  photos: stories.map((s) => ({ url: s.image, caption: s.caption })),
                  startIndex: index,
                });
              } else {
                setStoryViewer({ stories, index });
              }
            }}
            isPublicView
            canCreate={isOwner && !preview}
            onCreateStory={openProviderStoryComposer}
            onCreatePost={openProviderPostComposer}
            emptyTitle={t("no_posts_yet")}
            emptyText={t("provider_no_posts_desc")}
            panelIdPrefix="prov"
          />
        </>
      );
    }

    if (activeTab === "portfolio") {
      return (
        <div id="prov-panel-portfolio" role="tabpanel" aria-labelledby="prov-tab-portfolio" className="pf-tab-panel page-pad" style={{ paddingTop: 14 }}>
          {isOwner && !preview && (
            <div className="row between center-v" style={{ marginBottom: 10 }}>
              <span className="tiny semi muted">
                {portfolio.length} {t("pon_step_portfolio")}
              </span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => nav(`${manageBase}/portfolio`)}
              >
                <Plus size={13} /> {t("biz_manage_photos")}
              </button>
            </div>
          )}
          {portfolio.length === 0 ? (
            <EmptyState emoji="🖼️" title={t("no_work_samples")} text={t("provider_no_portfolio_desc")} />
          ) : (
            <div className="storefront-photo-grid">
              {portfolio.map((item, i) => (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => setViewingPhotos({ photos: portfolio.map((it) => ({ url: it.url, caption: it.caption })), startIndex: i })}
                  aria-label={item.caption || tf("photo_n_of_m", { n: i + 1, m: portfolio.length })}
                >
                  <SafeImg src={item.url} alt="" variant="photo" />
                </button>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (activeTab === "reviews") {
      return (
        <div id="prov-panel-reviews" role="tabpanel" aria-labelledby="prov-tab-reviews" className="pf-tab-panel page-pad col gap-14" style={{ paddingTop: 14 }}>
          {!isOwner && (
            <button type="button" className="btn btn-outline btn-block" onClick={() => setReviewing(true)}>
              <Star size={16} /> {t("write_review")}
            </button>
          )}
          {visibleReviews.length === 0 && (
            <EmptyState emoji="⭐" title={t("no_reviews_yet")} text={t("be_first_review")} />
          )}
          {visibleReviews.length > 0 && (
            <div className="card" style={{ padding: "12px 16px" }}>
              <RatingBars ratings={visibleReviews.map((rv) => rv.rating)} />
            </div>
          )}
          {visibleReviews.map((rv) => (
            <div key={rv.id} className="card row gap-12" style={{ alignItems: "flex-start", padding: "14px 14px" }}>
              <SafeImg src={rv.raterAvatar} variant="avatar" className="avatar" style={{ width: 40, height: 40, flexShrink: 0 }} />
              <div className="grow">
                <div className="row between"><span className="semi small">{rv.raterName}</span><span className="tiny muted">{rv.date}</span></div>
                <div className="row gap-8 align-center">
                  <StarRow value={rv.rating} size={12} />
                  {rv.isVerifiedBooking && (
                    <span className="tiny semi row gap-2" style={{ color: "var(--green-600)", alignItems: "center" }}>
                      <BadgeCheck size={11} /> {t("verified_booking")}
                    </span>
                  )}
                </div>
                <p className="small" style={{ marginTop: 6, lineHeight: 1.55 }}>{rv.comment}</p>
                {rv.hiddenAt && <UnderReviewNotice kind="item" />}
                {rv.ownerReply && (
                  <div className="card card-condensed" style={{ marginTop: 10, background: "var(--ink-50)", border: "none" }}>
                    <div className="tiny semi" style={{ color: "var(--green-700)" }}>{p.displayName} (Provider reply)</div>
                    <p className="small" style={{ marginTop: 2, lineHeight: 1.45 }}>{rv.ownerReply}</p>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      );
    }

    return (
      <div id="prov-panel-about" role="tabpanel" aria-labelledby="prov-tab-about" className="pf-tab-panel page-pad col gap-16" style={{ paddingTop: 14 }}>
        {p.bio && <p className="small" style={{ lineHeight: 1.7, color: "var(--ink-700)", margin: 0 }}>{p.bio}</p>}

        {(() => {
          const responseHrs = parseInt(p.responseTime ?? "99");
          const badges: { label: string; emoji: string }[] = [
            ...(p.isVerified ? [{ label: t("verified_badge"), emoji: "✓" }] : []),
            ...(p.ratingAvg >= PROVIDER_BADGE_THRESHOLDS.topRatedMinRating && p.ratingCount >= PROVIDER_BADGE_THRESHOLDS.topRatedMinReviews ? [{ label: t("top_rated_badge"), emoji: "⭐" }] : []),
            ...(!isNaN(responseHrs) && responseHrs <= PROVIDER_BADGE_THRESHOLDS.fastResponderMaxHrs ? [{ label: t("fast_responder_badge"), emoji: "⚡" }] : []),
            ...(p.jobsDone >= PROVIDER_BADGE_THRESHOLDS.jobsMilestone ? [{ label: tf("jobs_milestone_badge", { n: PROVIDER_BADGE_THRESHOLDS.jobsMilestone }), emoji: "💼" }] : []),
            ...(p.isNew ? [{ label: t("new_provider_badge"), emoji: "🌟" }] : []),
          ];
          if (badges.length === 0) return null;
          return (
            <div>
              <div className="semi small" style={{ marginBottom: 8 }}>{t("badges_label")}</div>
              <div className="row wrap gap-8">
                {badges.map((b) => (
                  <span key={b.label} className="badge badge-purple" style={{ padding: "7px 12px" }}>
                    {b.emoji} {b.label}
                  </span>
                ))}
              </div>
            </div>
          );
        })()}

        {(() => {
          const skills = Array.isArray(p.skills) ? p.skills : [];
          return skills.length > 0 ? (
            <div>
              <div className="semi small" style={{ marginBottom: 8 }}>{t("services_skills_label")}</div>
              <div className="row wrap gap-8">
                {skills.map((s) => (
                  <span key={s} className="row gap-6 badge badge-green" style={{ padding: "7px 12px" }}>
                    <CheckCircle2 size={13} /> {s}
                  </span>
                ))}
              </div>
            </div>
          ) : null;
        })()}

        {catalogOn && (p.catalog ?? []).length > 0 && (
          <div>
            <div className="semi small" style={{ marginBottom: 8 }}>{bizThemeKey === "generic" ? "Catalog" : bizTheme.catalogNoun}</div>
            {bizTheme.catalogRenderMode === "grid" ? (
              <BizCatalogGrid
                catalog={p.catalog ?? []}
                cart={{}}
                add={() => {}}
                isOwner={isOwner}
                // Providers book per item and have no cart, so never show the cart stepper (its ADD did nothing).
                bizTheme={{ ...bizTheme, showCartStepper: false }}
                bookingsOn={bookingsOn}
                onOpenPhoto={(item) => setViewingPhotos({ photos: [{ url: item.image, caption: item.name }], startIndex: 0 })}
                onBook={(item) => { setBookItem({ id: item.id, name: item.name, price: item.salePrice ?? item.price }); setScheduling(true); }}
              />
            ) : (
              <div className="col gap-8">
                {(p.catalog ?? []).map((item) => (
                  <div key={item.id} className="card row gap-12" style={{ padding: 12 }}>
                    <div className="grow">
                      <div className="row gap-6">
                        {item.isFood && item.isVeg != null && <VegDot veg={item.isVeg} />}
                        <span className="semi small">{item.name}</span>
                        {item.bestSeller && <span className="badge badge-amber">⭐</span>}
                      </div>
                      {item.description && <div className="tiny muted">{item.description}</div>}
                    </div>
                    <div className="bold small" style={{ color: accent }}>{inr(item.salePrice ?? item.price)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {endorseList.length > 0 && (
          <div>
            <div className="semi small" style={{ marginBottom: 8 }}>{t("endorsed_by_neighbors")}</div>
            <div className="row wrap gap-8">
              {endorseList.map((e) => {
                const key = `${p.id}:${e.skill}`;
                const isOn = endorsed.includes(key);
                const count = e.count + (isOn && !e.endorsed ? 1 : 0) - (!isOn && e.endorsed ? 1 : 0);
                return (
                  <div key={e.skill} className={`endorse-chip${isOn ? " on" : ""}`}>
                    <span className="endorse-chip-name">{e.skill}</span>
                    {count > 0 && <span className="endorse-chip-count">{count}</span>}
                    {!isOwner && (
                      <button
                        type="button"
                        className="endorse-chip-btn"
                        aria-pressed={isOn}
                        aria-label={`${isOn ? t("endorsed") : t("endorse")}: ${e.skill}`}
                        onClick={() => toggleEndorse(p.id, e.skill)}
                      >
                        <ThumbsUp size={14} weight={isOn ? "fill" : "regular"} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {p.isOpenNow === false && (
          <div className="card card-condensed" style={{ background: "var(--red-50)", border: "1px solid var(--red-100)" }}>
            <div className="row gap-8 center-v">
              <Clock size={16} color="var(--red-600)" />
              <div>
                <div className="bold tiny" style={{ color: "var(--red-700)" }}>{t("not_accepting_appointments")}</div>
                <div className="tiny" style={{ color: "var(--red-700)", marginTop: 1 }}>
                  {t("provider_paused_bookings")}
                </div>
              </div>
            </div>
          </div>
        )}
        {!evalRes.isOpenNow && p.isOpenNow !== false && (
          <div className="card card-condensed" style={{ background: "var(--amber-100)", border: "1px solid var(--amber-100)" }}>
            <div className="row gap-8 center-v">
              <Clock size={16} color="var(--amber-700)" />
              <div>
                <div className="bold tiny" style={{ color: "var(--amber-700)" }}>{t("provider_offline")}</div>
                <div className="tiny" style={{ color: "var(--amber-700)", marginTop: 1 }}>
                  {tf("provider_offline_desc", { status: evalRes.statusText })}
                </div>
              </div>
            </div>
          </div>
        )}

        <div data-sf-scroll="prov-map" className="card">
          <div className="row gap-10 small center-v">
            <Clock size={16} color="var(--green-500)" style={{ flexShrink: 0 }} />
            <div>
              <div className="tiny semi muted" style={{ fontSize: 11, color: "var(--ink-600)" }}>{t("working_availability_timing")}</div>
              <div className="semi" style={{ color: "var(--ink-900)" }}>{p.availabilityNote ? formatHoursForDisplay(p.availabilityNote) : t("available_on_request")}</div>
            </div>
          </div>
          <div className="divider" />
          <div className="row gap-10 small">
            <MapPin size={16} color="var(--green-500)" />
            <span>{locationLine}</span>
          </div>
          <div style={{ marginTop: 10 }}>
            <MiniMap
              lat={p.lat}
              lng={p.lng}
              pinColor="var(--green-500)"
              height={150}
              readOnly={preview || (p.locationPublic === false && (!isOwner || preview))}
              onDirections={isOwner || p.locationPublic === false ? undefined : () => track(EVENTS.SELLER_CONTACTED, { contact_method: "directions" }, { type: "provider", id: p.id })}
            />
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className={screenClass}
      style={{ position: "relative", paddingTop: 0, paddingLeft: 0, paddingRight: 0 }}
      data-sf-persona="provider"
      data-biz-theme={bizThemeKey === "generic" ? undefined : bizThemeKey}
    >
      {/* Mobile Provider Showcase */}
      <div className={footer ? "mobile-only pf-mobile-shell" : "mobile-only pf-mobile-shell pf-mobile-shell--no-nav"}>
        <StorefrontTopBar {...topBarProps} />

        <div
          className="screen-scroll"
          style={{ paddingBottom: ownerView ? 24 : "calc(104px + var(--safe-area-bottom))" }}
        >
          <ProviderHeaderCard {...headerProps} />

          {postsOn && <ProfileHighlights
            highlights={highlights}
            canCreate={isOwner && !preview}
            onCreate={openProviderStoryComposer}
            emptyHint={t("prov_highlights_hint")}
            onSelect={(idx) => {
              if (preview) {
                setViewingPhotos({
                  photos: highlights.map((s) => ({ url: s.image, caption: s.caption })),
                  startIndex: idx,
                });
              } else {
                setStoryViewer({ stories: highlights, index: idx });
              }
            }}
          />}

          {showVisitorActions && bookingsOn && (
            <div className="page-pad" style={{ paddingTop: 8, paddingBottom: 4 }}>
              <RegularVisitOffer
                targetType="PROVIDER"
                targetId={p.id}
                targetName={p.displayName}
                services={catalogOn ? (p.catalog ?? []).map((item) => ({ id: item.id, name: item.name })) : []}
                disabled={preview}
              />
            </div>
          )}
          <div data-sf-scroll="provider-sections">
            <ProfileTabs
              activeTab={activeTab}
              onChange={setTab}
              tabs={tabItems}
              panelPrefix="prov"
            />
          </div>

          {renderTabBody()}

          {!isOwner && (
            <div className="page-pad" style={{ paddingTop: 8 }}>
              <button type="button" className="row gap-6 tiny muted center" style={{ width: "100%", padding: 10 }} onClick={() => setReport(true)}>
                <Flag size={13} /> {t("report_provider")}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Desktop 2-Column Provider Showcase */}
      <div className="desktop-only pf-desktop-wrap" style={{ paddingBottom: ownerView ? 24 : 96 }}>
        <StorefrontTopBar isDesktop {...topBarProps} />

        <div className="pf-desktop-grid">
          <div className="pf-desktop-left">
            <ProviderHeaderCard isDesktop {...headerProps} />
          </div>

          <div className="pf-desktop-right">
            {postsOn && <ProfileHighlights
              isDesktop
              highlights={highlights}
              canCreate={isOwner && !preview}
              onCreate={openProviderStoryComposer}
              emptyHint={t("prov_highlights_hint")}
              onSelect={(idx) => {
                if (preview) {
                  setViewingPhotos({
                    photos: highlights.map((s) => ({ url: s.image, caption: s.caption })),
                    startIndex: idx,
                  });
                } else {
                  setStoryViewer({ stories: highlights, index: idx });
                }
              }}
            />}

            {showVisitorActions && bookingsOn && (
              <div className="page-pad" style={{ paddingTop: 8, paddingBottom: 4 }}>
                <RegularVisitOffer
                  targetType="PROVIDER"
                  targetId={p.id}
                  targetName={p.displayName}
                  services={catalogOn ? (p.catalog ?? []).map((item) => ({ id: item.id, name: item.name })) : []}
                  disabled={preview}
                />
              </div>
            )}
            <div className="card pf-desktop-showcase">
              <div data-sf-scroll="provider-sections">
                <ProfileTabs
                  isDesktop
                  activeTab={activeTab}
                  onChange={setTab}
                  tabs={tabItems}
                  panelPrefix="prov"
                />
              </div>
              {renderTabBody()}
            </div>

            {!isOwner && (
              <button type="button" className="row gap-6 tiny muted center" style={{ padding: 6 }} onClick={() => setReport(true)}>
                <Flag size={13} /> {t("report_provider")}
              </button>
            )}
          </div>
        </div>
      </div>

      {footer}

      {/* Clean single-CTA sticky bottom bar (hidden inside owner manage hub so ProviderManageNav has the floor) */}
      {!ownerView && (
        <div className="action-bar">
          <div className="row gap-10 center-v">
            {catalogOn && p.startingPrice > 0 && (
              <div className="col" style={{ gap: 0, flexShrink: 0 }}>
                <span className="tiny muted">{t("starting_label")}</span>
                <span className="bold tabular-nums" style={{ fontSize: 18, color: "var(--green-600)" }}>{inr(p.startingPrice)}</span>
              </div>
            )}

            {!showVisitorActions ? (
              <button
                type="button"
                className="btn btn-green grow"
                onClick={() => nav(`${manageBase}/jobs`)}
              >
                <Clock size={17} /> {t("view_jobs_appointments")}
              </button>
            ) : !bookingsOn ? null : p.isOpenNow === false ? (
              <button type="button" className="btn grow" style={{ background: "var(--ink-50)", color: "var(--ink-400)" }} disabled>
                <Clock size={17} /> {bizTheme.bookingClosedLabel}
              </button>
            ) : bizThemeKey === "generic" ? (
              <button
                type="button"
                className={`btn grow ${evalRes.isOpenNow ? "btn-green" : "btn-purple"}`}
                disabled={preview}
                onClick={() => setScheduling(true)}
              >
                {evalRes.isOpenNow ? <><Zap size={17} /> {t("book_now")}</> : <><Clock size={17} /> {t("schedule_appointment")}</>}
              </button>
            ) : (
              <button
                type="button"
                className="btn grow"
                style={{ background: accentSoft, color: accent }}
                disabled={preview}
                onClick={() => setScheduling(true)}
              >
                <Clock size={17} /> {bizTheme.primaryCtaLabel}
              </button>
            )}
          </div>
        </div>
      )}

      {!isOwner && (
        <StorefrontMoreSheet
          isOpen={moreOpen}
          onClose={() => setMoreOpen(false)}
          title={displayName}
          onShare={() => setShare(true)}
          onAddToList={() => setAddList(true)}
          reportLabel={t("report_provider")}
          onReport={() => setReport(true)}
        />
      )}

      {payingApt && (
        <PaymentSheet
          appointment={payingApt}
          businessUpiId={p.upiId ?? null}
          businessName={p.displayName}
          onPaid={refetchMyAppointments}
          onClose={() => setPayingApt(null)}
        />
      )}

      {storyViewer && storyViewer.stories.length > 0 && (
        <StoryViewer stories={storyViewer.stories} startIndex={storyViewer.index} onChanged={refetchStories} onClose={() => setStoryViewer(null)} />
      )}
      {viewingPhotos && (
        <PhotoViewer photos={viewingPhotos.photos} startIndex={viewingPhotos.startIndex} onClose={() => setViewingPhotos(null)} />
      )}
      {report && <ReportSheet targetType="PROVIDER" targetId={p.id} name={p.displayName} onClose={() => setReport(false)} />}
      {share && (
        <ShareCard
          subjects={{
            kind: "provider",
            id: p.id,
            viewerManages: ownedProviderId === p.id,
            title: displayName,
            subtitle: `${p.categoryName}${catalogOn && p.startingPrice > 0 ? ` • from ${inr(p.startingPrice)}` : ""}`,
            image: portfolio[0]?.url ?? p.avatar,
            meta: [p.ratingCount > 0 ? `⭐ ${p.ratingAvg}` : "", p.jobsDone > 0 ? `${p.jobsDone} jobs` : ""].filter(Boolean).join(" • ") || t("new_provider_badge"),
          }}
          onClose={() => setShare(false)}
        />
      )}
      {addList && <AddToListSheet type="PROVIDER" id={p.id} onClose={() => setAddList(false)} />}
      {reviewing && (
        <ReviewSheet
          targetName={p.displayName}
          initialRating={myReview?.rating ?? 0}
          initialComment={myReview?.comment ?? ""}
          onSubmit={async (rating, comment) => {
            await providerService.addReview(p.id, rating, comment);
            refetch();
            refetchReviews();
            refetchMyReview();
          }}
          onClose={() => setReviewing(false)}
        />
      )}
      {scheduling && (
        <AppointmentSheet
          targetId={p.id}
          targetName={p.displayName}
          targetType="PROVIDER"
          availabilityNote={p.availabilityNote}
          availableNow={evalRes.isOpenNow}
          packages={(p.catalog ?? [])
            .filter((item) => item.stockStatus !== "OUT_OF_STOCK")
            .map((item) => ({ id: item.id, name: item.name, price: item.salePrice ?? item.price }))}
          paymentTiming={canStartSellerWork(p, "payments") ? p.paymentTiming : undefined}
          payeeUpiId={canStartSellerWork(p, "payments") ? p.upiId : undefined}
          depositPercent={(p as any).depositPercent}
          outOfRange={outOfRange}
          vocabulary={bizTheme.vocabulary}
          targetPackageKey={bizThemeKey}
          initialPackage={bookItem}
          onBooked={() => {
            refetch();
            refetchMyAppointments();
          }}
          onClose={() => { setScheduling(false); setBookItem(null); }}
        />
      )}
    </div>
  );
}
