import { lazy, Suspense, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { isAgreementClosed } from "@/lib/machines/agreement";
import { useNavigate } from "react-router-dom";
import { Search, Bell, ChevronDown, ChevronRight, X, QrCode, MessageSquare, Package } from "@/components/Icons";
import { ActionIconBadge } from "@/components/ActionIconBadge";
import { useApp } from "@/store";
import { hasNoLocation } from "@/lib/locationPrompt";
import { catalogService, requestService, appointmentService, businessService, locationService, discoveryService, bulkService, pgService } from "@/services";
import { useQuery, useQueryWithRealtime } from "@/hooks/useApi";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { BusinessCardSmall, ProviderCardSmall } from "@/components/cards";
import { useAmbientTheme } from "@/features/ambient/useAmbientTheme";
import AmbientSky from "@/features/ambient/AmbientSky";
import { greetingName } from "@/lib/publicName";
import { buildParentMap, rankByInterests } from "@/lib/interestRank";
import { getRecentlyViewed } from "@/lib/recentlyViewed";
import { mostUrgentPledge, needsDeposit } from "@/lib/bulkFeed";
import LocationPickerSheet from "@/components/LocationPickerSheet";
import { getLocationPrecisionState, type PrecisionState } from "@/lib/mapLocate";
import BrandHome from "@/components/BrandHome";
import BrandLockup from "@/components/BrandLockup";
import MyPeopleToggle from "@/features/live-share/MyPeopleToggle";
import { SafeImg, PullToRefreshIndicator } from "@/components/common";
import { inr } from "@/lib/format";
import { Skeleton } from "@/components/states";
import { Sun, Cloud, CloudRain, CloudSnow, CloudLightning, CloudFog } from "@phosphor-icons/react";
import { useI18n } from "@/lib/i18n";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import GuestRadiusNotice from "@/components/GuestRadiusNotice";
import { QueuePaymentSheet } from "@/components/QueuePaymentSheet";
import { isQueuePayable } from "@/lib/queueMath";
import AnimatedNumber from "@/components/AnimatedNumber";
import { LiveOrderEta, LiveOrderHeadline } from "@/components/delivery/LiveOrderBits";
import { isLiveOrder, isOrderActivity, myDealsOrderUrl } from "@/lib/orderLists";
import { DELIVERY_AGENT_ENABLED } from "@/lib/features";
import type { MyQueueEntry } from "@/types";
import { useEngagementSummary } from "@/hooks/useEngagementSummary";
import { needsPgData } from "@/lib/optInSurfaces";
import { useViewerRadius } from "@/hooks/useViewerRadius";

// Wraps the html5-qrcode camera library (~340kB) — deferred so it's only
// fetched when the user actually opens the scanner, not on every Home visit.
const QrScannerSheet = lazy(() => import("@/components/QrScannerSheet"));

// Friendly day word for an upcoming time — "Today" / "Tomorrow" / weekday /
// short date. Keeps the "Your day" cards scannable without a full timestamp.
function apptDayLabel(iso: string): string {
  const d = new Date(iso);
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const diff = Math.floor((d.getTime() - startOfToday.getTime()) / 86400000);
  if (diff <= 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff < 7) return d.toLocaleDateString([], { weekday: "long" });
  return d.toLocaleDateString([], { day: "numeric", month: "short" });
}

type TodayItem = {
  key: string;
  accent: string;
  icon: string;
  kicker: string;
  live?: boolean;
  title: string;
  stat: ReactNode;
  sub?: ReactNode;
  onClick: () => void;
  /** Set only for a CALLED/SERVED queue token that's still unpaid — lets the
   *  card open payment inline instead of navigating away to /queues. */
  queueToken?: MyQueueEntry;
};

function renderWeatherIcon(code: number) {
  const size = 15;
  if (code === 0) return <Sun size={size} weight="fill" />;
  if (code >= 1 && code <= 3) return <Cloud size={size} weight="fill" />;
  if (code === 45 || code === 48) return <CloudFog size={size} weight="fill" />;
  if (code >= 51 && code <= 57) return <CloudRain size={size} weight="fill" />;
  if (code >= 61 && code <= 67) return <CloudRain size={size} weight="fill" />;
  if (code >= 71 && code <= 77) return <CloudSnow size={size} weight="fill" />;
  if (code >= 80 && code <= 82) return <CloudRain size={size} weight="fill" />;
  if (code >= 85 && code <= 86) return <CloudSnow size={size} weight="fill" />;
  if (code >= 95 && code <= 99) return <CloudLightning size={size} weight="fill" />;
  return <Sun size={size} weight="fill" />;
}

function getWeatherText(code: number): string {
  if (code === 0) return "Sunny";
  if (code >= 1 && code <= 3) return "Partly Cloudy";
  if (code === 45 || code === 48) return "Foggy";
  if (code >= 51 && code <= 57) return "Drizzle";
  if (code >= 61 && code <= 67) return "Rainy";
  if (code >= 71 && code <= 77) return "Snowy";
  if (code >= 80 && code <= 82) return "Rain Showers";
  if (code >= 85 && code <= 86) return "Snow Showers";
  if (code >= 95 && code <= 99) return "Thunderstorm";
  return "Clear";
}

function AmbientBanner({
  banner,
  accent,
  onDismiss,
}: {
  banner: string;
  accent: string;
  onDismiss: () => void;
}) {
  return (
    <div
      style={{
        background: accent + "18",
        borderBottom: `1px solid ${accent}30`,
        padding: "4px 8px 4px 16px",
        display: "flex",
        alignItems: "center",
        gap: 8,
        width: "100%",
      }}
    >
      <span className="tiny grow" style={{ color: accent, fontWeight: 500, lineHeight: 1.4 }}>
        {banner}
      </span>
      <button
        type="button"
        className="icon-btn-sm"
        onClick={onDismiss}
        aria-label="Dismiss banner"
        style={{
          color: accent,
          opacity: 0.8,
          flexShrink: 0,
          minWidth: 44,
          minHeight: 44,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          background: "none",
          border: "none",
          cursor: "pointer",
        }}
      >
        <X size={16} />
      </button>
    </div>
  );
}

function TodayRail({
  todayItems,
  hasActiveQueues,
  onOpenQueues,
  title,
  myQueuesText,
  isDesktop = false,
}: {
  todayItems: TodayItem[];
  hasActiveQueues: boolean;
  onOpenQueues: () => void;
  title: string;
  myQueuesText: string;
  isDesktop?: boolean;
}) {
  if (todayItems.length === 0) return null;

  return (
    <div style={isDesktop ? undefined : { paddingTop: 14 }}>
      <div className={`row between ${isDesktop ? "" : "page-pad"}`} style={{ marginBottom: isDesktop ? 12 : 0, paddingBottom: 0, paddingTop: 0 }}>
        <span className="semi" style={{ fontSize: 15 }}>{title}</span>
        {hasActiveQueues && (
          <button className="see-all" style={isDesktop ? { border: "none", background: "none", cursor: "pointer" } : undefined} onClick={onOpenQueues}>
            {myQueuesText}
          </button>
        )}
      </div>
      <div className="hscroll today-rail" style={{ padding: isDesktop ? 0 : undefined, scrollPaddingInline: isDesktop ? 0 : undefined, paddingTop: isDesktop ? undefined : 10 }}>
        {todayItems.map((t, idx) => (
          <button
            key={t.key}
            className="today-card fade-up"
            style={{ "--today-accent": t.accent, animationDelay: `${idx * 35}ms`, cursor: "pointer" } as CSSProperties}
            onClick={t.onClick}
          >
            <div className="today-card-head">
              <span className="today-card-icon">{t.icon}</span>
              <span className="today-card-kicker grow">{t.kicker}</span>
              {t.live && <span className="today-live">LIVE</span>}
            </div>
            <div>
              <div className="today-card-title">{t.title}</div>
              <div className="today-card-stat" style={{ marginTop: 6 }}>{t.stat}</div>
              {t.sub && <div className="today-card-sub" style={{ marginTop: 2 }}>{t.sub}</div>}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

function LaunchHero({
  onAsk,
  title,
  desc,
  isDesktop = false,
}: {
  onAsk: () => void;
  title: string;
  desc: string;
  isDesktop?: boolean;
}) {
  const content = (
    <button
      className="launch-hero fade-up"
      onClick={onAsk}
      style={{
        width: "100%",
        border: "1px solid rgba(139, 92, 246, 0.2)",
        boxShadow: "0 8px 24px rgba(139, 92, 246, 0.15)",
        cursor: "pointer",
        transition: "transform 0.2s ease, box-shadow 0.2s ease",
        borderRadius: 18,
      }}
    >
      <span className="launch-hero-icon" style={{ fontSize: 24 }}>📋</span>
      <div className="grow" style={{ textAlign: "left" }}>
        <div style={{ fontSize: isDesktop ? 18 : 17, fontWeight: 800, letterSpacing: "-0.01em" }}>{title}</div>
        <div style={{ fontSize: 13.5, opacity: 0.92, marginTop: 2 }}>{desc}</div>
      </div>
      <ChevronRight size={22} style={{ opacity: 0.9, flexShrink: 0 }} />
    </button>
  );

  if (isDesktop) return content;
  return <div className="page-pad" style={{ paddingTop: 16, paddingBottom: 0 }}>{content}</div>;
}

function LaunchTilesGrid({
  tiles,
  isDesktop = false,
}: {
  tiles: { emoji: string; label: string; sub: string; tint: string; color: string; onClick: () => void; badge?: number }[];
  isDesktop?: boolean;
}) {
  const content = (
    <div className="launch-grid">
      {tiles.map((t, idx) => (
        <button
          key={t.label}
          className="launch-tile fade-up"
          onClick={t.onClick}
          style={{
            border: isDesktop ? "1px solid rgba(0, 0, 0, 0.04)" : undefined,
            boxShadow: isDesktop ? "0 4px 14px rgba(0, 0, 0, 0.05)" : undefined,
            borderRadius: 16,
            cursor: "pointer",
            animationDelay: `${idx * 35}ms`,
          }}
        >
          {t.badge ? <span className="count-badge launch-tile-badge">{t.badge > 9 ? "9+" : t.badge}</span> : null}
          <span className="launch-tile-icon" style={{ background: t.tint, color: t.color, borderRadius: 12 }}>{t.emoji}</span>
          <div style={{ textAlign: "left" }}>
            <div className="launch-tile-label">{t.label}</div>
            <div className="launch-tile-sub">{t.sub}</div>
          </div>
        </button>
      ))}
    </div>
  );

  if (isDesktop) return content;
  return <div className="page-pad" style={{ paddingTop: 12, paddingBottom: 0 }}>{content}</div>;
}

function RecentlyViewedRail({
  items,
  title,
  onNavigate,
  isDesktop = false,
}: {
  items: { type: string; id: string; name: string; image?: string }[];
  title: string;
  onNavigate: (path: string) => void;
  isDesktop?: boolean;
}) {
  if (items.length === 0) return null;

  return (
    <div className={isDesktop ? "card" : "page-pad"} style={isDesktop ? { padding: 20 } : { paddingTop: 16, paddingBottom: 0 }}>
      <span className="semi" style={{ fontSize: 15, display: "block", marginBottom: isDesktop ? 14 : 10 }}>{title}</span>
      <div className="hscroll" style={{ padding: isDesktop ? 0 : undefined, scrollPaddingInline: isDesktop ? 0 : undefined }}>
        {items.map((r) => (
          <button
            key={`${r.type}:${r.id}`}
            className="col center"
            style={{ gap: 6, width: 72, flexShrink: 0, background: "none", border: "none", cursor: "pointer" }}
            onClick={() => onNavigate(r.type === "business" ? `/business/${r.id}` : `/provider/${r.id}`)}
          >
            <SafeImg src={r.image} variant={r.type === "provider" ? "avatar" : "photo"} style={{ width: 56, height: 56, borderRadius: r.type === "provider" ? "50%" : 12, objectFit: "cover" }} />
            <span className="tiny semi ellipsis" style={{ maxWidth: 68, textAlign: "center" }}>{r.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function EmptyStreetCard({
  hasAnyBusiness,
  onListSpot,
  onPostRequest,
  title,
  desc,
  listSpotText,
  postRequestText,
  isDesktop = false,
}: {
  hasAnyBusiness: boolean;
  onListSpot: () => void;
  onPostRequest: () => void;
  title: string;
  desc: string;
  listSpotText: string;
  postRequestText: string;
  isDesktop?: boolean;
}) {
  return (
    <div
      className="card col center"
      style={{
        padding: isDesktop ? 40 : 36,
        gap: 12,
        textAlign: "center",
        background: "linear-gradient(135deg, var(--brand-50), var(--surface))",
        margin: isDesktop ? 0 : undefined,
      }}
    >
      <span style={{ fontSize: 48 }}>🏘️</span>
      <div className="bold" style={{ fontSize: 18 }}>{title}</div>
      <p className="small muted" style={{ maxWidth: 320, lineHeight: 1.5 }}>{desc}</p>
      <div className="row gap-10" style={{ marginTop: 4 }}>
        {!hasAnyBusiness && (
          <button className="btn btn-primary btn-sm" onClick={onListSpot}>{listSpotText}</button>
        )}
        <button className="btn btn-ghost btn-sm" onClick={onPostRequest}>{postRequestText}</button>
      </div>
    </div>
  );
}

export default function Home() {
  const nav = useNavigate();
  const { t, tf } = useI18n();
  const { area: rawArea, chatUnread, notifUnread, user, manageableBusinessIds, offerNotificationPermission } = useApp();
  // One business per owner is a hard DB constraint — don't invite someone who
  // already manages a business (owned or delegated) to list a brand-new one.
  const hasAnyBusiness = manageableBusinessIds.length > 0;
  const requireAuth = useRequireAuth();
  // #5 — this fell back to `t("neighborhood_placeholder")`, which is the
  // example text for an input box ("e.g. Amanora Park Town, Pune"). Rendered in
  // the header where the user's own neighbourhood goes, it reads as a real
  // answer that happens to be wrong — users in Bangalore saw "Pune". The
  // fallback is now an invitation to set it, and the control that sets it is
  // the thing it's already attached to.
  const noLocation = hasNoLocation(user.lat, user.lng);
  const area = rawArea || t("set_your_area");
  const { radiusKm } = useViewerRadius();

  const theme = useAmbientTheme(user.lat, user.lng, "customer");
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [scanner, setScanner] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [locationPrecision, setLocationPrecision] = useState<PrecisionState>();
  useEffect(() => {
    let active = true;
    const refresh = () => { void getLocationPrecisionState().then((value) => { if (active) setLocationPrecision(value); }); };
    refresh();
    window.addEventListener("focus", refresh);
    return () => { active = false; window.removeEventListener("focus", refresh); };
  }, [locationOpen, user.lat, user.lng]);
  const [payingQueueToken, setPayingQueueToken] = useState<MyQueueEntry | null>(null);
  const [recentlyViewed] = useState(getRecentlyViewed);

  // Category taxonomy — fetched for the quick-filter browse strip below
  // AND as an "is this marketplace empty" signal for the getting-started CTA.
  const { data: categories, error: categoriesError, refetch: refetchCategories } = useQuery(() => catalogService.getCategories(), [], "categories");
  const { data: agreementsList, refetch: refetchAgreements } = useQuery(() => requestService.agreements(), [], `home:agreements:${user.id}`);
  // Real, always-populated discovery content — the dashboard shouldn't rely
  // solely on conditional "you have an active X" cards to feel complete.
  const { data: nearbyBizPage, loading: nearbyBizLoading, refetch: refetchNearbyBiz } = useQuery(
    () => discoveryService.businesses({ lat: user.lat || undefined, lng: user.lng || undefined, radius: radiusKm, sort: "nearby" }),
    [user.lat, user.lng, radiusKm],
    `home:nearby-biz:${user.id}:${radiusKm}`
  );
  const { data: nearbyProvPage, loading: nearbyProvLoading, refetch: refetchNearbyProv } = useQuery(
    () => discoveryService.providers({ lat: user.lat || undefined, lng: user.lng || undefined, radius: radiusKm, sort: "nearby" }),
    [user.lat, user.lng, radiusKm],
    `home:nearby-prov:${user.id}:${radiusKm}`
  );
  const { data: myAppointments, refetch: refetchAppointments } = useQuery(() => appointmentService.listForCustomer(user.id), [user.id], `home:appointments:${user.id}`);
  // A guest has no tokens or grants, so no channel at all (unfiltered, it heard every change in the table).
  const { data: myQueuesData, refetch: refetchQueues } = useQueryWithRealtime(() => businessService.myQueues(), user.id ? "queue_tokens" : null, [user.id], user.id ? `customer_user_id=eq.${user.id}` : undefined, `home:queues:${user.id}`);
  const { data: myBulkPledges, refetch: refetchBulkPledges } = useQuery(() => bulkService.myPledgedDeals(user.lat || 0, user.lng || 0), [user.id, user.lat, user.lng], `home:bulk-pledges:${user.id}`);
  const { data: pendingLocReqs, refetch: refetchPendingLoc } = useQueryWithRealtime(() => locationService.pendingForMe(), user.id ? "location_share_grants" : null, [user.id], user.id ? `owner_user_id=eq.${user.id}` : undefined, `home:pending-loc:${user.id}`);
  // PG stay data is fetched only for residents / invitees (one summary call decides; unknown → fetch).
  const { summary: engagement, loading: engagementLoading } = useEngagementSummary(user.id);
  const wantPg = Boolean(user.id) && !engagementLoading && needsPgData(engagement);
  const { data: myPgStays, refetch: refetchPgStays } = useQuery(
    () => (wantPg ? pgService.myStays() : Promise.resolve([])),
    [user.id, wantPg],
    wantPg ? `home:pg-stays:${user.id}` : undefined,
  );
  const { data: myPgInvites, refetch: refetchPgInvites } = useQuery(
    () => (wantPg ? pgService.myPendingInvites() : Promise.resolve([])),
    [user.id, wantPg],
    wantPg ? `home:pg-invites:${user.id}` : undefined,
  );
  const primaryPgStay = (myPgStays ?? [])[0];
  const { data: primaryPgDues, refetch: refetchPgDues } = useQuery(
    () => (primaryPgStay ? pgService.myDues(primaryPgStay.residentId) : Promise.resolve([])),
    [primaryPgStay?.residentId],
    primaryPgStay ? `pg:my-dues:${primaryPgStay.residentId}` : undefined,
  );

  const handleRefresh = async () => {
    await Promise.allSettled([
      refetchCategories(),
      refetchAgreements(),
      refetchNearbyBiz(),
      refetchNearbyProv(),
      refetchAppointments(),
      refetchQueues(),
      refetchPendingLoc(),
      refetchBulkPledges(),
      ...(user.id ? [refetchPgStays(), refetchPgInvites()] : []),
      ...(primaryPgStay ? [refetchPgDues()] : []),
    ]);
  };

  const { containerRef, pullDistance, refreshing, threshold } = usePullToRefresh<HTMLDivElement>(handleRefresh);

  const agreements = agreementsList ?? [];
  const activeAgreements = agreements.filter((a) => !isAgreementClosed(a.status));
  const activeQueues = (myQueuesData ?? []).filter((q) => q.status === "WAITING" || q.status === "CALLED");
  // Lead with the categories picked during onboarding, then everything else.
  // Ranked BEFORE the slice so an interest match that sits 9th by distance can
  // still reach the rail — ranking after would only reshuffle the 8 nearest
  // and the personalisation would be invisible in a dense area. A partition,
  // never a filter: nothing nearby is hidden, and a user with no interests
  // (everyone who onboarded before this shipped) gets the original order.
  const parentOf = useMemo(() => buildParentMap(categories ?? []), [categories]);
  const nearbyBiz = rankByInterests(nearbyBizPage?.data ?? [], user.interestCategoryIds, parentOf).slice(0, 8);
  const nearbyProv = rankByInterests(nearbyProvPage?.data ?? [], user.interestCategoryIds, parentOf).slice(0, 8);
  // Nothing cached yet for either rail — first paint only (see useQuery's
  // cacheKey). Without this, the "Nearby on your street" section — the main
  // reason to be on this screen — simply didn't render at all while loading,
  // making the whole page look sparse instead of visibly loading.
  const nearbyRailLoading = nearbyBizLoading && nearbyProvLoading && nearbyBiz.length === 0 && nearbyProv.length === 0;

  useEffect(() => {
    if (nearbyRailLoading) return;
    // Let Home become useful first; never stack over an existing sheet.
    const timer = window.setTimeout(() => {
      if (!document.querySelector('.overlay, [role="dialog"]')) void offerNotificationPermission();
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [nearbyRailLoading, offerNotificationPermission, scanner, locationOpen, payingQueueToken]);

  // Home-delivery orders in progress get their own live card ("Your order"), and live store orders
  // belong in My Deals → Store Orders. Appointments counts only scheduled bookings/services.
  const liveDeliveries = DELIVERY_AGENT_ENABLED
    ? (myAppointments ?? []).filter((a) => a.fulfillmentType === "DELIVERY" && isLiveOrder(a))
    : [];
  const liveStoreOrdersCount = (myAppointments ?? []).filter((a) => isOrderActivity(a) && isLiveOrder(a)).length;
  const dealsAndOrdersCount = activeAgreements.length + liveStoreOrdersCount;
  // Upcoming = still-live scheduled bookings/services (excluding store orders, which live in My Deals).
  const upcomingAppointments = (myAppointments ?? [])
    .filter((a) => !isOrderActivity(a) && isLiveOrder(a))
    .sort((a, b) => new Date(a.scheduledForISO).getTime() - new Date(b.scheduledForISO).getTime());
  const upcomingCount = upcomingAppointments.length;
  const nextAppointment = upcomingAppointments[0];

  // "Your day" — every live customer state, consolidated into one glanceable
  // rail (queues → next visit → active deals). Renders nothing when idle, so
  // the dashboard never carries empty banners.
  const todayItems: TodayItem[] = [];
  // A delivery on its way is the most time-sensitive thing in the app, so it leads the rail.
  for (const o of liveDeliveries.slice(0, 2)) {
    todayItems.push({
      key: `o:${o.id}`,
      accent: "var(--delivery-600)",
      icon: "🛵",
      kicker: t("home_your_order"),
      live: true,
      title: o.targetName,
      stat: <LiveOrderHeadline apt={o} />,
      sub: <LiveOrderEta apt={o} />,
      onClick: () => nav(myDealsOrderUrl(o)),
    });
  }
  for (const q of activeQueues) {
    // Called and not yet paid: the single highest-value action right now is
    // paying, not navigating away to find that button on another screen —
    // lift it onto the card itself. Every other state keeps the plain
    // navigate-to-/queues behavior.
    const payableNow = isQueuePayable(q.status) && (q.paymentStatus ?? "UNPAID") === "UNPAID";
    todayItems.push({
      key: `q:${q.tokenId}`,
      accent: "var(--blue-500)",
      icon: "🎟️",
      kicker: t("live_queue"),
      live: true,
      title: q.businessName,
      stat: payableNow ? "Ready to pay" : q.status === "CALLED" ? t("its_your_turn") : <>{t("you_are_number")}<AnimatedNumber value={q.position} /></>,
      sub: payableNow
        ? "Tap to pay now"
        : q.status === "CALLED"
        ? t("head_in_now")
        : q.estWaitMin ? <>~<AnimatedNumber value={q.estWaitMin} />{t("wait_suffix")}</> : q.peopleAhead > 0 ? <><AnimatedNumber value={q.peopleAhead} />{t("ahead_suffix")}</> : t("no_one_ahead"),
      queueToken: payableNow ? q : undefined,
      onClick: payableNow ? () => setPayingQueueToken(q) : () => nav("/queues"),
    });
  }
  if (nextAppointment) {
    todayItems.push({
      key: `a:${nextAppointment.id}`,
      accent: "var(--brand-600)",
      icon: "📅",
      kicker: t("next_visit"),
      title: nextAppointment.targetName,
      stat: `${apptDayLabel(nextAppointment.scheduledForISO)}, ${nextAppointment.timeLabel}`,
      sub: nextAppointment.status === "PENDING" ? t("awaiting_confirmation") : t("confirmed_check"),
      onClick: () => nav("/appointments"),
    });
  }
  if (activeAgreements.length > 0) {
    const deal = activeAgreements[0];
    todayItems.push({
      key: `d:${deal.id}`,
      accent: "var(--green-500)",
      icon: "🤝",
      kicker: activeAgreements.length > 1 ? `${activeAgreements.length} ${t("active_deals")}` : t("active_deal"),
      title: deal.requestTitle || t("your_deal"),
      stat: t("in_progress"),
      sub: t("tap_to_track"),
      onClick: () => nav("/agreements"),
    });
  }
  // One card, not one per pledge — mirrors nextAppointment (a single "what
  // needs attention" summary), not activeQueues (one card per independent
  // live wait). A pledge doesn't carry that kind of per-item live state, so
  // multiple simultaneous cards would be clutter, not signal.
  const urgentPledge = mostUrgentPledge(myBulkPledges ?? []);
  if (urgentPledge) {
    const owing = needsDeposit(urgentPledge);
    todayItems.push({
      key: `bp:${urgentPledge.id}`,
      accent: "var(--orange-500)",
      icon: "📦",
      kicker: t("your_pledge"),
      title: urgentPledge.title,
      stat: owing
        ? tf("pay_deposit_cta", { amount: inr(urgentPledge.depositAmount ?? 0) })
        : urgentPledge.closesAtISO
        ? tf("closes_on_badge", { date: new Date(urgentPledge.closesAtISO).toLocaleDateString() })
        : t("locked_in_short"),
      sub: tf("pledged_n_units", { n: urgentPledge.myPledgeQuantity ?? 0 }) + (urgentPledge.businessName ? ` · ${urgentPledge.businessName}` : ""),
      onClick: () => nav("/community/activity"),
    });
  }
  const firstPgInvite = (myPgInvites ?? [])[0];
  if (firstPgInvite) {
    todayItems.push({
      key: `pg-inv:${firstPgInvite.residentId}`,
      accent: "var(--blue-600)",
      icon: "🏠",
      kicker: t("stay_home_invite_kicker"),
      title: firstPgInvite.businessName,
      stat: tf("stay_home_invite_cta", { room: firstPgInvite.roomLabel }),
      sub: `${inr(firstPgInvite.monthlyRent)}/mo`,
      onClick: () => nav("/my-stay"),
    });
  } else if (primaryPgStay) {
    const unpaid = (primaryPgDues ?? []).filter((d) => d.status === "UNPAID");
    const pending = (primaryPgDues ?? []).filter((d) => d.status === "PENDING_CONFIRM");
    const unpaidTotal = unpaid.reduce((s, d) => s + d.amount, 0);
    todayItems.push({
      key: `pg:${primaryPgStay.residentId}`,
      accent: "var(--blue-600)",
      icon: "🏠",
      kicker: t("stay_home_kicker"),
      title: primaryPgStay.businessName,
      stat: unpaidTotal > 0
        ? tf("stay_home_due", { amount: inr(unpaidTotal) })
        : pending.length > 0
          ? t("stay_home_pending")
          : tf("pg_room_label", { room: primaryPgStay.roomLabel }),
      sub: unpaidTotal > 0 || pending.length > 0
        ? tf("pg_room_label", { room: primaryPgStay.roomLabel })
        : t("stay_home_settled"),
      onClick: () => nav("/my-stay"),
    });
  }

  const showBanner = !!theme.banner && !bannerDismissed;
  // Contact-safe: never greet someone with their raw phone number OR email
  // address. Sign-up seeds `users.name` from the email, so this greeting used
  // to read "Good evening, priya@gmail.com". Falls back to their alias before
  // giving up on a name entirely.
  const greetName = greetingName(user);
  const firstName = greetName === "Neighbor" ? "" : greetName;

  const tiles = [
    { emoji: "🧭", label: t("explore"), sub: t("shops_people"), tint: "var(--brand-100)", color: "var(--blue-500)", onClick: () => nav("/explore") },
    { emoji: "🏘️", label: t("community"), sub: t("street_feed"), tint: "var(--ink-50)", color: "var(--pink-500)", onClick: () => nav("/community-hub"), badge: chatUnread || undefined },
    // Deals/appointments are personal — a guest has none, so these are sign-in
    // prompts rather than tiles that bounce off ProtectedLayout unexplained.
    { emoji: "🤝", label: t("my_deals"), sub: dealsAndOrdersCount > 0 ? `${dealsAndOrdersCount}${t("active_suffix")}` : t("requests"), tint: "var(--green-100)", color: "var(--green-500)", onClick: requireAuth(() => nav("/agreements"), "Sign in to see your deals"), badge: dealsAndOrdersCount || undefined },
    { emoji: "📅", label: t("appointments"), sub: upcomingCount > 0 ? `${upcomingCount}${t("upcoming_suffix")}` : t("your_bookings"), tint: "var(--brand-50)", color: "var(--brand-600)", onClick: requireAuth(() => nav("/appointments"), "Sign in to see your bookings"), badge: upcomingCount || undefined },
  ];

  return (
    // paddingBottom deliberately omitted — it's the one side .with-nav's CSS
    // rule sets (clearance for the fixed bottom-nav bar). The old shorthand
    // `padding: 0` here overrode that too (an inline style always wins over a
    // class for the same property), so Home's last content rendered underneath
    // the nav bar on both web and the Android WebView.
    <div className="screen with-nav home-screen-wrapper" style={{ paddingTop: 0, paddingLeft: 0, paddingRight: 0, maxWidth: "100%", margin: 0 }}>
      
      {/* ==========================================================
          MOBILE-ONLY HOME VIEW (Matches original mobile flow)
         ========================================================== */}
      <div className="mobile-only" style={{ display: "flex", flexDirection: "column", minHeight: "100vh", width: "100%" }}>
        {/* ── Sticky gradient header — the "Living Street Light" sky ── */}
        <div className="living-sky-header" style={{
          background: theme.headerGradient,
          color: "var(--white)",
          padding: "calc(14px + var(--safe-area-top)) 16px 16px",
          position: "sticky",
          top: 0,
          zIndex: 20,
          transition: "background 0.6s ease, background-position 0.6s ease",
          overflow: "hidden",
        }}>
          <AmbientSky dayPart={theme.dayPartKey} effect={theme.seasonEffect} glow={theme.lampGlow} />
          <div style={{ position: "relative", zIndex: 1 }}>
          <div className="row between center-v" style={{ marginBottom: 12 }}>
            <BrandHome color="var(--white)" glow={theme.lampGlow} />
            <div className="row gap-8">
              <button
                className="icon-btn"
                style={{
                  background: "rgba(255, 255, 255, 0.16)",
                  backdropFilter: "blur(8px)",
                  border: "1px solid rgba(255, 255, 255, 0.2)",
                  color: "var(--white)",
                  position: "relative",
                  borderRadius: 12,
                  width: 38,
                  height: 38,
                }}
                onClick={() => nav("/notifications")}
                aria-label="Notifications"
              >
                <Bell size={19} />
                {notifUnread > 0 && (
                  <span style={{
                    position: "absolute", top: 5, right: 5,
                    width: 8, height: 8, background: "var(--accent-500)",
                    borderRadius: "50%", border: "2px solid rgba(0,0,0,0.2)",
                  }} />
                )}
              </button>
              <MyPeopleToggle size={20} />
            </div>
          </div>

          <button type="button" aria-label={`${t("set_your_area")} · ${area}`} aria-expanded={locationOpen}
            className="col" style={{ alignItems: "flex-start", gap: 3, background: "none", border: "none", color: "var(--white)", textAlign: "left", cursor: "pointer", padding: 0 }} onClick={() => setLocationOpen(true)}>
            <span className="tiny" style={{ color: "var(--white)", opacity: 0.9, letterSpacing: 0.4, fontWeight: 600 }}>
              {theme.greeting}{firstName ? `, ${firstName}` : ""}
            </span>
            <span className="row gap-6 center-v bold" style={{ fontSize: 16, color: "var(--white)", background: "rgba(255, 255, 255, 0.16)", backdropFilter: "blur(8px)", padding: "4px 12px", borderRadius: 20, border: "1px solid rgba(255, 255, 255, 0.2)", marginTop: 2 }}>
              <span>📍 {area}</span> <ChevronDown size={15} style={{ opacity: 0.9 }} />
            </span>
            {locationPrecision === "coarse" && <span className="tiny">{t("map_precise_sheet_title")}</span>}
            {/* #8 — skipping location during onboarding leaves the feed
                unranked. That's a fine choice to make, but it was made
                invisible: nothing distinguished "nothing nearby" from "we
                don't know where you are". */}
            {noLocation && (
              <span className="tiny" style={{ color: "var(--white)", opacity: 0.85, fontWeight: 500, marginTop: 3, display: "block" }}>
                {t("location_off_feed_hint")}
              </span>
            )}
            <span className="tiny" style={{ color: "var(--white)", opacity: 0.82, fontWeight: 500, marginTop: 3, display: "block" }}>
              {theme.ambientSubtitle}
            </span>
          </button>

          <div style={{ position: "relative", marginTop: 12 }}>
            <button
              className="row gap-10"
              style={{
                width: "100%",
                background: "rgba(255, 255, 255, 0.96)",
                backdropFilter: "blur(10px)",
                boxShadow: "0 4px 16px rgba(0, 0, 0, 0.12)",
                borderRadius: 16,
                padding: "13px 16px",
                color: "var(--ink-500)",
                border: "1px solid rgba(255, 255, 255, 0.4)",
                textAlign: "left",
                cursor: "pointer",
                transition: "all 0.2s ease"
              }}
              onClick={() => nav("/search")}
            >
              <Search size={18} style={{ color: "var(--brand-700)" }} />
              <span style={{ fontSize: 14.5, fontWeight: 500, color: "var(--ink-600)" }}>{t("search_placeholder")}</span>
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); setScanner(true); }}
              style={{
                position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)",
                background: "var(--brand-50)", border: "none", color: "var(--brand-700)", cursor: "pointer",
                padding: 6, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center"
              }}
              aria-label="Scan QR Code"
            >
              <QrCode size={18} />
            </button>
          </div>
          </div>
        </div>

        {/* ── Ambient banner ── */}
        {showBanner && theme.banner && (
          <AmbientBanner
            banner={theme.banner}
            accent={theme.accent}
            onDismiss={() => setBannerDismissed(true)}
          />
        )}

        {/* ── Location Share Request Alert Banner ── */}
        {pendingLocReqs && pendingLocReqs.length > 0 && (
          <div
            onClick={() => nav("/settings/location")}
            style={{
              background: "linear-gradient(135deg, var(--amber-100), var(--amber-100))",
              borderBottom: "1px solid var(--amber-500)",
              padding: "10px 16px",
              display: "flex",
              alignItems: "center",
              gap: 10,
              cursor: "pointer",
            }}
          >
            <span style={{ fontSize: 16 }}>📍</span>
            <span className="small grow" style={{ color: "var(--amber-700)", fontWeight: 700 }}>
              {pendingLocReqs.length === 1 ? `1 ${t("neighbors_want_location")}` : `${pendingLocReqs.length} ${t("neighbors_want_location_plural")}`}
            </span>
            <span className="tiny semi" style={{ color: "var(--amber-700)", background: "rgba(255,255,255,0.5)", padding: "3px 8px", borderRadius: 12 }}>
              {t("manage")}
            </span>
          </div>
        )}

        <div ref={containerRef} className="screen-scroll" style={{ background: theme.bgGradient, transition: "background 0.6s ease", flex: 1 }}>
          <PullToRefreshIndicator pullDistance={pullDistance} refreshing={refreshing} threshold={threshold} />

          {/* Guests only — names the 1 km limit instead of letting an empty
              street read as "nothing here". No-op when signed in. */}
          <div className="page-pad" style={{ paddingBottom: 0 }}>
            <GuestRadiusNotice />
          </div>


          {/* Prompt banner when neighbourhood/GPS is missing */}
          {noLocation && (
            <div className="page-pad" style={{ paddingBottom: 0, paddingTop: 10 }}>
              <button
                className="card row gap-12 center-v"
                style={{
                  width: "100%",
                  padding: "12px 14px",
                  textAlign: "left",
                  background: "var(--brand-50)",
                  border: "1px solid var(--brand-200)",
                  cursor: "pointer",
                  borderRadius: 14,
                }}
                onClick={() => setLocationOpen(true)}
              >
                <span style={{ fontSize: 20 }}>📍</span>
                <div className="grow">
                  <div className="semi small" style={{ color: "var(--brand-900)" }}>{t("set_neighborhood_title")}</div>
                  <div className="tiny muted">{t("location_off_feed_hint")}</div>
                </div>
                <span className="tiny semi" style={{ color: "var(--brand-700)", background: "var(--brand-100)", padding: "4px 10px", borderRadius: 12, flexShrink: 0 }}>
                  {t("set_location_btn")}
                </span>
              </button>
            </div>
          )}

          {/* ── Your day — consolidated live activity rail ── */}
          <TodayRail
            todayItems={todayItems}
            hasActiveQueues={activeQueues.length > 0}
            onOpenQueues={() => nav("/queues")}
            title={t("your_day")}
            myQueuesText={t("my_queues")}
          />

          {/* Browse Categories */}
          {categoriesError && (
            <div className="page-pad" style={{ paddingTop: 14 }}>
              <button className="row between card" style={{ padding: "12px 14px", width: "100%", textAlign: "left" }} onClick={() => refetchCategories()}>
                <span className="tiny muted">{t("could_not_load_cats")}</span>
                <span className="tiny semi" style={{ color: "var(--brand-700)" }}>{t("retry")}</span>
              </button>
            </div>
          )}
          {(categories ?? []).filter((c) => c.parentId === null && c.slug !== "other").length > 0 && (
            <div style={{ paddingTop: 14 }}>
              <div className="row between page-pad" style={{ paddingBottom: 0, paddingTop: 0 }}>
                <span className="semi" style={{ fontSize: 15 }}>{t("browse")}</span>
                <button className="see-all" onClick={() => nav("/categories")}>{t("all_categories")}</button>
              </div>
              <div className="hscroll" style={{ paddingTop: 8 }}>
                {(categories ?? [])
                  .filter((c) => c.parentId === null && c.slug !== "other")
                  .map((c, idx) => (
                    <button
                      key={c.id}
                      className="col center fade-up"
                      style={{ gap: 6, flexShrink: 0, width: 68, background: "none", border: "none", cursor: "pointer", animationDelay: `${idx * 35}ms` }}
                      onClick={() => nav(`/category/${c.id}`)}
                    >
                      {/* Instagram-highlight style: a round tile with a soft ring in the category colour */}
                      <div style={{
                        width: 60, height: 60, borderRadius: "50%",
                        background: `${c.color}1a`,
                        border: `2px solid ${c.color}40`,
                        display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: 27,
                      }}>
                        {c.icon}
                      </div>
                      <span className="tiny semi" style={{ textAlign: "center", lineHeight: 1.2, color: "var(--ink-700)" }}>
                        {c.name.split(" ")[0]}
                      </span>
                    </button>
                  ))}
              </div>
            </div>
          )}

          {/* Hero "Need something?" */}
          <LaunchHero
            onAsk={requireAuth(() => nav("/ask"), "Sign in to ask your street")}
            title={t("need_something")}
            desc={t("ask_street_desc")}
          />

          {/* 2x2 Launch Grid */}
          <LaunchTilesGrid tiles={tiles} />

          {/* Bulk & group buys — a banner rather than a 5th launch tile, since
              the tile grid is a fixed row of four on desktop. */}
          <div className="page-pad" style={{ paddingTop: 16 }}>
            <button
              className="card row gap-12 center-v"
              style={{ width: "100%", padding: 14, textAlign: "left", background: "var(--brand-50)", border: "1px solid var(--brand-200)" }}
              onClick={() => nav("/community-hub?view=deals")}
            >
              <ActionIconBadge variant="cyan" icon={Package} size="md" />
              <div className="grow">
                <div className="semi small" style={{ color: "var(--ink-900)" }}>Bulk &amp; group buys</div>
                <div className="tiny muted">Pool with neighbours or grab a wholesale deal</div>
              </div>
              <ChevronRight size={18} className="muted" />
            </button>
          </div>

          {/* Nearby on your street — real discovery content, brought to mobile */}
          {nearbyRailLoading ? (
            <div style={{ paddingTop: 16 }}>
              <div className="page-pad"><Skeleton h={15} w={140} mb={0} /></div>
              <div className="hscroll" style={{ paddingTop: 10, gap: 10 }}>
                {[0, 1, 2].map((i) => <Skeleton key={i} h={150} w={150} r={16} mb={0} />)}
              </div>
            </div>
          ) : (nearbyBiz.length > 0 || nearbyProv.length > 0) && (
            <div style={{ paddingTop: 18 }}>
              <div className="row between page-pad center-v" style={{ paddingBottom: 0, paddingTop: 0 }}>
                <div>
                  <span className="semi" style={{ fontSize: 16, fontWeight: 700 }}>{t("nearby_on_street")}</span>
                  <div className="tiny muted" style={{ marginTop: 1, fontSize: 11.5 }}>Hand-picked local shops & service providers</div>
                </div>
                <button className="see-all" onClick={() => nav("/explore")}>{t("explore_all")}</button>
              </div>
              <div className="hscroll" role="region" aria-label={t("nearby_on_street")} tabIndex={0} style={{ paddingTop: 10 }}>
                {nearbyBiz.slice(0, 6).map((b, idx) => <BusinessCardSmall key={b.id} b={b} style={{ animationDelay: `${idx * 35}ms` }} />)}
                {nearbyProv.slice(0, 6).map((p, idx) => <ProviderCardSmall key={p.id} p={p} style={{ animationDelay: `${idx * 35}ms` }} />)}
              </div>
            </div>
          )}

          {/* Empty street CTA */}
          {agreements.length === 0 && (categories ?? []).length === 0 && (
            <div className="page-pad col gap-12" style={{ paddingTop: 20 }}>
              <EmptyStreetCard
                hasAnyBusiness={hasAnyBusiness}
                onListSpot={() => nav("/onboard/business")}
                onPostRequest={requireAuth(() => nav("/ask"), "Sign in to ask your street")}
                title={t("street_getting_started")}
                desc={t("first_to_list_desc")}
                listSpotText={t("list_spot")}
                postRequestText={t("post_request")}
              />
            </div>
          )}

          <div style={{ height: 24 }} />
        </div>
      </div>

      {/* ==========================================================
          DESKTOP DASHBOARD — the mobile "Launchpad" IA, widened.
          Same sections and component vocabulary as the mobile view
          (hero → launch tiles → live banners → discovery), laid out
          in a two-column grid so it reads as the SAME product, not a
          separate console.
         ========================================================== */}
      <div className="desktop-only" style={{ display: "flex", flexDirection: "column", minHeight: "100vh", width: "100%", padding: "24px 32px", boxSizing: "border-box", background: theme.bgGradient }}>

        {/* Header — dark "Living Street Light" sky band so the lamp glow + season
            (rain/snow/petals/haze) are visible on desktop just like mobile. */}
        <header className="living-sky-header" style={{
          position: "relative",
          overflow: "hidden",
          borderRadius: 20,
          padding: "20px 24px",
          marginBottom: 22,
          color: "var(--white)",
          background: theme.headerGradient,
          transition: "background 0.6s ease, background-position 0.6s ease",
        }}>
          <AmbientSky dayPart={theme.dayPartKey} effect={theme.seasonEffect} glow={theme.lampGlow} />
          <div style={{ position: "relative", zIndex: 1, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 20 }}>
          <div>
            <span style={{ color: "var(--white)", display: "inline-flex", marginBottom: 6 }}>
              <BrandLockup glow={theme.lampGlow} size={19} onClick={() => nav("/home")} />
            </span>
            <span className="tiny" style={{ color: "var(--white)", opacity: 0.82, fontWeight: 600, display: "block" }}>
              {theme.greeting}{firstName ? `, ${firstName}` : ""}
            </span>
            <span className="tiny" style={{ color: "var(--white)", opacity: 0.78, fontWeight: 500, display: "block", marginTop: 2 }}>
              {theme.ambientSubtitle}
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 2, flexWrap: "wrap" }}>
              <button
                onClick={() => setLocationOpen(true)}
                style={{ display: "flex", alignItems: "center", gap: 6, background: "none", border: "none", padding: 0, cursor: "pointer", color: "var(--white)", fontSize: 20, fontWeight: 800 }}
              >
                <span>{area}</span>
                <ChevronDown size={18} color="var(--white)" />
              </button>

              {theme.weather && (
                <div style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  background: "rgba(255, 255, 255, 0.16)",
                  backdropFilter: "blur(8px)",
                  padding: "4px 10px",
                  borderRadius: 20,
                  color: "var(--white)",
                  fontSize: 12,
                  fontWeight: 600,
                  border: "1px solid rgba(255, 255, 255, 0.08)",
                  boxShadow: "0 2px 10px rgba(0, 0, 0, 0.05)"
                }}>
                  {renderWeatherIcon(theme.weather.code)}
                  <span>{Math.round(theme.weather.tempC)}°C</span>
                  <span style={{ opacity: 0.82, fontWeight: 500 }}>{getWeatherText(theme.weather.code)}</span>
                </div>
              )}
            </div>
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexShrink: 0 }}>
            <button
              onClick={() => nav("/search")}
              style={{ display: "flex", alignItems: "center", gap: 8, padding: "11px 16px", borderRadius: 12, border: "none", background: "var(--surface)", cursor: "pointer", fontSize: 13, color: "var(--ink-500)", minWidth: 240, textAlign: "left" }}
            >
              <Search size={16} />
              <span>{t("search_placeholder")}</span>
            </button>
            <button className="icon-btn" style={{ background: "rgba(255,255,255,0.16)", color: "var(--white)", border: "none", position: "relative" }} onClick={() => nav("/notifications")} aria-label="Notifications">
              <Bell size={18} />
              {notifUnread > 0 && <span className="count-badge btn-badge count-badge-accent">{notifUnread > 9 ? "9+" : notifUnread}</span>}
            </button>
            <MyPeopleToggle size={18} />
            <button className="icon-btn" style={{ background: "rgba(255,255,255,0.22)", color: "var(--white)", border: "none" }} onClick={() => setScanner(true)} aria-label="Scan QR">
              <QrCode size={18} />
            </button>
          </div>
          </div>
        </header>

        {/* Contextual banners — same triggers as mobile */}
        {showBanner && theme.banner && (
          <div style={{ marginBottom: 16 }}>
            <AmbientBanner
              banner={theme.banner}
              accent={theme.accent}
              onDismiss={() => setBannerDismissed(true)}
            />
          </div>
        )}
        {pendingLocReqs && pendingLocReqs.length > 0 && (
          <button
            onClick={() => nav("/settings/location")}
            style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left", background: "linear-gradient(135deg, var(--amber-100), var(--amber-100))", border: "1px solid var(--amber-500)", borderRadius: 14, padding: "10px 16px", marginBottom: 16, cursor: "pointer" }}
          >
            <span style={{ fontSize: 16 }}>📍</span>
            <span className="small grow" style={{ color: "var(--amber-700)", fontWeight: 700 }}>
              {pendingLocReqs.length === 1 ? `1 ${t("neighbors_want_location")}` : `${pendingLocReqs.length} ${t("neighbors_want_location_plural")}`}
            </span>
            <span className="tiny semi" style={{ color: "var(--amber-700)", background: "rgba(255,255,255,0.5)", padding: "3px 10px", borderRadius: 12 }}>{t("manage")}</span>
          </button>
        )}

        <div className="home-dashboard-grid" style={{ padding: 0 }}>

          {/* ── Main column — the Launchpad ── */}
          <div className="home-main-col">

            {/* Prompt banner when neighbourhood/GPS is missing on desktop */}
            {noLocation && (
              <button
                className="card row gap-12 center-v"
                style={{
                  width: "100%",
                  padding: "14px 16px",
                  textAlign: "left",
                  background: "var(--brand-50)",
                  border: "1px solid var(--brand-200)",
                  cursor: "pointer",
                  borderRadius: 16,
                  marginBottom: 16,
                }}
                onClick={() => setLocationOpen(true)}
              >
                <span style={{ fontSize: 22 }}>📍</span>
                <div className="grow">
                  <div className="semi small" style={{ color: "var(--brand-900)" }}>{t("set_neighborhood_title")}</div>
                  <div className="tiny muted">{t("location_off_feed_hint")}</div>
                </div>
                <span className="tiny semi" style={{ color: "var(--brand-700)", background: "var(--brand-100)", padding: "5px 12px", borderRadius: 12, flexShrink: 0 }}>
                  {t("set_location_btn")}
                </span>
              </button>
            )}

            {/* Your day — same consolidated live rail as mobile, leading the column */}
            <TodayRail
              todayItems={todayItems}
              hasActiveQueues={activeQueues.length > 0}
              onOpenQueues={() => nav("/queues")}
              title={t("your_day")}
              myQueuesText={t("my_queues")}
              isDesktop
            />

            {/* "Need something?" hero — identical to mobile */}
            <LaunchHero
              onAsk={requireAuth(() => nav("/ask"), "Sign in to ask your street")}
              title={t("need_something")}
              desc={t("ask_street_desc")}
              isDesktop
            />

            {/* Launch tiles — same four as mobile, one row of four on desktop */}
            <LaunchTilesGrid tiles={tiles} isDesktop />

            {/* Nearby on Your Street — discovery content the wide canvas can afford */}
            {nearbyRailLoading ? (
              <div className="card" style={{ padding: 20 }}>
                <Skeleton h={15} w={160} mb={14} />
                <div className="hscroll" style={{ padding: 0, gap: 10, scrollPaddingInline: 0 }}>
                  {[0, 1, 2, 3].map((i) => <Skeleton key={i} h={150} w={150} r={16} mb={0} />)}
                </div>
              </div>
            ) : (nearbyBiz.length > 0 || nearbyProv.length > 0) && (
              <div className="card" style={{ padding: 20 }}>
                <div className="row between" style={{ marginBottom: 14 }}>
                  <span className="semi" style={{ fontSize: 15 }}>{t("nearby_on_street")}</span>
                  <button className="see-all" style={{ border: "none", background: "none", cursor: "pointer" }} onClick={() => nav("/explore")}>{t("explore_all")}</button>
                </div>
                <div className="hscroll" style={{ padding: 0, scrollPaddingInline: 0 }}>
                  {nearbyBiz.slice(0, 6).map((b, idx) => <BusinessCardSmall key={b.id} b={b} style={{ animationDelay: `${idx * 35}ms` }} />)}
                  {nearbyProv.slice(0, 6).map((p, idx) => <ProviderCardSmall key={p.id} p={p} style={{ animationDelay: `${idx * 35}ms` }} />)}
                </div>
              </div>
            )}

            {/* Recently viewed */}
            <RecentlyViewedRail
              items={recentlyViewed}
              title={t("recently_viewed")}
              onNavigate={nav}
              isDesktop
            />

            {/* Empty street CTA — same as mobile, for brand-new accounts */}
            {agreements.length === 0 && (categories ?? []).length === 0 && nearbyBiz.length === 0 && nearbyProv.length === 0 && (
              <EmptyStreetCard
                hasAnyBusiness={hasAnyBusiness}
                onListSpot={() => nav("/onboard/business")}
                onPostRequest={requireAuth(() => nav("/ask"), "Sign in to ask your street")}
                title={t("street_getting_started")}
                desc={t("first_to_list_desc")}
                listSpotText={t("list_spot")}
                postRequestText={t("post_request")}
                isDesktop
              />
            )}
          </div>

          {/* ── Sidebar — quick-access entries (live activity now lives in the
                "Your day" rail in the main column) ── */}
          <div className="home-sidebar-col">

            {/* Location privacy quick access */}
            <button className="activity-banner" style={{ width: "100%", border: "none", cursor: "pointer" }} onClick={() => nav("/settings/location")}>
              <span style={{ fontSize: 22 }}>📍</span>
              <div className="grow" style={{ textAlign: "left" }}>
                <div className="semi small">{t("location_privacy")}</div>
                <div className="tiny muted">
                  {pendingLocReqs && pendingLocReqs.length > 0
                    ? `${pendingLocReqs.length} ${t("requests")} →`
                    : t("who_can_see_pins")}
                </div>
              </div>
              <ChevronRight size={18} color="var(--ink-400)" />
            </button>
          </div>
        </div>
      </div>

      {/* Sheets */}
      {scanner && (
        <Suspense fallback={null}>
          <QrScannerSheet onClose={() => setScanner(false)} />
        </Suspense>
      )}
      {locationOpen && (
        <LocationPickerSheet
          onClose={() => setLocationOpen(false)}
          onPickOnMap={() => nav("/map", { state: { pickLocation: true } })}
        />
      )}
      {payingQueueToken && (
        <QueuePaymentSheet
          tokenId={payingQueueToken.tokenId}
          businessName={payingQueueToken.businessName}
          businessUpiId={payingQueueToken.businessUpiId ?? null}
          dayNo={payingQueueToken.dayNo}
          onPaid={refetchQueues}
          onClose={() => setPayingQueueToken(null)}
        />
      )}
    </div>
  );
}
