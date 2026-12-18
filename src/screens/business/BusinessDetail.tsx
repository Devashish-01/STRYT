import { canStartSellerWork } from "@/lib/sellerFeatures";
import { termsFromBusiness } from "@/lib/deliveryTerms";
import { useState, useEffect, useMemo, type ReactNode } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Award,
  BadgeCheck,
  Bell,
  Camera,
  ChevronRight,
  Clock,
  Edit3,
  Eye,
  Flag,
  HelpCircle,
  Info,
  LayoutGrid,
  MessageCircle,
  Minus,
  Navigation,
  Package,
  Phone,
  Plus,
  Receipt,
  Share2,
  Star,
  Store,
  ThumbsUp,
  Users,
  Wallet,
} from "@/components/Icons";
import { resolveStorefrontActions } from "@/lib/storefrontActions";
import { businessService, communityService, socialService } from "@/services";
import { chatService } from "@/services/engagement/chatService";
import ReviewSheet from "@/components/ReviewSheet";
import { StoryViewer } from "@/components/Stories";
import { useQuery, useQueryWithRealtime } from "@/hooks/useApi";
import { Skeleton, ErrorView } from "@/components/states";
import { StarRow, VegDot, EmptyState, SafeImg } from "@/components/common";
import PhotoViewer, { type PhotoViewerItem } from "@/components/PhotoViewer";
import { resolvePackage, resolveTradeCopy, BUSINESS_PACKAGES } from "@/lib/businessPackages";
import { BizCatalogGrid } from "./BizCatalogGrid";
import { useApp } from "@/store";
import ReportSheet from "@/components/ReportSheet";
import ShareCard from "@/components/ShareCard";
import AddToListSheet from "@/components/AddToListSheet";
import { AppointmentSheet } from "@/components/AppointmentSheet";
import RegularVisitOffer from "@/components/appointments/RegularVisitOffer";
import CartCheckoutSheet from "@/components/CartCheckoutSheet";
import { PaymentSheet } from "@/components/PaymentSheet";
import { QueuePaymentSheet } from "@/components/QueuePaymentSheet";
import { WalkInPaySheet } from "@/components/WalkInPaySheet";
import { CustomPaySheet } from "@/components/CustomPaySheet";
import { PaymentStatusCard } from "@/components/PaymentStatusCard";
import { CompactOrderCard } from "@/components/appointments/CompactOrderCard";
import { evaluateProviderAvailability, DEFAULT_WORKING_HOURS, formatHoursForDisplay } from "@/utils/availability";
import { appointmentService } from "@/services/engagement/appointmentService";
import type { AppointmentRecord, CatalogItem, MyQueueEntry, Story } from "@/types";
import { distanceLabel, inr, formatOrderDateTime } from "@/lib/format";
import { isOrderActivity, myDealsOrderUrl } from "@/lib/orderLists";
import { canOfferWalkInCatalogPay, listPendingPaymentClaimDrafts, resolveWalkInPaymentOperation } from "@/lib/paymentClaims";
import { displayName as safeName } from "@/lib/publicName";
import { pushRecentlyViewed } from "@/lib/recentlyViewed";
import { MAX_QUEUE_PARTY_SIZE, isQueuePayable } from "@/lib/queueMath";
import { haptics } from "@/lib/haptics";
import MiniMap from "@/components/MiniMap";
import { useI18n } from "@/lib/i18n";
import { openExternal } from "@/lib/openExternal";
import { errorMessage } from "@/lib/errorMessage";
import UnderReviewNotice from "@/features/moderation/UnderReviewNotice";
import { track, EVENTS } from "@/lib/analytics";
import { useAmbientTheme } from "@/features/ambient/useAmbientTheme";
import ProfileHighlights from "@/components/profile/ProfileHighlights";
import ProfileTabs, { type ProfileTabItem } from "@/components/profile/ProfileTabs";
import ProfilePostsGrid from "@/components/profile/tabs/ProfilePostsGrid";
import StorefrontTopBar from "@/components/profile/storefront/StorefrontTopBar";
import BusinessHeaderCard, { type BusinessFulfillmentChip } from "@/components/profile/storefront/BusinessHeaderCard";
import type { StorefrontQuickTag } from "@/components/profile/storefront/StorefrontHeaderShared";
import StorefrontMoreSheet from "@/components/profile/storefront/StorefrontMoreSheet";
import {
  buildBusinessStats,
  resolveStorefrontPayLabel,
  scrollToVisibleTarget,
  splitLiveAndHighlightedStories,
} from "@/lib/storefrontProfileHelpers";
import "./BusinessStorefront.css";

type BusinessDetailProps = {
  view?: "public" | "owner" | "preview";
  ownerActions?: ReactNode;
  toolbarActions?: ReactNode;
  footer?: ReactNode;
};

type BusinessTabKey = "catalog" | "posts" | "work" | "about" | "reviews" | "mine";

export default function BusinessDetail(props: BusinessDetailProps) {
  const { id = "" } = useParams();
  const { user } = useApp();
  return <BusinessDetailContent key={JSON.stringify([user.id, id, props.view])} id={id} {...props} />;
}

function BusinessDetailContent({ id, view = "public", ownerActions, toolbarActions, footer }: BusinessDetailProps & { id: string }) {
  const nav = useNavigate();
  const {
    user,
    isBookmarked, toggleBookmark, showToast,
    isFollowing, toggleFollow, notifySubs, toggleNotify,
    manageableBusinessIds,
  } = useApp();
  const { t, tf, lang } = useI18n();
  const ambient = useAmbientTheme(user.lat, user.lng, "customer");
  const ownerView = view === "owner";
  const preview = view === "preview";
  const profilePath = `/business/${encodeURIComponent(id)}/manage/profile`;
  const screenClass = footer ? "screen storefront-screen with-nav" : "screen storefront-screen";

  const { data: b, loading, error, refetch } = useQuery(
    () => businessService.get(id, user.lat || undefined, user.lng || undefined),
    [id, user.lat, user.lng],
    `business:${id}`
  );
  const { data: reviewData, refetch: refetchReviews } = useQueryWithRealtime(
    () => businessService.reviews(id),
    "ratings",
    [id],
    `ratee_id=eq.${id}`,
    `business:${id}:reviews`
  );
  // What this viewer wrote before, so the review sheet edits it instead of starting blank (CRAT-8).
  const { data: myReview, refetch: refetchMyReview } = useQuery(
    () => (view === "public" ? businessService.myReview(id) : Promise.resolve(null)),
    [id, user.id, view],
    `business:${id}:my-review:${user.id}:${view}`
  );
  const { data: queue } = useQueryWithRealtime(
    () => businessService.queue(id),
    "queue_settings",
    [id],
    `business_id=eq.${id}`,
    `business:${id}:queue`
  );
  const { data: qnaList, refetch: refetchQna } = useQueryWithRealtime(
    () => businessService.qna(id),
    "business_qna",
    [id],
    `business_id=eq.${id}`,
    `business:${id}:qna`
  );
  const { data: bizPosts, refetch: refetchBizPosts } = useQueryWithRealtime(
    () => communityService.byAuthorRef("business", id),
    "community_posts",
    [id],
    `author_ref_id=eq.${id}`,
    `business:${id}:posts`
  );
  const { data: storiesData, refetch: refetchStories } = useQuery(
    () => socialService.activeFor("business", id),
    [id],
    `business:${id}:stories`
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
  const storefrontPosts = (bizPosts ?? []).filter((post) => view === "owner" || !post.hiddenAt);
  const reviews = (reviewData ?? []).filter((review) => view === "owner" || !review.hiddenAt);

  const { data: myAppointments, refetch: refetchMyAppointments } = useQuery(
    () => (view === "public" && user.id ? appointmentService.listForCustomer(user.id) : Promise.resolve([])),
    [user.id, view],
    view === "public" ? `home:appointments:${user.id}` : undefined
  );
  const { data: myQueueEntries, refetch: refetchMyQueues } = useQuery(
    () => (view === "public" && user.id ? businessService.myQueues() : Promise.resolve([])),
    [user.id, view],
    view === "public" ? `home:queues:${user.id}` : undefined
  );

  const [storyViewer, setStoryViewer] = useState<{ stories: Story[]; index: number } | null>(null);
  const [viewingPhotos, setViewingPhotos] = useState<{ photos: PhotoViewerItem[]; startIndex: number } | null>(null);
  const [payingApt, setPayingApt] = useState<AppointmentRecord | null>(null);
  const [payingQueueTokenId, setPayingQueueTokenId] = useState<string | null>(null);
  const [walkInPaying, setWalkInPaying] = useState(false);
  const [customPaying, setCustomPaying] = useState(false);
  const [joiningQueue, setJoiningQueue] = useState(false);
  const [partySize, setPartySize] = useState(1);
  const [queueBusy, setQueueBusy] = useState(false);
  const [tab, setTab] = useState<BusinessTabKey>("catalog");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [report, setReport] = useState(false);
  const [share, setShare] = useState(false);
  const [addList, setAddList] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [question, setQuestion] = useState("");
  const [askingNow, setAskingNow] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  const [schedulingPkg, setSchedulingPkg] = useState<{ id: string; name: string; price: number; duration?: string } | null>(null);
  const [cartSheet, setCartSheet] = useState(false);
  const [checkoutMode, setCheckoutMode] = useState(false);
  const [checkoutDelivery, setCheckoutDelivery] = useState(false);
  const [checkoutNotes, setCheckoutNotes] = useState("");
  const [checkoutItems, setCheckoutItems] = useState<AppointmentRecord["items"]>(undefined);

  // Console visits and previews are excluded from customer reach.
  useEffect(() => {
    if (view !== "public" || !b) return;
    businessService.recordView(b.id).catch(() => {});
    pushRecentlyViewed({ type: "business", id: b.id, name: b.name, image: b.coverImage });
    if (b.ownerUserId !== user.id && !manageableBusinessIds.includes(b.id)) {
      track(EVENTS.SELLER_VIEWED, { is_guest: false }, { type: "business", id: b.id });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b?.id, view]);

  async function submitQuestion() {
    if (question.trim().length < 5) return;
    setAskingNow(true);
    try {
      await businessService.askQuestion(id, question.trim());
      setQuestion("");
      showToast("Question sent to the owner");
      refetchQna();
    } catch {
      showToast("Couldn't send. Sign in and try again.");
    } finally {
      setAskingNow(false);
    }
  }

  async function toggleQuestionUpvote(q: import("@/types").QnaItem) {
    try {
      if (q.upvoted) await businessService.removeQuestionUpvote(q.id);
      else await businessService.upvoteQuestion(q.id);
      refetchQna();
    } catch {
      showToast("Couldn't update — try again");
    }
  }

  const backMode = preview ? "manage-link" : ownerView ? "none" : "pop";

  if (loading) {
    return (
      <div className={screenClass} style={{ paddingTop: 0, paddingLeft: 0, paddingRight: 0 }} data-sf-persona="business">
        <StorefrontTopBar
          variant="business"
          title={preview ? t("business_profile_customer_preview") : t("nav_business")}
          ambient={ambient}
          backMode={backMode}
          backTo={profilePath}
          backAriaLabel={preview ? t("business_profile_back") : t("back_word")}
          ownerToolbarActions={ownerView ? toolbarActions : undefined}
        />
        <div className="page-pad col gap-14" style={{ paddingTop: 14 }}>
          <Skeleton h={96} r={16} />
          <div className="row center-v gap-12">
            <Skeleton h={72} w={72} r={18} />
            <div className="col grow gap-6">
              <Skeleton h={20} w="60%" />
              <Skeleton h={14} w="45%" />
            </div>
          </div>
          <Skeleton h={54} r={14} />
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
      <div className={screenClass} style={{ paddingTop: 0, paddingLeft: 0, paddingRight: 0 }} data-sf-persona="business">
        <StorefrontTopBar
          variant="business"
          title={t("nav_business")}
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

  if (!b) {
    return (
      <div className={screenClass} style={{ paddingTop: 0, paddingLeft: 0, paddingRight: 0 }} data-sf-persona="business">
        <StorefrontTopBar
          variant="business"
          title={t("nav_business")}
          ambient={ambient}
          backMode={backMode}
          backTo={profilePath}
          ownerToolbarActions={ownerView ? toolbarActions : undefined}
        />
        <div className="screen-scroll">
          <EmptyState emoji="🏪" title={t("shop_not_found")} text={t("shop_not_found_desc")} />
        </div>
        {footer}
      </div>
    );
  }

  const evalRes = evaluateProviderAvailability(b.hours, b.isAvailableNow, b.availableUntil);
  const isOwner = view !== "public" || (Boolean(user.id) && b.ownerUserId === user.id);
  const showCustomerActions = !isOwner || preview;
  const bizThemeKey = resolvePackage(b);
  const bizTheme = BUSINESS_PACKAGES[bizThemeKey];
  const tradeCopy = resolveTradeCopy(b);
  const localizedCatalogNoun = t(tradeCopy.catalogTitle);
  const sfActions = resolveStorefrontActions(b, t);
  const bookingsOn = canStartSellerWork(b, "bookings", b.bookingsEnabled ?? bizTheme.bookingsDefault);
  const catalogOn = canStartSellerWork(b, "catalog");
  const portfolioOn =
    canStartSellerWork(b, "portfolio") ||
    Boolean(b.coverImage) ||
    (b.gallery?.length ?? 0) > 0 ||
    bizTheme.photoManagerTarget === "gallery";
  const postsOn = canStartSellerWork(b, "posts");
  const paymentsOn = canStartSellerWork(b, "payments");
  const liveStories = postsOn ? rawLiveStories : [];
  const highlights = postsOn ? rawHighlights : [];
  const canOrder = sfActions.isCommerce && (sfActions.canPickup || sfActions.canDeliver);
  const outOfRange =
    typeof b.distanceKm === "number" &&
    typeof b.broadcastRadius === "number" &&
    b.broadcastRadius > 0 &&
    b.distanceKm > b.broadcastRadius;
  const saved = isBookmarked("BUSINESS", b.id);
  const following = isFollowing("BUSINESS", b.id);
  const activeQueueEntry = (myQueueEntries ?? []).find(
    (q) => q.businessId === b.id && (q.status === "WAITING" || q.status === "CALLED")
  );
  const inQueue = view === "public" && !!activeQueueEntry;
  const notifyKey = `OPENS:${b.id}`;
  const notifying = notifySubs.includes(notifyKey);
  const cartCount = catalogOn ? Object.values(cart).reduce((a, c) => a + c, 0) : 0;
  const cartTotal = Object.entries(cart).reduce((sum, [itemId, qty]) => {
    const item = b.catalog.find((c) => c.id === itemId);
    return sum + (item ? (item.salePrice ?? item.price) * qty : 0);
  }, 0);

  const payableApt = !isOwner
    ? (myAppointments ?? []).find(
        (a) =>
          a.targetId === b.id &&
          a.targetType === "BUSINESS" &&
          a.status !== "CANCELLED" &&
          a.status !== "REJECTED" &&
          ((a.paymentStatus ?? "UNPAID") === "UNPAID" || a.paymentStatus === "REJECTED")
      ) ?? null
    : null;
  const payableQueue = !isOwner && !payableApt
    ? (myQueueEntries ?? []).find(
        (q) =>
          q.businessId === b.id &&
          isQueuePayable(q.status) &&
          ((q.paymentStatus ?? "UNPAID") === "UNPAID" || q.paymentStatus === "REJECTED")
      ) ?? null
    : null;
  const walkInEligible = canOfferWalkInCatalogPay(b);
  const customPayEligible = paymentsOn && (!b.status || b.status === "ACTIVE") && b.ownerEnabled !== false;
  const canExposePayAction =
    showCustomerActions &&
    (Boolean(payableApt || payableQueue || walkInEligible || customPayEligible) || (isOwner && preview));
  const pendingDrafts = !isOwner ? listPendingPaymentClaimDrafts(user?.id, b.id) : [];
  const unresolvedDraft = pendingDrafts[0] ?? null;

  type MineRow =
    | { kind: "appointment"; ts: number; apt: AppointmentRecord }
    | { kind: "queue"; ts: number; q: MyQueueEntry };
  const mineRows: MineRow[] = !isOwner
    ? [
        ...(myAppointments ?? [])
          .filter((a) => a.targetId === b.id && a.targetType === "BUSINESS")
          .map((apt): MineRow => ({
            kind: "appointment",
            ts: new Date(apt.createdAtISO || apt.scheduledForISO).getTime(),
            apt,
          })),
        ...(myQueueEntries ?? [])
          .filter((q) => q.businessId === b.id)
          .map((q): MineRow => ({ kind: "queue", ts: new Date(q.joinedAtISO).getTime(), q })),
      ].sort((a, c) => c.ts - a.ts)
    : [];

  function reorderFromMine(apt: AppointmentRecord) {
    if (!b) return;
    if (apt.items && apt.items.length > 0) {
      const nextCart: Record<string, number> = {};
      let skipped = 0;
      for (const line of apt.items) {
        const catItem = b.catalog.find((c) => c.id === line.catalogItemId);
        if (!catItem || catItem.stockStatus === "OUT_OF_STOCK") {
          skipped++;
          continue;
        }
        const cap = catItem.inventoryType === "FINITE" ? Math.max(0, catItem.quantity ?? 0) : Infinity;
        const qty = Math.min(cap, line.quantity);
        if (qty > 0) nextCart[catItem.id] = (nextCart[catItem.id] ?? 0) + qty;
        else skipped++;
      }
      if (Object.keys(nextCart).length > 0) {
        setCart(nextCart);
        setCartSheet(true);
        if (skipped > 0) showToast(t("ord_reorder_partial"));
        return;
      }
      showToast(t("ord_reorder_unavailable"));
      setTab("catalog");
      return;
    }
    setTab("catalog");
  }

  function add(itemId: string, delta: number) {
    setCart((c) => {
      const item = (b?.catalog ?? []).find((i) => i.id === itemId);
      const cap = item?.inventoryType === "FINITE" ? Math.max(0, item.quantity ?? 0) : Infinity;
      const next = Math.min(cap, Math.max(0, (c[itemId] ?? 0) + delta));
      const copy = { ...c };
      if (next === 0) delete copy[itemId];
      else copy[itemId] = next;
      return copy;
    });
  }

  const photos = new Map<string, PhotoViewerItem>();
  for (const photo of portfolioOn ? b.portfolio ?? [] : []) {
    if (photo.url) photos.set(photo.url, { url: photo.url, caption: photo.caption });
  }
  for (const url of [b.coverImage, ...(portfolioOn ? b.gallery ?? [] : [])]) {
    if (url && !photos.has(url)) photos.set(url, { url });
  }
  const galleryPhotos = [...photos.values()];
  const coverIndex = galleryPhotos.findIndex((photo) => photo.url === b.coverImage);
  const openPhoto = (startIndex: number) => setViewingPhotos({ photos: galleryPhotos, startIndex });

  function cartLines() {
    return Object.entries(cart)
      .map(([itemId, qty]) => {
        const item = b!.catalog.find((c) => c.id === itemId);
        return item ? { item, qty } : null;
      })
      .filter((l): l is { item: CatalogItem; qty: number } => !!l);
  }
  function cartSummary() {
    return cartLines().map((l) => `${l.item.name} x${l.qty}`).join(", ");
  }
  function cartLineItems() {
    return cartLines().map((l) => ({
      catalogItemId: l.item.id,
      name: l.item.name,
      price: l.item.salePrice ?? l.item.price,
      quantity: l.qty,
    }));
  }

  function checkout(delivery = false) {
    const lines = cartLines();
    setCheckoutDelivery(delivery);
    setCheckoutNotes(`Order: ${cartSummary()}`);
    setCheckoutItems(cartLineItems());
    setSchedulingPkg({
      id: "cart",
      name: lines.length === 1 ? `${lines[0].item.name} x${lines[0].qty}` : `${cartCount} items`,
      price: cartTotal,
    });
    setCheckoutMode(true);
    setScheduling(true);
  }

  async function handleStartChat() {
    if (!b?.ownerUserId) {
      showToast("Owner info unavailable");
      return;
    }
    try {
      const conv = await chatService.getOrCreate(b.ownerUserId, {
        type: "business",
        id: b.id,
        name: b.name,
        avatar: b.coverImage,
        ownerUserId: b.ownerUserId,
      });
      businessService.recordInteraction(b.id, "MESSAGE").catch(() => {});
      nav(`/chat/${conv.id}`);
    } catch (e) {
      showToast(errorMessage(e, "Couldn't open chat. Try again."));
    }
  }

  function handlePayAction() {
    if (isOwner && preview) {
      showToast(t("pay_preview_disabled"));
      return;
    }
    if (payableApt) setPayingApt(payableApt);
    else if (payableQueue) setPayingQueueTokenId(payableQueue.tokenId);
    else if (walkInEligible) setWalkInPaying(true);
    else if (customPayEligible) setCustomPaying(true);
  }

  const manageBase = `/business/${encodeURIComponent(b.id)}/manage`;
  const sellerRouteState = {
    businessId: b.id,
    businessName: b.name,
    businessAvatar: b.coverImage,
  };
  const openBusinessStoryComposer = () => nav("/story/new", { state: sellerRouteState });
  const openBusinessPostComposer = () => nav("/community/new", { state: sellerRouteState });

  const place = [b.addressLine1, b.city].filter(Boolean).join(", ");
  const showDistance = (!isOwner || preview) && b.distanceKm != null;
  const locationLine = place
    ? `${place}${showDistance ? ` · ${distanceLabel(b.distanceKm, t)}` : ""}`
    : b.city || undefined;
  const hoursLine = formatHoursForDisplay(b.hours);

  const fulfillmentChips: BusinessFulfillmentChip[] = [];
  if (canStartSellerWork(b, "delivery", b.deliveryEnabled || b.fulfillmentCapabilities?.delivery)) {
    const deliveryLabel = b.freeDeliveryAbove && b.freeDeliveryAbove > 0
      ? tf("card_free_delivery_above", { amount: inr(b.freeDeliveryAbove) })
      : b.deliveryFee === 0
        ? t("card_free_delivery")
        : t("cart_home_delivery");
    fulfillmentChips.push({
      id: "delivery",
      label: deliveryLabel,
      icon: <Package size={11} style={{ flexShrink: 0 }} />,
    });
  }
  if (sfActions.canPickup && b.fulfillmentCapabilities?.pickup) {
    fulfillmentChips.push({
      id: "pickup",
      label: t("cpd_pickup_field_label"),
      icon: <Store size={11} style={{ flexShrink: 0 }} />,
    });
  }
  if (sfActions.canJoinQueue && (queue?.isOpen || b.fulfillmentCapabilities?.queue)) {
    fulfillmentChips.push({
      id: "queue",
      label: t("nav_queue"),
      icon: <Users size={11} style={{ flexShrink: 0 }} />,
    });
  }
  if (b.hasUpi ?? b.upiId) {
    fulfillmentChips.push({
      id: "upi",
      label: t("notif_pay_method_upi"),
      icon: <Wallet size={11} style={{ flexShrink: 0 }} />,
    });
  }
  const displayTags = [...new Set(b.tags ?? [])];

  const quickTags: StorefrontQuickTag[] = [];
  if (isOwner && !preview) {
    quickTags.push({
      id: "owner-catalog",
      label: t("biz_tag_catalog"),
      icon: <LayoutGrid size={13} style={{ flexShrink: 0 }} />,
      tone: "brand",
      onClick: () => nav(`${manageBase}/catalog`),
    });
    quickTags.push({
      id: "owner-hours",
      label: t("prf_hours"),
      icon: <Clock size={13} style={{ flexShrink: 0 }} />,
      onClick: () => nav(`${manageBase}/hours`),
    });
    if (sfActions.canJoinQueue && (queue?.isOpen || b.fulfillmentCapabilities?.queue)) {
      quickTags.push({
        id: "owner-queue",
        label: t("nav_queue"),
        icon: <Users size={13} style={{ flexShrink: 0 }} />,
        tone: queue?.isOpen ? "green" : "default",
        onClick: () => nav(`${manageBase}/queue`),
      });
    }
    if (!b.isVerified) {
      quickTags.push({
        id: "owner-verify",
        label: t("biz_tag_verify"),
        icon: <BadgeCheck size={13} style={{ flexShrink: 0 }} />,
        tone: "amber",
        onClick: () => nav(`${manageBase}/verify`),
      });
    }
  }
  if (showCustomerActions && b.phone && b.showPhonePublicly !== false) {
    quickTags.push({
      id: "call",
      label: t("call"),
      icon: <Phone size={13} style={{ flexShrink: 0 }} />,
      tone: "brand",
      href: preview ? undefined : `tel:${b.phone}`,
      disabled: preview,
      onClick: preview
        ? undefined
        : () => {
            businessService.recordInteraction(b.id, "CALL").catch(() => {});
            track(EVENTS.SELLER_CONTACTED, { contact_method: "call" }, { type: "business", id: b.id });
          },
    });
  }
  if (showCustomerActions && b.locationPublic !== false && b.lat != null && b.lng != null) {
    quickTags.push({
      id: "directions",
      label: t("directions"),
      icon: <Navigation size={13} style={{ flexShrink: 0 }} />,
      disabled: preview,
      onClick: () => {
        businessService.recordInteraction(b.id, "DIRECTIONS").catch(() => {});
        track(EVENTS.SELLER_CONTACTED, { contact_method: "directions" }, { type: "business", id: b.id });
        showToast("Opening Google Maps…");
        const origin = user.lat && user.lng ? `${user.lat},${user.lng}` : "";
        openExternal(`https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${b.lat},${b.lng}&travelmode=driving`);
      },
    });
  }
  if (showCustomerActions) {
    quickTags.push({
      id: "notify",
      label: notifying ? t("alerts_on") : t("notify_me"),
      icon: <Bell size={13} weight={notifying ? "fill" : "regular"} style={{ flexShrink: 0 }} />,
      tone: notifying ? "amber" : "default",
      disabled: preview,
      ariaPressed: notifying,
      onClick: () => toggleNotify(notifyKey),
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
              aria-label={t("business_profile_preview")}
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

  const conversionCta =
    isOwner && !preview && (canOrder || bookingsOn)
      ? {
          label: sfActions.ownerManagementLabel,
          icon: sfActions.isCommerce ? <Package size={15} /> : <Clock size={15} />,
          onClick: () => nav(sfActions.ownerManagementPath),
        }
      : canOrder
      ? b.isOpenNow === false
        ? {
            label: sfActions.closedLabel,
            icon: <Store size={15} />,
            disabled: true,
            closed: true,
            onClick: () => {},
          }
        : {
            label: sfActions.primaryCtaLabel,
            icon: <Store size={15} />,
            disabled: preview,
            onClick: () => {
              if (cartCount > 0) {
                setCartSheet(true);
              } else {
                setTab("catalog");
                scrollToVisibleTarget("biz-catalog");
              }
            },
          }
      : !bookingsOn
      ? undefined
      : b.isOpenNow === false
      ? {
          label: bizTheme.bookingClosedLabel,
          icon: <Clock size={15} />,
          disabled: true,
          closed: true,
          onClick: () => {},
        }
      : {
          label: bizTheme.primaryCtaLabel,
          icon: <Clock size={15} />,
          disabled: preview,
          onClick: () => setScheduling(true),
        };

  const tabItems: ProfileTabItem<BusinessTabKey>[] = [
    ...(catalogOn ? [{ key: "catalog" as const, label: localizedCatalogNoun, icon: <LayoutGrid size={16} />, count: b.catalog.length }] : []),
    ...(!isOwner && mineRows.length > 0
      ? [{ key: "mine" as const, label: t("tab_mine"), icon: <Receipt size={16} />, count: mineRows.length }]
      : []),
    ...(portfolioOn ? [{ key: "work" as const, label: t("bon_step_photos"), icon: <Camera size={16} />, count: galleryPhotos.length }] : []),
    { key: "reviews", label: t("tab_reviews"), icon: <Award size={16} />, count: reviews.length },
    ...(postsOn ? [{ key: "posts" as const, label: t("prof_ig_posts"), icon: <MessageCircle size={16} />, count: storefrontPosts.length }] : []),
    { key: "about", label: t("tab_about"), icon: <Info size={16} /> },
    ...(!isOwner && mineRows.length === 0
      ? [{ key: "mine" as const, label: t("tab_mine"), icon: <Receipt size={16} /> }]
      : []),
  ];

  const activeTab = tabItems.some((item) => item.key === tab) ? tab : "about";
  const stats = buildBusinessStats(b, localizedCatalogNoun, galleryPhotos.length, t).filter((item) =>
    (item.tabTarget !== "catalog" || catalogOn) && (item.tabTarget !== "work" || portfolioOn),
  );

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
    if (galleryPhotos.length > 0) {
      openPhoto(coverIndex >= 0 ? coverIndex : 0);
    }
  }

  function handleSelectStatTab(target: string) {
    const nextTab = target as BusinessTabKey;
    setTab(nextTab);
    scrollToVisibleTarget("business-sections", "start");
  }

  const headerProps = {
    title: b.name,
    category: b.subCategory || b.categoryName,
    coverImage: b.coverImage,
    logoUrl: b.coverImage,
    isVerified: b.isVerified,
    isNew: b.isNew,
    statusPill: {
      open: evalRes.isOpenNow,
      label: t(evalRes.isOpenNow ? "open_now" : "closed_status"),
      pulse: evalRes.isOpenNow,
    },
    locationLine,
    hoursLine,
    offerText: b.offerText,
    fulfillmentChips,
    bio: b.description,
    tags: displayTags,
    hasLiveStory: liveStories.length > 0,
    onTapAvatar: liveStories.length > 0 || galleryPhotos.length > 0 ? handleAvatarTap : undefined,
    stats,
    onSelectStatTab: handleSelectStatTab,
    quickTags,
    isOwner,
    preview,
    ownerActions: effectiveOwnerActions,
    following,
    onToggleFollow: () => toggleFollow("BUSINESS", b.id, b.name),
    onMessage: () => void handleStartChat(),
    thirdAction: canExposePayAction
      ? {
          label: payableApt || payableQueue
            ? resolveStorefrontPayLabel({
                payableAmount: payableApt?.packagePrice,
                t,
                tf,
              })
            : t("sf_ig_pay_short"),
          icon: <Wallet size={15} />,
          tone: "brand" as const,
          active: Boolean(payableApt || payableQueue || unresolvedDraft),
          onClick: handlePayAction,
        }
      : undefined,
    conversionCta,
  };

  const renderUnresolvedPaymentBanner = (padded: boolean) => {
    if (!unresolvedDraft) return null;
    const reopen = () => {
      if (unresolvedDraft.operation === "BOOKING_PAYMENT" && unresolvedDraft.appointmentId) {
        const match = (myAppointments ?? []).find((a) => a.id === unresolvedDraft.appointmentId);
        if (match) {
          setPayingApt(match);
          return;
        }
      }
      if (unresolvedDraft.operation === "QUEUE_PAYMENT" && payableQueue) {
        setPayingQueueTokenId(payableQueue.tokenId);
        return;
      }
      if (unresolvedDraft.operation === "CUSTOM_PAYMENT" && customPayEligible) {
        setCustomPaying(true);
        return;
      }
      if (walkInEligible) {
        setWalkInPaying(true);
      }
    };
    return (
      <div className={padded ? "page-pad" : undefined} style={padded ? { paddingTop: 10, paddingBottom: 0 } : { marginBottom: 12 }}>
        <div role="status" className="card row gap-10 center-v between" style={{ padding: 12, background: "var(--amber-50)", border: "1px solid var(--amber-300)" }}>
          <span className="tiny semi" style={{ color: "var(--amber-900)" }}>{t("pay_banner_pending_recovery")}</span>
          <button type="button" className="btn btn-primary btn-xs" style={{ flexShrink: 0 }} onClick={reopen}>
            {t("pay_action_check_status")}
          </button>
        </div>
      </div>
    );
  };

  const renderLiveQueueBanner = (padded: boolean) => {
    if (!sfActions.canJoinQueue || !queue || !queue.isOpen) return null;
    const mine = activeQueueEntry && activeQueueEntry.status === "WAITING" ? activeQueueEntry : null;
    const ahead = mine ? mine.peopleAhead : queue.peopleAhead;
    const waitMin = mine ? mine.estWaitMin ?? queue.estWaitMin : queue.estWaitMin;
    return (
      <div className={padded ? "page-pad" : undefined} style={padded ? { paddingTop: 10, paddingBottom: 0 } : undefined}>
        <div
          className="card col gap-12"
          style={{
            padding: 14,
            background: ahead === 0 ? "var(--green-100)" : "var(--brand-50)",
            border: "none",
          }}
        >
          <div className="row gap-12 center-v">
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                background: "var(--surface)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Users size={20} color={ahead === 0 ? "var(--green-500)" : "var(--brand-700)"} />
            </div>
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="semi small">
                {ahead === 0 ? t("no_wait_now") : tf("people_ahead_count", { count: ahead })}
              </div>
              <div className="tiny muted">
                {ahead === 0 ? t("walk_in_anytime") : tf("min_wait", { min: waitMin })}
              </div>
            </div>
            {isOwner && !preview ? (
              <button
                type="button"
                className="btn btn-sm"
                style={{ flexShrink: 0, background: "var(--brand-50)", color: "var(--brand-700)", border: "1px solid var(--brand-200)" }}
                onClick={() => nav(`/business/${b.id}/manage/queue`)}
              >
                {t("manage_queue")}
              </button>
            ) : inQueue ? (
              <span className="badge badge-green">
                {activeQueueEntry?.status === "CALLED"
                  ? t("your_turn")
                  : tf("your_queue_number", { n: activeQueueEntry?.position || queue.peopleAhead + 1 })}
              </span>
            ) : !joiningQueue ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ flexShrink: 0 }}
                disabled={preview}
                onClick={() => { setPartySize(1); setJoiningQueue(true); }}
              >
                {t("join_queue")}
              </button>
            ) : null}
          </div>

          {!isOwner && !inQueue && joiningQueue && (
            <div className="col gap-10" style={{ paddingTop: 4, borderTop: "1px solid var(--brand-100)" }}>
              <div className="row between center-v">
                <div style={{ minWidth: 0 }}>
                  <div className="semi small">{t("party_size_question")}</div>
                  <div className="tiny muted">{t("party_size_hint")}</div>
                </div>
                <div className="row center-v" style={{ background: "var(--surface)", borderRadius: 10, border: "1px solid var(--brand-200)" }}>
                  <button
                    type="button"
                    className="stepper-btn"
                    style={{ padding: "6px 12px", color: partySize <= 1 ? "var(--ink-300)" : "var(--brand-700)" }}
                    disabled={partySize <= 1}
                    onClick={() => { haptics.selection(); setPartySize((n) => Math.max(1, n - 1)); }}
                    aria-label="Fewer"
                  >
                    <Minus size={15} />
                  </button>
                  <span className="bold" style={{ minWidth: 24, textAlign: "center" }}>{partySize}</span>
                  <button
                    type="button"
                    className="stepper-btn"
                    style={{ padding: "6px 12px", color: partySize >= MAX_QUEUE_PARTY_SIZE ? "var(--ink-300)" : "var(--brand-700)" }}
                    disabled={partySize >= MAX_QUEUE_PARTY_SIZE}
                    onClick={() => { haptics.selection(); setPartySize((n) => Math.min(MAX_QUEUE_PARTY_SIZE, n + 1)); }}
                    aria-label="More"
                  >
                    <Plus size={15} />
                  </button>
                </div>
              </div>
              <div className="row gap-8">
                <button
                  type="button"
                  className="btn btn-outline btn-sm grow"
                  disabled={queueBusy}
                  onClick={() => { setJoiningQueue(false); setPartySize(1); }}
                >
                  {t("cancel_action")}
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm grow"
                  disabled={queueBusy}
                  onClick={async () => {
                    setQueueBusy(true);
                    try {
                      const label = partySize === 1 ? "1 person" : `${partySize} people`;
                      await businessService.joinQueueToken(b.id, safeName(user.name, "Customer"), label);
                      showToast("You're in the queue — we’ll ping you");
                      setJoiningQueue(false);
                      setPartySize(1);
                      refetchMyQueues();
                    } catch (e) {
                      showToast(errorMessage(e, "Sign in to join the queue"));
                    } finally {
                      setQueueBusy(false);
                    }
                  }}
                >
                  {queueBusy ? t("joining_ellipsis") : partySize > 1 ? `${t("join_short")} · ${partySize}` : t("join_short")}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderTabBody = () => {
    if (activeTab === "catalog") {
      return (
        <div id="biz-panel-catalog" data-sf-scroll="biz-catalog" role="tabpanel" aria-labelledby="biz-tab-catalog" className="pf-tab-panel page-pad col gap-12" style={{ paddingTop: 12 }}>
          {isOwner && !preview && (
            <div className="row between center-v">
              <span className="tiny semi muted">
                {b.catalog.length} {localizedCatalogNoun}
              </span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => nav(`${manageBase}/catalog`)}
              >
                <Plus size={13} /> {t("manage")}
              </button>
            </div>
          )}
          {b.catalog.length === 0 && (
            <div className="col center" style={{ padding: "32px 0", gap: 8 }}>
              <span style={{ fontSize: 32 }}>🛒</span>
              <span className="small muted">{t(tradeCopy.emptyStateDesc)}</span>
            </div>
          )}
          {bizTheme.catalogRenderMode === "grid" ? (
            <BizCatalogGrid
              catalog={b.catalog}
              cart={cart}
              add={add}
              isOwner={isOwner}
              bizTheme={bizTheme}
              bookingsOn={bookingsOn}
              canOrder={canOrder}
              onOpenPhoto={(item) => setViewingPhotos({ photos: [{ url: item.image, caption: item.name }], startIndex: 0 })}
              onBook={(item) => { setSchedulingPkg({ id: item.id, name: item.name, price: item.salePrice ?? item.price }); setScheduling(true); }}
            />
          ) : b.catalog.map((item) => {
            const qty = cart[item.id] ?? 0;
            const showStepperGap = !isOwner && canOrder && bizTheme.showCartStepper;
            return (
              <div
                key={item.id}
                className="card row gap-12"
                style={{ alignItems: "flex-start", padding: showStepperGap ? "12px 12px 16px" : 12 }}
              >
                <div className="grow" style={{ minWidth: 0 }}>
                  {item.isVeg != null && <VegDot veg={item.isVeg} />}
                  {item.bestSeller && <span className="badge badge-amber" style={{ marginLeft: 6 }}>⭐ Bestseller</span>}
                  <div className="semi" style={{ marginTop: 4, fontSize: 15 }}>{item.name}</div>
                  <div className="row gap-6" style={{ marginTop: 2 }}>
                    <span className="bold">{inr(item.salePrice ?? item.price)}</span>
                    {item.salePrice && <span className="tiny muted" style={{ textDecoration: "line-through" }}>{inr(item.price)}</span>}
                  </div>
                  <p className="tiny muted clamp-2" style={{ marginTop: 4 }}>{item.description}</p>
                  {item.stockStatus === "OUT_OF_STOCK" && (
                    <div className="row gap-8" style={{ marginTop: 6 }}>
                      <span className="badge badge-red">Out of stock</span>
                      <button
                        type="button"
                        className="tiny semi row gap-4"
                        style={{ color: notifySubs.includes(`STOCK:${item.id}`) ? "var(--accent-600)" : "var(--brand-700)" }}
                        onClick={() => toggleNotify(`STOCK:${item.id}`)}
                      >
                        <Bell size={12} /> {notifySubs.includes(`STOCK:${item.id}`) ? "Will notify" : "Notify me"}
                      </button>
                    </div>
                  )}
                  {item.stockStatus === "LIMITED" && <span className="badge badge-amber" style={{ marginTop: 6 }}>Few left</span>}
                  {item.inventoryType === "FINITE" && item.stockStatus !== "OUT_OF_STOCK" && (item.quantity ?? 0) > 0 && (
                    <span className="badge badge-amber" style={{ marginTop: 6 }}>
                      {bizTheme.key === "stay" ? tf("pg_tier_beds_left", { left: item.quantity! }) : `${item.quantity} left`}
                    </span>
                  )}
                  {!isOwner && bookingsOn && bizTheme.catalogItemCta.show && item.stockStatus !== "OUT_OF_STOCK" && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      style={{ marginTop: 8, fontSize: 11, padding: "4px 12px", color: "var(--biz-accent-strong)", borderColor: "var(--brand-200)", width: "fit-content" }}
                      onClick={() => { setSchedulingPkg({ id: item.id, name: item.name, price: item.salePrice ?? item.price }); setScheduling(true); }}
                    >
                      {bizTheme.catalogItemCta.label}
                    </button>
                  )}
                </div>
                <div style={{ position: "relative", width: 92, flexShrink: 0 }}>
                  <SafeImg
                    src={item.image}
                    alt={item.name}
                    className="thumb"
                    style={{ width: 92, height: 84, borderRadius: 12, cursor: "pointer" }}
                    onClick={() => setViewingPhotos({ photos: [{ url: item.image, caption: item.name }], startIndex: 0 })}
                  />
                  {isOwner || !canOrder || !bizTheme.showCartStepper ? null : qty === 0 ? (
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ position: "absolute", bottom: -10, left: "50%", transform: "translateX(-50%)", background: "var(--surface)", color: "var(--green-600)", border: "1.5px solid var(--green-500)", boxShadow: "var(--shadow-sm)", fontWeight: 800, padding: "6px 18px" }}
                      disabled={item.stockStatus === "OUT_OF_STOCK"}
                      onClick={() => add(item.id, 1)}
                    >
                      ADD
                    </button>
                  ) : (
                    <div className="row" style={{ position: "absolute", bottom: -10, left: "50%", transform: "translateX(-50%)", background: "var(--green-500)", borderRadius: 10, color: "var(--white)", boxShadow: "var(--shadow-sm)" }}>
                      <button type="button" style={{ padding: "6px 9px", color: "var(--white)" }} onClick={() => add(item.id, -1)}><Minus size={14} /></button>
                      <span className="bold" style={{ minWidth: 18, textAlign: "center" }}>{qty}</span>
                      <button type="button" style={{ padding: "6px 9px", color: "var(--white)" }} onClick={() => add(item.id, 1)}><Plus size={14} /></button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    if (activeTab === "posts") {
      const hasPostsOrStories = storefrontPosts.length + liveStories.length + highlights.length > 0;
      return (
        <>
          {isOwner && !preview && hasPostsOrStories && (
            <div className="row gap-8 page-pad" style={{ paddingTop: 12 }}>
              <button type="button" className="btn btn-primary btn-sm grow" onClick={openBusinessStoryComposer}>
                <Plus size={13} /> {t("create_story_title")}
              </button>
              <button type="button" className="btn btn-outline btn-sm grow" onClick={openBusinessPostComposer}>
                <Plus size={13} /> {t("create_post_title")}
              </button>
            </div>
          )}
          <ProfilePostsGrid
            posts={storefrontPosts}
            activeStories={liveStories}
            highlights={highlights}
            loading={false}
            error={null}
            onRetry={refetchBizPosts}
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
            onCreateStory={openBusinessStoryComposer}
            onCreatePost={openBusinessPostComposer}
            emptyTitle={t("no_posts_yet")}
            emptyText={t("biz_no_posts_desc")}
            panelIdPrefix="biz"
          />
        </>
      );
    }

    if (activeTab === "work") {
      return (
        <section id="biz-panel-work" role="tabpanel" aria-labelledby="biz-tab-work" className="pf-tab-panel page-pad" style={{ paddingTop: 12 }}>
          {isOwner && !preview && (
            <div className="row between center-v" style={{ marginBottom: 10 }}>
              <span className="tiny semi muted">
                {galleryPhotos.length} {t("bon_step_photos")}
              </span>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => nav(`${manageBase}/${bizTheme.photoManagerTarget === "gallery" ? "edit-profile#photos" : "portfolio"}`)}
              >
                <Plus size={13} /> {t("biz_manage_photos")}
              </button>
            </div>
          )}
          {galleryPhotos.length ? (
            <div className="storefront-photo-grid">
              {galleryPhotos.map((photo, index) => (
                <button
                  type="button"
                  key={photo.url}
                  onClick={() => openPhoto(index)}
                  aria-label={photo.caption || tf("photo_n_of_m", { n: index + 1, m: galleryPhotos.length })}
                >
                  <SafeImg src={photo.url} alt="" variant="photo" />
                </button>
              ))}
            </div>
          ) : (
            <EmptyState emoji="🖼️" title={t("no_work_samples")} text={t("no_portfolio_desc")} />
          )}
        </section>
      );
    }

    if (activeTab === "about") {
      return (
        <div id="biz-panel-about" role="tabpanel" aria-labelledby="biz-tab-about" className="pf-tab-panel page-pad col gap-16" style={{ paddingTop: 14 }}>
          {b.description && <p className="small" style={{ lineHeight: 1.7, color: "var(--ink-700)" }}>{b.description}</p>}
          <div className="card col gap-10" style={{ padding: 16 }}>
            <div className="small semi" style={{ marginBottom: 6 }}>{bizTheme.hoursLabel}</div>
            <div className="row between small" style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
              <span className="semi">{formatHoursForDisplay(b.hours)}</span>
            </div>
            <div className="small semi" style={{ marginTop: 10, marginBottom: 6 }}>{t("address_label")}</div>
            {b.locationPublic === false && (!isOwner || preview) ? (
              <p className="small muted" style={{ lineHeight: 1.5 }}>
                {[b.city, b.pincode].filter(Boolean).join(" – ") || t("bdetail_exact_location_hidden")}
              </p>
            ) : (
              <p className="small muted" style={{ lineHeight: 1.5 }}>
                {[b.addressLine1, b.city].filter(Boolean).join(", ")}{b.pincode ? ` – ${b.pincode}` : ""}
              </p>
            )}
          </div>
          {bizTheme.key === "stay" && (
            <>
              {b.stayProfile && (b.stayProfile.pgType || b.stayProfile.mealPlan || (b.stayProfile.amenities?.length ?? 0) > 0 || b.stayProfile.houseRules) && (
                <div className="card col gap-10" style={{ padding: 16 }}>
                  <div className="small semi">{t("pg_detail_stay_overview")}</div>
                  <div className="row gap-6" style={{ flexWrap: "wrap" }}>
                    {b.stayProfile.pgType && (
                      <span className="badge badge-brand">
                        {t(
                          b.stayProfile.pgType === "boys"
                            ? "pg_setup_type_boys"
                            : b.stayProfile.pgType === "girls"
                            ? "pg_setup_type_girls"
                            : b.stayProfile.pgType === "family_hostel"
                            ? "pg_setup_type_hostel"
                            : "pg_setup_type_coed",
                        )}
                      </span>
                    )}
                    {b.stayProfile.audience && (
                      <span className="badge badge-gray">
                        {t(
                          b.stayProfile.audience === "students"
                            ? "pg_setup_aud_students"
                            : b.stayProfile.audience === "professionals"
                            ? "pg_setup_aud_working"
                            : "pg_setup_aud_any",
                        )}
                      </span>
                    )}
                    {b.stayProfile.mealPlan && (
                      <span className="badge badge-green">
                        {t(
                          b.stayProfile.mealPlan === "all_meals"
                            ? "pg_setup_meals_all"
                            : b.stayProfile.mealPlan === "breakfast_dinner"
                            ? "pg_setup_meals_two"
                            : "pg_setup_meals_none",
                        )}
                      </span>
                    )}
                    {b.stayProfile.noticePeriodDays != null && (
                      <span className="badge badge-amber">
                        {tf("pg_detail_notice", { days: b.stayProfile.noticePeriodDays })}
                      </span>
                    )}
                    {b.stayProfile.defaultDepositAmount != null && b.stayProfile.defaultDepositAmount > 0 && (
                      <span className="badge badge-gray">
                        {tf("pg_detail_deposit", { amount: inr(b.stayProfile.defaultDepositAmount) })}
                      </span>
                    )}
                  </div>
                  {(b.stayProfile.amenities?.length ?? 0) > 0 && (
                    <div className="row gap-6" style={{ flexWrap: "wrap" }}>
                      {b.stayProfile.amenities!.map((am) => (
                        <span key={am} className="chip">{t(`pg_amenity_${am}`)}</span>
                      ))}
                    </div>
                  )}
                  {b.stayProfile.houseRules && (
                    <div style={{ borderTop: "1px solid var(--line)", paddingTop: 8 }}>
                      <div className="tiny semi muted" style={{ marginBottom: 4 }}>{t("pg_detail_rules")}</div>
                      <p className="small" style={{ margin: 0, whiteSpace: "pre-line", color: "var(--ink-700)" }}>
                        {b.stayProfile.houseRules}
                      </p>
                    </div>
                  )}
                </div>
              )}
              {!preview && (
                <button
                  type="button"
                  className="card row between center-v gap-10"
                  style={{ padding: 14, textAlign: "left", borderColor: "var(--brand-200)", background: "var(--brand-50)" }}
                  onClick={() => nav("/my-stay")}
                >
                  <div className="col" style={{ gap: 2 }}>
                    <span className="semi small" style={{ color: "var(--brand-700)" }}>{t("pg_detail_join_cta")}</span>
                    <span className="tiny muted">{t("pg_detail_join_sub")}</span>
                  </div>
                  <ChevronRight size={16} color="var(--brand-600)" />
                </button>
              )}
            </>
          )}
          <MiniMap
            lat={b.lat}
            lng={b.lng}
            pinColor="var(--orange-500)"
            label={b.locationPublic === false && (!isOwner || preview) ? b.city : (b.addressLine1 || b.city)}
            readOnly={preview || (b.locationPublic === false && (!isOwner || preview))}
            onDirections={isOwner || b.locationPublic === false ? undefined : () => track(EVENTS.SELLER_CONTACTED, { contact_method: "directions" }, { type: "business", id: b.id })}
          />
          {canStartSellerWork(b, "qna") && <div>
            <div className="semi small row gap-6" style={{ marginBottom: 8 }}>
              <HelpCircle size={15} color="var(--blue-500)" /> {t("qna_title")}
            </div>
            {!isOwner && (
              <div className="card card-condensed">
                <textarea
                  className="input"
                  placeholder={t("ask_owner_placeholder")}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  style={{ minHeight: 56 }}
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm btn-block"
                  style={{ marginTop: 8 }}
                  disabled={question.trim().length < 5 || askingNow}
                  onClick={submitQuestion}
                >
                  {askingNow ? t("sending_ellipsis") : t("ask_question")}
                </button>
              </div>
            )}
            {(qnaList ?? []).filter((q) => !q.answer).length > 0 && (
              <div className="col gap-10" style={{ marginTop: 10 }}>
                <div className="tiny semi muted">{t("waiting_for_answer")}</div>
                {[...(qnaList ?? [])].filter((q) => !q.answer).sort((a, c) => c.upvotes - a.upvotes).map((q) => (
                  <div key={q.id} className="card card-condensed row gap-10">
                    {isOwner ? (
                      <div
                        className="col center"
                        style={{ gap: 2, flexShrink: 0, color: "var(--ink-400)", cursor: "default", minWidth: 44, minHeight: 44, justifyContent: "center" }}
                        aria-label={`${q.upvotes} upvotes`}
                      >
                        <ThumbsUp size={16} weight="regular" />
                        <span className="tiny semi">{q.upvotes}</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="col center"
                        onClick={() => toggleQuestionUpvote(q)}
                        aria-pressed={q.upvoted}
                        aria-label={`Upvote question (${q.upvotes} upvotes)`}
                        style={{
                          gap: 2,
                          flexShrink: 0,
                          color: q.upvoted ? "var(--brand-700)" : "var(--ink-400)",
                          cursor: "pointer",
                          minWidth: 44,
                          minHeight: 44,
                          justifyContent: "center",
                          background: "transparent",
                          border: "none",
                          padding: 0,
                        }}
                      >
                        <ThumbsUp size={16} weight={q.upvoted ? "fill" : "regular"} />
                        <span className="tiny semi">{q.upvotes}</span>
                      </button>
                    )}
                    <div className="grow">
                      <div className="row between">
                        <span className="semi small">{q.askerName}</span>
                        <span className="tiny muted">{q.askedAt}</span>
                      </div>
                      <p className="small" style={{ marginTop: 4 }}>{q.question}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {(qnaList ?? []).filter((q) => q.answer).length > 0 && (
              <div className="col gap-10" style={{ marginTop: 14 }}>
                {(qnaList ?? []).filter((q) => q.answer).map((q) => (
                  <div key={q.id} className="card card-condensed">
                    <div className="row between">
                      <span className="semi small">{q.askerName}</span>
                      <span className="tiny muted">{q.askedAt}</span>
                    </div>
                    <p className="small" style={{ marginTop: 4 }}>{q.question}</p>
                    <div className="card card-condensed" style={{ marginTop: 8, background: "var(--brand-50)", border: "none" }}>
                      <div className="tiny semi row gap-4" style={{ color: "var(--brand-700)", marginBottom: 2, alignItems: "center" }}>
                        <BadgeCheck size={12} /> {t("verified_answer")}
                      </div>
                      <p className="small">{q.answer}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>}
        </div>
      );
    }

    if (activeTab === "reviews") {
      return (
        <div id="biz-panel-reviews" role="tabpanel" aria-labelledby="biz-tab-reviews" className="pf-tab-panel page-pad col gap-14" style={{ paddingTop: 14 }}>
          {!isOwner && (
            <button type="button" className="btn btn-outline btn-block" onClick={() => setReviewing(true)}>
              <Star size={16} /> {t("write_review")}
            </button>
          )}
          <div className="card row gap-16" style={{ padding: 18 }}>
            <div className="col center">
              <span className="bold" style={{ fontSize: 34, lineHeight: 1 }}>{b.ratingAvg}</span>
              <StarRow value={b.ratingAvg} size={13} />
              <span className="tiny muted" style={{ marginTop: 2 }}>{b.ratingCount} {t("ratings_suffix")}</span>
            </div>
            <div className="grow col gap-4">
              {[5, 4, 3, 2, 1].map((s) => {
                const total = reviews.length;
                const pct = total === 0 ? 0 : Math.round((reviews.filter((rv) => Math.round(rv.rating) === s).length / total) * 100);
                return (
                  <div key={s} className="row gap-6 tiny">
                    <span style={{ width: 8 }}>{s}</span>
                    <Star size={10} fill="var(--amber-500)" strokeWidth={0} />
                    <div style={{ flex: 1, height: 6, background: "var(--ink-100)", borderRadius: 6, overflow: "hidden" }}>
                      <div style={{ width: `${pct}%`, height: "100%", background: "var(--amber-500)" }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          {reviews.length === 0 && (
            <EmptyState emoji="⭐" title={t("no_reviews_yet")} text={t("be_first_review")} />
          )}
          {reviews.map((rv) => (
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
                    <div className="tiny semi" style={{ color: "var(--brand-700)" }}>{b.name} (Owner reply)</div>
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
      <div id="biz-panel-mine" role="tabpanel" aria-labelledby="biz-tab-mine" className="pf-tab-panel page-pad col gap-10" style={{ paddingTop: 14 }}>
        {mineRows.length === 0 ? (
          <EmptyState emoji="🧾" title={t("nothing_here_yet")} text={t("biz_mine_empty_desc")} />
        ) : (
          mineRows.map((row) => {
            if (row.kind === "appointment") {
              if (isOrderActivity(row.apt)) {
                return (
                  <CompactOrderCard
                    key={`a:${row.apt.id}`}
                    apt={row.apt}
                    titleMode="items"
                    hideViewShop
                    alwaysShowActions
                    onRebook={reorderFromMine}
                    onPay={(a) => setPayingApt(a)}
                    onViewInDeals={(a) => nav(myDealsOrderUrl(a))}
                  />
                );
              }
              const aptWhen = formatOrderDateTime(
                row.apt.scheduledForISO || row.apt.createdAtISO,
                lang,
                t,
                { dateLabel: row.apt.dateLabel, timeLabel: row.apt.timeLabel }
              );
              return (
                <div key={`a:${row.apt.id}`} className="card col gap-8" style={{ padding: 14 }}>
                  <div className="row between">
                    <div>
                      <div className="bold small">{row.apt.packageName || "Appointment"}</div>
                      <div className="tiny muted row gap-4 center-v" style={{ marginTop: 2 }}>
                        <CalendarIcon label={aptWhen} />
                      </div>
                    </div>
                    <span
                      className={`badge ${
                        row.apt.status === "ACCEPTED" || row.apt.status === "COMPLETED" ? "badge-green"
                        : row.apt.status === "REJECTED" || row.apt.status === "CANCELLED" || row.apt.status === "NO_SHOW" ? "badge-gray"
                        : "badge-purple"
                      }`}
                      style={{ fontSize: 10, padding: "3px 9px", flexShrink: 0 }}
                    >
                      {row.apt.status === "ACCEPTED" ? "CONFIRMED" : row.apt.status.replace("_", " ")}
                    </span>
                  </div>
                  {row.apt.paymentStatus && row.apt.paymentStatus !== "UNPAID" && (
                    <div style={{ background: "var(--ink-50)", border: "1px solid var(--line)", borderRadius: 8, padding: "8px 10px" }}>
                      <PaymentStatusCard
                        variant="inline"
                        paymentStatus={row.apt.paymentStatus}
                        paymentMethod={row.apt.paymentMethod}
                        paymentAmount={row.apt.paymentAmount}
                        paymentReference={row.apt.paymentReference}
                        claimantName="You"
                        viewerIsPayer
                      />
                    </div>
                  )}
                  <button type="button" className="tiny semi" style={{ color: "var(--brand-700)", alignSelf: "flex-start" }} onClick={() => nav("/appointments")}>
                    {t("view_in_my_appointments")}
                  </button>
                </div>
              );
            }

            const qWhen = formatOrderDateTime(row.q.joinedAtISO, lang, t);
            return (
              <div key={`q:${row.q.tokenId}`} className="card col gap-8" style={{ padding: 14 }}>
                <div className="row between">
                  <div>
                    <div className="bold small">Live queue</div>
                    <div className="tiny muted row gap-6 center-v" style={{ marginTop: 2 }}>
                      <span className="row gap-4 center-v"><Users size={12} /> {row.q.partySize}</span>
                      {qWhen && <span>· {qWhen}</span>}
                    </div>
                  </div>
                  <span
                    className={`badge ${
                      row.q.status === "SERVED" ? "badge-gray"
                      : row.q.status === "CALLED" ? "badge-green"
                      : row.q.status === "WAITING" ? "badge-purple"
                      : "badge-gray"
                    }`}
                    style={{ fontSize: 10, padding: "3px 9px", flexShrink: 0 }}
                  >
                    {row.q.status === "WAITING" ? t("queue_status_waiting") : row.q.status === "CALLED" ? t("queue_status_called") : row.q.status === "SERVED" ? t("queue_status_served") : row.q.status === "LEFT" ? t("queue_status_left") : t("closed_status")}
                  </span>
                </div>
                {row.q.paymentStatus && row.q.paymentStatus !== "UNPAID" && (
                  <div style={{ background: "var(--ink-50)", border: "1px solid var(--line)", borderRadius: 8, padding: "8px 10px" }}>
                    <PaymentStatusCard
                      variant="inline"
                      paymentStatus={row.q.paymentStatus}
                      paymentMethod={row.q.paymentMethod}
                      paymentAmount={row.q.paymentAmount}
                      paymentReference={row.q.paymentReference}
                      claimantName="You"
                      viewerIsPayer
                    />
                  </div>
                )}
                <button type="button" className="tiny semi" style={{ color: "var(--brand-700)", alignSelf: "flex-start" }} onClick={() => nav("/queues")}>
                  {t("view_in_my_queues")}
                </button>
              </div>
            );
          })
        )}
      </div>
    );
  };

  const showTopVisitorSocial = !preview;
  const topBarSharedProps = {
    variant: "business" as const,
    title: b.name,
    isVerified: b.isVerified,
    badgeLabel: preview ? t("business_profile_customer_preview") : undefined,
    ambient,
    backMode: backMode as "pop" | "manage-link" | "none",
    backTo: profilePath,
    backAriaLabel: preview ? t("business_profile_back") : t("back_word"),
    showVisitorSocial: showTopVisitorSocial,
    showSaveActions: !isOwner,
    saved,
    onShare: () => setShare(true),
    onOpenList: () => setAddList(true),
    onToggleFavorite: () => toggleBookmark("BUSINESS", b.id),
    onOpenMore: () => setMoreOpen(true),
    ownerToolbarActions: ownerView ? toolbarActions : undefined,
  };

  return (
    <div
      className={screenClass}
      style={{ paddingTop: 0, paddingLeft: 0, paddingRight: 0 }}
      data-sf-persona="business"
      data-biz-theme={bizThemeKey === "generic" ? undefined : bizThemeKey}
    >
      {/* Mobile Storefront Showcase */}
      <div className={footer ? "mobile-only pf-mobile-shell" : "mobile-only pf-mobile-shell pf-mobile-shell--no-nav"}>
        <StorefrontTopBar {...topBarSharedProps} />

        <div
          className="screen-scroll"
          style={{ paddingBottom: !isOwner && canOrder && cartCount > 0 ? "calc(96px + var(--safe-area-bottom))" : 24 }}
        >
          <BusinessHeaderCard {...headerProps} />

          {renderUnresolvedPaymentBanner(true)}
          {renderLiveQueueBanner(true)}

          {postsOn && <ProfileHighlights
            highlights={highlights}
            canCreate={isOwner && !preview}
            onCreate={openBusinessStoryComposer}
            emptyHint={t("biz_highlights_hint")}
            onSelect={(i) => {
              if (preview) {
                setViewingPhotos({
                  photos: highlights.map((story) => ({ url: story.image, caption: story.caption })),
                  startIndex: i,
                });
              } else {
                setStoryViewer({ stories: highlights, index: i });
              }
            }}
          />}

          {(!isOwner || preview) && bookingsOn && (
            <div className="page-pad" style={{ paddingTop: 8, paddingBottom: 4 }}>
              <RegularVisitOffer
                targetType="BUSINESS"
                targetId={b.id}
                targetName={b.name}
                services={catalogOn ? b.catalog.map((item) => ({ id: item.id, name: item.name })) : []}
                disabled={preview}
              />
            </div>
          )}
          <div data-sf-scroll="business-sections">
            <ProfileTabs
              activeTab={activeTab}
              onChange={setTab}
              tabs={tabItems}
              scrollable
              panelPrefix="biz"
              ariaLabel={t("business_profile_sections")}
            />
          </div>

          {renderTabBody()}

          {!isOwner && (
            <div className="page-pad" style={{ paddingTop: 8 }}>
              <button type="button" className="row gap-6 tiny muted center" style={{ width: "100%", padding: 10 }} onClick={() => setReport(true)}>
                <Flag size={13} /> {t("report_business")}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Desktop 2-Column Storefront Showcase */}
      <div className="desktop-only pf-desktop-wrap">
        <StorefrontTopBar isDesktop {...topBarSharedProps} />

        <div className="pf-desktop-grid">
          <div className="pf-desktop-left">
            <BusinessHeaderCard isDesktop {...headerProps} />
          </div>

          <div className="pf-desktop-right">
            {renderUnresolvedPaymentBanner(false)}
            {renderLiveQueueBanner(false)}

            {postsOn && <ProfileHighlights
              isDesktop
              highlights={highlights}
              canCreate={isOwner && !preview}
              onCreate={openBusinessStoryComposer}
              emptyHint={t("biz_highlights_hint")}
              onSelect={(i) => {
                if (preview) {
                  setViewingPhotos({
                    photos: highlights.map((story) => ({ url: story.image, caption: story.caption })),
                    startIndex: i,
                  });
                } else {
                  setStoryViewer({ stories: highlights, index: i });
                }
              }}
            />}

            {(!isOwner || preview) && bookingsOn && (
              <div className="page-pad" style={{ paddingTop: 8, paddingBottom: 4 }}>
                <RegularVisitOffer
                  targetType="BUSINESS"
                  targetId={b.id}
                  targetName={b.name}
                  services={catalogOn ? b.catalog.map((item) => ({ id: item.id, name: item.name })) : []}
                  disabled={preview}
                />
              </div>
            )}
            <div className="card pf-desktop-showcase">
              <div data-sf-scroll="business-sections">
                <ProfileTabs
                  isDesktop
                  activeTab={activeTab}
                  onChange={setTab}
                  tabs={tabItems}
                  scrollable
                  panelPrefix="biz"
                  ariaLabel={t("business_profile_sections")}
                />
              </div>
              {renderTabBody()}
            </div>

            {!isOwner && (
              <button type="button" className="row gap-6 tiny muted center" style={{ padding: 6 }} onClick={() => setReport(true)}>
                <Flag size={13} /> {t("report_business")}
              </button>
            )}
          </div>
        </div>
      </div>

      {footer}

      {!isOwner && canOrder && cartCount > 0 && (
        <div className="storefront-cart-bar">
          <button
            type="button"
            className="btn btn-green btn-block storefront-cart-cta"
            onClick={() => {
              haptics.selection();
              setCartSheet(true);
            }}
          >
            <div className="col" style={{ alignItems: "flex-start", gap: 1, minWidth: 0, textAlign: "left" }}>
              <span className="bold" style={{ fontSize: 14 }}>
                {cartCount} {cartCount > 1 ? t("items_word") : t("item_word")} • {inr(cartTotal)}
              </span>
              <span style={{ fontSize: 11, opacity: 0.92, fontWeight: 500 }}>
                {t("cart_pay_options_hint")}
              </span>
            </div>
            <span className="row gap-6 center-v bold" style={{ flexShrink: 0, fontSize: 14 }}>
              <Wallet size={15} />
              <span>{t("cart_pay_checkout")}</span>
              <ArrowRight size={15} />
            </span>
          </button>
        </div>
      )}

      {!isOwner && (
        <StorefrontMoreSheet
          isOpen={moreOpen}
          onClose={() => setMoreOpen(false)}
          title={b.name}
          onShare={() => setShare(true)}
          onAddToList={() => setAddList(true)}
          notifyOption={{ active: notifying, onToggle: () => toggleNotify(notifyKey) }}
          reportLabel={t("report_business")}
          onReport={() => setReport(true)}
        />
      )}

      {cartSheet && canOrder && (
        <CartCheckoutSheet
          businessId={b.id}
          businessName={b.name}
          businessUpiId={b.upiId}
          itemCount={cartCount}
          total={cartTotal}
          summary={cartSummary()}
          items={cartLineItems()}
          canBuyInPlace={paymentsOn && sfActions.isCommerce && sfActions.canPickup}
          canPickupLater={sfActions.isCommerce && sfActions.canPickup}
          onSchedule={() => { setCartSheet(false); checkout(); }}
          onDelivery={sfActions.canDeliver ? () => { setCartSheet(false); checkout(true); } : undefined}
          onPaid={() => { setCart({}); refetchMyAppointments(); }}
          onViewStatus={() => nav("/appointments")}
          onOpenSupport={() => nav("/support?tab=contact")}
          onClose={() => setCartSheet(false)}
        />
      )}

      {payingApt && (
        <PaymentSheet
          appointment={payingApt}
          businessUpiId={b.upiId ?? null}
          businessName={b.name}
          onPaid={refetchMyAppointments}
          onViewStatus={() => nav("/appointments")}
          onOpenSupport={() => nav("/support?tab=contact")}
          onClose={() => setPayingApt(null)}
        />
      )}
      {payingQueueTokenId && (
        <QueuePaymentSheet
          tokenId={payingQueueTokenId}
          businessId={b.id}
          businessName={b.name}
          businessUpiId={b.upiId ?? null}
          dayNo={myQueueEntries?.find((q) => q.tokenId === payingQueueTokenId)?.dayNo}
          onPaid={refetchMyQueues}
          onViewStatus={() => nav("/queues")}
          onOpenSupport={() => nav("/support?tab=contact")}
          onClose={() => setPayingQueueTokenId(null)}
        />
      )}
      {walkInEligible && walkInPaying && (
        <WalkInPaySheet
          targetId={b.id}
          businessName={b.name}
          businessUpiId={b.upiId ?? null}
          catalog={b.catalog}
          operation={resolveWalkInPaymentOperation(b)}
          initialCart={unresolvedDraft?.items?.length ? Object.fromEntries(unresolvedDraft.items.map((it) => [it.catalogItemId, it.quantity])) : cart}
          onPaid={refetchMyAppointments}
          onViewStatus={() => nav("/appointments")}
          onOpenSupport={() => nav("/support?tab=contact")}
          onClose={() => setWalkInPaying(false)}
        />
      )}
      {customPayEligible && customPaying && (
        <CustomPaySheet
          targetType="BUSINESS"
          targetId={b.id}
          targetName={b.name}
          targetUpiId={b.upiId ?? null}
          onPaid={refetchMyAppointments}
          onViewStatus={() => nav("/appointments")}
          onOpenSupport={() => nav("/support?tab=contact")}
          onClose={() => setCustomPaying(false)}
        />
      )}

      {storyViewer && storyViewer.stories.length > 0 && (
        <StoryViewer
          stories={storyViewer.stories}
          startIndex={storyViewer.index}
          onChanged={refetchStories}
          onClose={() => setStoryViewer(null)}
        />
      )}
      {viewingPhotos && (
        <PhotoViewer photos={viewingPhotos.photos} startIndex={viewingPhotos.startIndex} onClose={() => setViewingPhotos(null)} />
      )}
      {report && <ReportSheet targetType="BUSINESS" targetId={b.id} name={b.name} onClose={() => setReport(false)} />}
      {share && (
        <ShareCard
          subjects={{
            kind: "business",
            id: b.id,
            viewerManages: manageableBusinessIds.includes(b.id),
            upiId: b.upiId,
            title: b.name,
            subtitle: b.subCategory,
            image: b.coverImage,
            meta: `${b.ratingCount > 0 ? `⭐ ${b.ratingAvg} (${b.ratingCount}) • ` : ""}${b.city}`,
          }}
          onClose={() => setShare(false)}
        />
      )}
      {addList && <AddToListSheet type="BUSINESS" id={b.id} onClose={() => setAddList(false)} />}
      {reviewing && (
        <ReviewSheet
          targetName={b.name}
          initialRating={myReview?.rating ?? 0}
          initialComment={myReview?.comment ?? ""}
          onSubmit={async (rating, comment) => {
            await businessService.addReview(b.id, rating, comment);
            refetch();
            refetchReviews();
            refetchMyReview();
          }}
          onClose={() => setReviewing(false)}
        />
      )}
      {scheduling && (
        <AppointmentSheet
          targetId={b.id}
          targetName={b.name}
          targetType="BUSINESS"
          availabilityNote={b.hours || DEFAULT_WORKING_HOURS}
          availableNow={evalRes.isOpenNow}
          packages={
            checkoutMode && schedulingPkg
              ? [schedulingPkg]
              : (catalogOn ? b.catalog ?? [] : [])
                  .filter((it) => it.stockStatus !== "OUT_OF_STOCK")
                  .map((it) => ({ id: it.id, name: it.name, price: it.salePrice ?? it.price }))
          }
          initialPackage={schedulingPkg}
          initialNotes={checkoutMode ? checkoutNotes : undefined}
          items={checkoutMode ? checkoutItems : undefined}
          paymentTiming={paymentsOn ? b.paymentTiming : undefined}
          payeeUpiId={paymentsOn ? b.upiId : undefined}
          depositPercent={paymentsOn ? b.depositPercent : undefined}
          outOfRange={outOfRange}
          deliveryEnabled={sfActions.canDeliver}
          initialFulfillmentType={checkoutDelivery ? "DELIVERY" : undefined}
          deliveryTime={b.deliveryTime}
          deliveryTerms={termsFromBusiness(b)}
          shopLat={b.lat}
          shopLng={b.lng}
          shopReachKm={b.broadcastRadius}
          vocabulary={{
            ...bizTheme.vocabulary,
            notesHeading: t(tradeCopy.notesLabel),
            notesPlaceholder: t(tradeCopy.notesPlaceholder),
          }}
          targetPackageKey={bizThemeKey}
          onBooked={() => {
            if (checkoutMode) setCart({});
            refetch();
            refetchMyAppointments();
          }}
          onClose={() => { setScheduling(false); setSchedulingPkg(null); setCheckoutMode(false); setCheckoutDelivery(false); setCheckoutNotes(""); setCheckoutItems(undefined); }}
        />
      )}
    </div>
  );
}

function CalendarIcon({ label }: { label: string }) {
  return (
    <span className="row gap-4 center-v">
      <Clock size={12} color="var(--brand-600)" />
      <span>{label}</span>
    </span>
  );
}
