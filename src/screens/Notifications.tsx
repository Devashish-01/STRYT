import NotificationPermissionExplainer from "@/components/NotificationPermissionExplainer";
import RecentHatsNotifications from "@/components/RecentHatsNotifications";
import { useState, useEffect, useMemo, useRef } from "react";
import { useNavigate, useSearchParams, type NavigateFunction, type NavigateOptions } from "react-router-dom";
import { Store, Briefcase, MessageSquareText, FileText, HandshakeIcon, Tag, Bell, Users, PartyPopper, Megaphone, MapPin, MessageCircle, Flag, Search, BadgeCheck, Clock, Package, Heart, Sparkles, CheckCircle2, ChartBar, At, Mountains, Star, Ticket, Wallet, Shield, Settings } from "@/components/Icons";
import { notificationService, appointmentService, deliveryService, bulkService, locationService, customPaymentService, walletService, requestService } from "@/services";
import { openCalendarEvent } from "@/lib/calendarExport";
import { NOTIFICATION_PAGE_SIZE, type NotifScope } from "@/services/engagement/notificationService";
import { useQueryWithRealtime, invalidateQueryCacheByPrefix } from "@/hooks/useApi";
import { clearDeliveredNotifications, getPushDeliveryStatus, type PushDeliveryStatus } from "@/lib/pushNotifications";
import { ListSkeleton, ErrorView } from "@/components/states";
import { AppBar, EmptyState, PullToRefreshIndicator } from "@/components/common";
import { NoNotificationsIllustration } from "@/components/illustrations";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import NotificationRow from "@/components/NotificationRow";
import { useApp } from "@/store";
import type { NotificationType, AppNotification } from "@/types";
import { useI18n } from "@/lib/i18n";
import { formatDate } from "@/lib/format";
import { notificationActions } from "@/screens/notifications/actions";
import { errorMessage } from "@/lib/errorMessage";
import { haptics } from "@/lib/haptics";
import { usePartNavigation } from "@/hooks/usePartNavigation";
import type { Part } from "@/lib/partNavigation";
import { useAccountOptions } from "@/hooks/useAccountOptions";
import { track, EVENTS } from "@/lib/analytics";

const Handshake = HandshakeIcon as any;

/** Which slice of the user's notifications the list shows — everything, or one part of the app (personal, a shop, the provider, delivery). */
type FilterKey = "all" | "personal" | "delivery" | `business:${string}` | `provider:${string}`;

function scopeOfFilter(f: FilterKey): NotifScope | undefined {
  if (f === "all") return undefined;
  if (f === "personal") return { scope: "CUSTOMER" };
  if (f === "delivery") return { scope: "DELIVERY" };
  const i = f.indexOf(":");
  return { scope: f.slice(0, i) === "business" ? "BUSINESS" : "PROVIDER", id: f.slice(i + 1) };
}

const meta: Record<NotificationType, { icon: any; color: string; bg: string }> = {
  NEW_BUSINESS: { icon: Store, color: "var(--orange-500)", bg: "var(--orange-50)" },
  // Admin-only: something is waiting in the review queue (20260933).
  ADMIN_REVIEW_QUEUE: { icon: Shield, color: "var(--amber-700)", bg: "var(--amber-50)" },
  NEW_PROVIDER: { icon: Briefcase, color: "var(--green-500)", bg: "var(--green-100)" },
  NEW_PLACE: { icon: Mountains, color: "var(--brand-700)", bg: "var(--brand-100)" },
  NEARBY_REQUEST: { icon: MessageSquareText, color: "var(--brand-700)", bg: "var(--brand-100)" },
  PROPOSAL: { icon: FileText, color: "var(--blue-500)", bg: "var(--ink-100)" },
  AGREEMENT: { icon: Handshake, color: "var(--green-500)", bg: "var(--green-100)" },
  OFFER: { icon: Tag, color: "var(--pink-500)", bg: "var(--ink-50)" },
  ME_TOO: { icon: Users, color: "var(--green-500)", bg: "var(--green-100)" },
  GROUP_BUY_UNLOCKED: { icon: PartyPopper, color: "var(--orange-500)", bg: "var(--orange-50)" },
  QUOTE_BROADCAST: { icon: Megaphone, color: "var(--brand-400)", bg: "var(--brand-100)" },
  LOCATION_REQUEST: { icon: MapPin, color: "var(--brand-700)", bg: "var(--brand-100)" },
  LOCATION_APPROVED: { icon: MapPin, color: "var(--green-500)", bg: "var(--green-100)" },
  LOCATION_DENIED: { icon: MapPin, color: "var(--red-500)", bg: "var(--red-50)" },
  LOCATION_REVOKED: { icon: MapPin, color: "var(--ink-600)", bg: "var(--ink-100)" },
  COMMUNITY_COMMENT: { icon: MessageCircle, color: "var(--brand-700)", bg: "var(--brand-100)" },
  COMMUNITY_LIKE: { icon: Heart, color: "var(--red-500)", bg: "var(--red-50)" },
  COMMUNITY_RECOMMENDATION: { icon: Sparkles, color: "var(--green-500)", bg: "var(--green-100)" },
  COMMUNITY_RESOLVED: { icon: CheckCircle2, color: "var(--green-600)", bg: "var(--green-100)" },
  COMMUNITY_POLL_ENDED: { icon: ChartBar, color: "var(--blue-500)", bg: "var(--blue-100)" },
  COMMUNITY_MENTION: { icon: At, color: "var(--brand-700)", bg: "var(--brand-100)" },
  // Same family as COMMUNITY_COMMENT but a distinct icon — a direct reply is a
  // different (and more personal) event than a comment on your post.
  COMMUNITY_REPLY: { icon: MessageSquareText, color: "var(--brand-700)", bg: "var(--brand-100)" },
  COMMUNITY_COMMENT_REACTION: { icon: Heart, color: "var(--pink-500)", bg: "var(--ink-50)" },
  // Red on purpose: this is the one community notification that arrives
  // unrequested, so it has to read as "something is happening near you" and not
  // as another engagement ping.
  NEARBY_ALERT: { icon: Megaphone, color: "var(--red-600)", bg: "var(--red-100)" },
  REPORT_RESOLVED: { icon: Flag, color: "var(--ink-600)", bg: "var(--ink-100)" },
  STORY_REACTION: { icon: PartyPopper, color: "var(--pink-500)", bg: "var(--ink-50)" },
  SAVED_SEARCH_MATCH: { icon: Search, color: "var(--blue-500)", bg: "var(--ink-100)" },
  VERIFICATION_DECIDED: { icon: BadgeCheck, color: "var(--green-500)", bg: "var(--green-100)" },
  QUEUE_UPDATE: { icon: Users, color: "var(--blue-500)", bg: "var(--ink-100)" },
  APPOINTMENT: { icon: Clock, color: "var(--brand-600)", bg: "var(--brand-50)" },
  DELIVERY: { icon: Package, color: "var(--delivery-600)", bg: "var(--delivery-50)" },
  BUSINESS_ACCESS: { icon: Users, color: "var(--orange-500)", bg: "var(--orange-50)" },
  PROPOSAL_COUNTER: { icon: FileText, color: "var(--blue-500)", bg: "var(--ink-100)" },
  RATING: { icon: Star, color: "var(--amber-500)", bg: "var(--amber-50)" },
  RATING_REPLY: { icon: Star, color: "var(--amber-500)", bg: "var(--amber-50)" },
  BULK_DEAL_PLEDGE: { icon: Package, color: "var(--orange-500)", bg: "var(--orange-50)" },
  BULK_DEAL_DEPOSIT_CLAIMED: { icon: Package, color: "var(--amber-500)", bg: "var(--amber-50)" },
  BULK_DEAL_DEPOSIT_CONFIRMED: { icon: Package, color: "var(--green-500)", bg: "var(--green-100)" },
  BULK_DEAL_DEPOSIT_REJECTED: { icon: Package, color: "var(--red-500)", bg: "var(--red-50)" },
  // Ticket, not Package — this one means "your claim pass is ready", which is
  // the same object the pass modal and the Activity header icon already use.
  BULK_DEAL_UNLOCKED: { icon: Ticket, color: "var(--green-600)", bg: "var(--green-100)" },
  BULK_DEAL_REFUNDED: { icon: Package, color: "var(--ink-600)", bg: "var(--ink-100)" },
  BULK_DEAL_EXTENDED: { icon: Clock, color: "var(--amber-700)", bg: "var(--amber-50)" },
  LIVE_LOCATION: { icon: MapPin, color: "var(--accent-600)", bg: "var(--amber-100)" },
  CUSTOM_PAYMENT_RECEIVED: { icon: Wallet, color: "var(--amber-600)", bg: "var(--amber-50)" },
  CUSTOM_PAYMENT_CONFIRMED: { icon: Wallet, color: "var(--green-500)", bg: "var(--green-100)" },
  CUSTOM_PAYMENT_REJECTED: { icon: Wallet, color: "var(--red-500)", bg: "var(--red-50)" },
  PG_RESIDENT_INVITE: { icon: Users, color: "var(--blue-500)", bg: "var(--blue-100)" },
  PG_RENT_DUE: { icon: Wallet, color: "var(--amber-600)", bg: "var(--amber-50)" },
  PG_RENT_CLAIM: { icon: Wallet, color: "var(--blue-500)", bg: "var(--blue-100)" },
  PG_RENT_CONFIRMED: { icon: CheckCircle2, color: "var(--green-500)", bg: "var(--green-100)" },
  PG_TICKET: { icon: MessageCircle, color: "var(--brand-700)", bg: "var(--brand-100)" },
  QNA: { icon: MessageCircle, color: "var(--brand-700)", bg: "var(--brand-100)" },
  CHAT: { icon: MessageCircle, color: "var(--brand-700)", bg: "var(--brand-100)" },
  SYSTEM: { icon: Bell, color: "var(--ink-600)", bg: "var(--ink-100)" },
};

function iconFor(n: AppNotification) {
  // "It's your turn" is the single highest-urgency notification the app
  // sends — it means a customer's spot is about to expire — so it gets a
  // distinct green/bell treatment instead of the generic Users/blue every
  // other queue update shares.
  const isYourTurn = n.type === "QUEUE_UPDATE" && n.title.startsWith("It's your turn");
  return isYourTurn ? { icon: Bell, color: "var(--green-600)", bg: "var(--green-100)" } : (meta[n.type] ?? meta.SYSTEM);
}

type Section = { label: string; items: AppNotification[] };

/** Groups by calendar day (Today / Yesterday / an older weekday or date) —
 *  the same at-a-glance structure iOS/WhatsApp notification lists use so a
 *  long list doesn't read as one undifferentiated wall of rows. Weekday/date
 *  labels use the viewer's own language locale (via formatDate's
 *  LOCALE_BY_LANG), not a hardcoded "en-IN" — a Hindi/Marathi reader gets
 *  weekday names in their own script, not just the Today/Yesterday labels. */
function groupByDay(items: AppNotification[], lang: string, todayLabel: string, yesterdayLabel: string): Section[] {
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const today = startOfDay(new Date());
  const yesterday = today - 86_400_000;
  const sections = new Map<string, AppNotification[]>();

  for (const n of items) {
    const created = new Date(n.createdAt);
    const day = startOfDay(created);
    const label =
      day === today ? todayLabel
      : day === yesterday ? yesterdayLabel
      : day > today - 6 * 86_400_000 ? formatDate(n.createdAt, lang, { weekday: "long" })
      : formatDate(n.createdAt, lang, { day: "numeric", month: "short", year: created.getFullYear() === new Date().getFullYear() ? undefined : "numeric" });
    if (!sections.has(label)) sections.set(label, []);
    sections.get(label)!.push(n);
  }
  return Array.from(sections, ([label, items]) => ({ label, items }));
}

export default function Notifications() {
  const nav = useNavigate();
  const { showToast, user, refreshNotifBadges, offerNotificationPermission, notifExplainerPending,
    confirmNotifExplainer, dismissNotifExplainer } = useApp();
  const [explainPush, setExplainPush] = useState(false);
  useEffect(() => { void offerNotificationPermission(); }, [offerNotificationPermission]);
  const { t, lang } = useI18n();
  const [params, setParams] = useSearchParams();
  // Tapping a notification that belongs to another part of the app asks "Switch to X?" first instead of just going there.
  const { go, sheet: partSheet } = usePartNavigation();
  const { options } = useAccountOptions();
  const guardedNav = ((to: Parameters<NavigateFunction>[0], opts?: NavigateOptions) => {
    if (typeof to === "string") go(to, opts);
    else nav(to as never, opts);
  }) as NavigateFunction;

  // The feed opens scoped to the context that opened it (a specific business, a specific provider, the customer's
  // personal + system notifications), or unfiltered; the chips under the title move between those slices.
  const rawScope = params.get("scope");
  const paramId = params.get("id") ?? "";
  const urlFilter: FilterKey =
    rawScope === "BUSINESS" ? `business:${paramId}`
    : rawScope === "PROVIDER" ? `provider:${paramId}`
    : rawScope === "CUSTOMER" ? "personal"
    : rawScope === "DELIVERY" ? "delivery"
    : "all";
  const [filter, setFilter] = useState<FilterKey>(urlFilter);
  const [recentRequested, setRecentRequested] = useState(false);
  const recentOpen = recentRequested || params.get("recent") === "1";
  useEffect(() => { setFilter(urlFilter); }, [urlFilter]);
  const scope = scopeOfFilter(filter);
  const scopeKey = JSON.stringify([user.id, filter]);
  const scopeGeneration = useRef(0);
  const currentScope = useRef(scopeKey);
  currentScope.current = scopeKey;
  const chips = useMemo(() => {
    if (options.length < 2) return []; // only the personal side — nothing to filter between
    const list: { key: FilterKey; label: string }[] = [
      { key: "all", label: t("notif_filter_all") },
      { key: "personal", label: t("personal_word") },
    ];
    for (const o of options) {
      if (o.type === "business" && o.id) list.push({ key: `business:${o.id}`, label: o.name });
      else if (o.type === "provider" && o.id) list.push({ key: `provider:${o.id}`, label: o.name });
      else if (o.type === "delivery") list.push({ key: "delivery", label: t("part_delivery") });
    }
    return list;
  }, [options, t]);
  const [pushStatus, setPushStatus] = useState<PushDeliveryStatus | null>(null);
  // Once the user opens Notifications, any queued OS tray banners have been seen — clear them here rather than
  // blindly wiping the tray whenever any screen enters foreground.
  useEffect(() => {
    void clearDeliveredNotifications();
    void getPushDeliveryStatus().then((s) => setPushStatus(s)).catch(() => {});
  }, []);

  const { data: breakdown } = useQueryWithRealtime(
    () => (user.id ? notificationService.getUnreadBreakdown() : Promise.resolve({ all: 0, personal: 0, delivery: 0, byKey: {} as Record<string, number> })),
    "notifications",
    [user.id],
    user.id ? `user_id=eq.${user.id}` : undefined,
    `notif:breakdown:${user.id || "guest"}`,
  );

  const badgeCacheKey =
    scope?.scope === "BUSINESS" ? `notif:business:${scope.id}`
    : scope?.scope === "PROVIDER" ? `notif:provider:${scope.id}`
    : scope?.scope === "DELIVERY" ? "notif:delivery"
    : "notif:customer";

  // Clear every notification cache key (lists, per-hat counts, home/profile/console badges) in one sweep
  // and kick the global badge counter so Home / Profile / Delivery / Consoles update immediately.
  const invalidateBadges = () => {
    invalidateQueryCacheByPrefix("notif:");
    refreshNotifBadges();
  };
  const subtitle = scope?.scope === "BUSINESS" ? t("for_this_business")
    : scope?.scope === "PROVIDER" ? t("for_this_service")
    : scope?.scope === "DELIVERY" ? t("part_delivery")
    : scope?.scope === "CUSTOMER" ? t("personal_word") : undefined;

  const { data, loading, error, refetch } = useQueryWithRealtime(
    () => notificationService.list(scope),
    "notifications",
    [scopeKey, user.id],
    user.id ? `user_id=eq.${user.id}` : undefined,
    `notif:list:${scopeKey}:${user.id || "guest"}`,
  );
  const [items, setItems] = useState<AppNotification[]>([]);
  // Pages older than the newest 50, kept separately so a realtime refetch of the first page doesn't drop them.
  const [older, setOlder] = useState<AppNotification[]>([]);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [noMoreOlder, setNoMoreOlder] = useState(false);
  const [exitingIds, setExitingIds] = useState<Set<string>>(new Set());
  // Booking being declined from its notification — held while the owner types
  // an optional reason, which the customer sees in their "Booking declined".
  const [declining, setDeclining] = useState<{ n: AppNotification; aptId: string } | null>(null);
  const [declineNote, setDeclineNote] = useState("");

  // Ids marked read locally whose UPDATE may not have committed yet. A
  // realtime refetch triggered by ANY notifications change (an unrelated
  // insert is enough — a DB trigger fires on every one) used to land between
  // the optimistic flip and the commit, and `setItems(data)` would blind-
  // overwrite the row back to unread. Merging against this set keeps the tap
  // sticky; entries are dropped once the server agrees.
  const locallyReadRef = useRef<Set<string>>(new Set());

  const firstPage = useRef<AppNotification[]>([]);
  const pagingStarted = useRef(false);
  useEffect(() => {
    firstPage.current = [];
    pagingStarted.current = false;
    locallyReadRef.current.clear();
    setItems([]);
    setOlder([]);
    setLoadingOlder(false);
    setNoMoreOlder(false);
    return () => { scopeGeneration.current += 1; };
  }, [scopeKey]);

  useEffect(() => {
    if (!data) return;
    const boundary = data[data.length - 1];
    if (pagingStarted.current && data.length === NOTIFICATION_PAGE_SIZE && boundary) {
      const pushedOut = firstPage.current.filter((n) => {
        if (!boundary.createdAt) return !n.createdAt && n.id < boundary.id;
        return !n.createdAt || n.createdAt < boundary.createdAt ||
          (n.createdAt === boundary.createdAt && n.id < boundary.id);
      });
      if (pushedOut.length) setOlder((p) => {
        const ids = new Set(p.map((n) => n.id));
        return [...pushedOut.filter((n) => !ids.has(n.id)), ...p];
      });
    }
    firstPage.current = data;
    setItems(
      data.map((n) => {
        if (n.isRead) {
          locallyReadRef.current.delete(n.id); // server caught up
          return n;
        }
        return locallyReadRef.current.has(n.id) ? { ...n, isRead: true } : n;
      }),
    );
  }, [data]);

  const { containerRef, pullDistance, refreshing, threshold } = usePullToRefresh<HTMLDivElement>(refetch);

  // A realtime refetch rebuilds the first page; anything already loaded below it stays.
  const visible = useMemo(() => {
    const seen = new Set(items.map((n) => n.id));
    return [...items, ...older.filter((n) => !seen.has(n.id))];
  }, [items, older]);
  const sections = useMemo(() => groupByDay(visible, lang, t("today_word"), t("yesterday_word")), [visible, lang, t]);
  const canLoadOlder = !noMoreOlder && visible.length >= NOTIFICATION_PAGE_SIZE;

  async function loadOlder() {
    const oldest = visible[visible.length - 1];
    if (!oldest || loadingOlder) return;
    setLoadingOlder(true);
    pagingStarted.current = true;
    const generation = scopeGeneration.current;
    const isCurrent = () => generation === scopeGeneration.current && currentScope.current === scopeKey;
    try {
      const page = await notificationService.list(scope, oldest);
      if (!isCurrent()) return;
      if (page.length < NOTIFICATION_PAGE_SIZE) setNoMoreOlder(true);
      setOlder((p) => {
        const seen = new Set([...p, ...items].map((n) => n.id));
        return [...p, ...page.filter((n) => !seen.has(n.id))];
      });
    } catch {
      if (isCurrent()) showToast(t("couldnt_load"));
    } finally {
      if (isCurrent()) setLoadingOlder(false);
    }
  }
  const hasUnread = visible.some((n) => !n.isRead);

  function open(n: AppNotification) {
    track(EVENTS.NOTIFICATION_OPENED, { notification_type: n.type, is_push: false });
    if (!n.isRead) {
      invalidateBadges();
      locallyReadRef.current.add(n.id);
      setItems((p) => p.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)));
      setOlder((p) => p.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)));
      notificationService.markRead(n.id).catch(() => {
        // Persisting failed — undo the optimistic read rather than leave the
        // row looking read forever against a server that still says unread.
        locallyReadRef.current.delete(n.id);
        setItems((p) => p.map((x) => (x.id === n.id ? { ...x, isRead: false } : x)));
        setOlder((p) => p.map((x) => (x.id === n.id ? { ...x, isRead: false } : x)));
        refetch();
        showToast("Couldn't mark as read — try again");
      });
    }
    if (n.deepLink) guardedNav(n.deepLink);
  }

  // Optimistic remove with a brief collapse animation, reverting + toasting
  // if the delete fails server-side (design-principles §6: optimistic +
  // revert + toast for every write).
  function remove(n: AppNotification) {
    const wasAt = items.findIndex((x) => x.id === n.id);
    setExitingIds((s) => new Set(s).add(n.id));
    setTimeout(() => {
      setItems((p) => p.filter((x) => x.id !== n.id));
      setOlder((p) => p.filter((x) => x.id !== n.id));
      setExitingIds((s) => {
        const next = new Set(s);
        next.delete(n.id);
        return next;
      });
    }, 220);
    if (!n.isRead) invalidateBadges();
    notificationService.remove(n.id).catch(() => {
      // Back where it was, not at the end — appending it broke the day grouping it belongs to (NOTIF-6).
      if (wasAt >= 0) {
        setItems((p) => {
          if (p.some((x) => x.id === n.id)) return p;
          const next = [...p];
          next.splice(Math.min(wasAt, next.length), 0, n);
          return next;
        });
      } else {
        setOlder((p) => (p.some((x) => x.id === n.id) ? p : [n, ...p]));
      }
      showToast("Couldn't delete — try again");
    });
  }

  const updateAllRows: typeof setItems = (updater) => {
    setItems(updater);
    setOlder(updater);
  };

  async function handleAction(action: string, meta: any, n: AppNotification) {
    const run = notificationActions[action];
    if (!run) return;
    await run({ n, meta, nav: guardedNav, showToast, t, setItems: updateAllRows, refetch, badgeCacheKey, setDeclining, setDeclineNote });
    invalidateBadges();
  }

  async function confirmDecline() {
    if (!declining) return;
    const { n, aptId } = declining;
    const note = declineNote.trim();
    setDeclining(null);
    updateAllRows((p) =>
      p.map((x) =>
        x.id === n.id
          ? {
              ...x,
              isRead: true,
              metadata: {
                ...x.metadata,
                statusPill: "Declined",
                tone: "danger",
                actions: [],
              },
            }
          : x
      )
    );
    if (!n.isRead) void notificationService.markRead(n.id);
    try {
      // No note → the customer gets the server's "Try another slot." wording.
      await appointmentService.updateStatus(aptId, "REJECTED", note || undefined);
      showToast(t("notif_apt_declined_toast"));
      invalidateBadges();
    } catch (err) {
      showToast(errorMessage(err, "Couldn't decline appointment"));
      refetch();
    }
  }

  return (
    <div className="screen screen-boxed">
      <AppBar
        title={t("notifications")}
        subtitle={subtitle}
        right={
          <div className="row gap-4 center-v">
            {hasUnread && (
              <button
                className="tiny semi"
                // 44px minimum touch target — it used to be text-height only, next to the back button (NOTIF-7).
                style={{ color: "var(--brand-700)", minHeight: 44, padding: "0 10px", background: "none", border: "none" }}
                onClick={() => {
                  const unreadIds = visible.filter((n) => !n.isRead).map((n) => n.id);
                  unreadIds.forEach((id) => locallyReadRef.current.add(id));
                  setItems((p) => p.map((n) => ({ ...n, isRead: true })));
                  setOlder((p) => p.map((n) => ({ ...n, isRead: true })));
                  invalidateBadges();
                  notificationService.markAllRead(scope).catch(() => {
                    if (currentScope.current !== scopeKey) return;
                    const unread = new Set(unreadIds);
                    unreadIds.forEach((id) => locallyReadRef.current.delete(id));
                    setItems((p) => p.map((n) => unread.has(n.id) ? { ...n, isRead: false } : n));
                    setOlder((p) => p.map((n) => unread.has(n.id) ? { ...n, isRead: false } : n));
                    refetch();
                    showToast("Couldn't mark all as read — try again");
                  });
                }}
              >
                {t("mark_all_read")}
              </button>
            )}
            <button
              type="button"
              className="icon-btn"
              aria-label={t("notif_delivery_section")}
              style={{ width: 40, height: 40, color: "var(--ink-700)" }}
              onClick={() => nav("/settings/notifications")}
            >
              <Settings size={18} />
            </button>
          </div>
        }
      />
      {explainPush && notifExplainerPending && (
        <NotificationPermissionExplainer
          onConfirm={() => { setExplainPush(false); confirmNotifExplainer(); }}
          onClose={() => { setExplainPush(false); dismissNotifExplainer(); }}
        />
      )}
      {pushStatus && (pushStatus.permission === "denied" || pushStatus.channelBlocked || pushStatus.channelSilent || pushStatus.permission === "prompt") && (
        <div style={{ padding: "8px 16px 0", flexShrink: 0 }}>
          <div className="card card-condensed row between center-v gap-8" style={{ padding: "8px 12px", background: "var(--amber-50)", borderColor: "var(--amber-200)" }}>
            <span className="tiny semi" style={{ color: "var(--amber-900)" }}>
              {pushStatus.channelBlocked
                ? t("notif_status_channel_blocked")
                : pushStatus.channelSilent
                  ? t("notif_status_muted_channel")
                  : pushStatus.permission === "denied"
                    ? (pushStatus.platform === "web" ? t("notif_status_denied_web") : t("notif_status_channel_blocked"))
                    : t("notif_status_prompt")}
            </span>
            <button
              type="button"
              className="btn btn-outline btn-xs"
              style={{ flexShrink: 0, whiteSpace: "nowrap" }}
              onClick={() => notifExplainerPending && pushStatus.permission === "prompt"
                ? setExplainPush(true) : nav("/settings/notifications")}
            >
              {t("notif_enable_btn")}
            </button>
          </div>
        </div>
      )}
      {user.id && (
        <div className="hscroll" style={{ flexShrink: 0, gap: 8, padding: "8px 16px" }}>
          <button type="button" className="chip" onClick={() => setRecentRequested(true)}>Last 12 hours</button>
          {chips.length > 0 && (
            <div role="tablist" aria-label={t("notif_filter_label")} style={{ display: "flex", gap: 8, flexShrink: 0 }}>
              {chips.map((c) => {
                const chipUnread =
                  c.key === "all"
                    ? (breakdown?.all ?? 0)
                    : (breakdown?.byKey?.[c.key] ?? 0);
                return (
                  <button
                    key={c.key}
                    type="button"
                    role="tab"
                    aria-selected={filter === c.key}
                    className={`chip ${filter === c.key ? "active" : ""}`}
                    onClick={() => {
                      haptics.selection();
                      setFilter(c.key);
                      const next = new URLSearchParams(params);
                      if (c.key === "all") { next.delete("scope"); next.delete("id"); }
                      else if (c.key === "personal") { next.set("scope", "CUSTOMER"); next.delete("id"); }
                      else if (c.key === "delivery") { next.set("scope", "DELIVERY"); next.delete("id"); }
                      else if (c.key.startsWith("business:")) { next.set("scope", "BUSINESS"); next.set("id", c.key.slice(9)); }
                      else if (c.key.startsWith("provider:")) { next.set("scope", "PROVIDER"); next.set("id", c.key.slice(9)); }
                      setParams(next, { replace: true });
                    }}
                  >
                    <span>{c.label}</span>
                    {chipUnread > 0 && (
                      <span className="chip-count-pill">{chipUnread > 99 ? "99+" : chipUnread}</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
      {recentOpen && (
        <RecentHatsNotifications
          userId={user.id}
          onClose={() => {
            setRecentRequested(false);
            if (params.has("recent")) {
              const next = new URLSearchParams(params);
              next.delete("recent");
              setParams(next, { replace: true });
            }
          }}
          onOpen={(alert) => {
            void notificationService.markRead(alert.id).then(() => {
              invalidateBadges();
              refetch();
            }).catch(() => showToast("Couldn't mark as read"));
            let target: Part | undefined;
            if (alert.scope === "BUSINESS" && alert.entityId) target = { type: "business", id: alert.entityId };
            else if (alert.scope === "PROVIDER" && alert.entityId) target = { type: "provider", id: alert.entityId };
            else if (alert.scope === "DELIVERY") target = { type: "delivery" };
            else if (alert.scope === "CUSTOMER") target = { type: "customer" };
            go(/^\/(?!\/|\\)/.test(alert.deepLink) ? alert.deepLink : "/notifications", undefined, target);
          }}
        />
      )}
      <div ref={containerRef} className="screen-scroll">
        <PullToRefreshIndicator pullDistance={pullDistance} refreshing={refreshing} threshold={threshold} />
        {loading ? (
          <ListSkeleton count={4} />
        ) : error ? (
          <ErrorView error={error} onRetry={refetch} />
        ) : items.length === 0 ? (
          <EmptyState illustration={<NoNotificationsIllustration />} emoji="🔔" title={t("all_caught_up")} text={t("new_activity_desc")} />
        ) : (
          <div>
            {sections.map((section) => (
              <div key={section.label}>
                <div className="notif-section-label">{section.label}</div>
                {section.items.map((n, i) => {
                  const M = iconFor(n);
                  const Icon = M.icon;
                  const isYourTurn = n.type === "QUEUE_UPDATE" && n.title.startsWith("It's your turn");
                  return (
                    <div
                      key={n.id}
                      className={exitingIds.has(n.id) ? "notif-row-exit" : "notif-row-enter"}
                      style={{ animationDelay: exitingIds.has(n.id) ? undefined : `${Math.min(i, 8) * 30}ms` }}
                    >
                      <NotificationRow
                        type={n.type}
                        icon={<Icon size={20} color={M.color} />}
                        iconBg={M.bg}
                        iconColor={M.color}
                        title={n.title}
                        unread={!n.isRead}
                        preview={n.body}
                        time={n.time}
                        urgent={isYourTurn}
                        metadata={n.metadata}
                        onOpen={() => open(n)}
                        onDelete={() => remove(n)}
                        onAction={(action, meta) => handleAction(action, meta, n)}
                      />
                    </div>
                  );
                })}
              </div>
            ))}
            {canLoadOlder && (
              <div className="row center" style={{ padding: "14px 0 20px" }}>
                <button className="btn btn-outline btn-sm" disabled={loadingOlder} onClick={() => void loadOlder()}>
                  {loadingOlder ? t("loading") : t("load_older_notifications")}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {partSheet}

      {declining && (
        <div className="overlay" onClick={() => setDeclining(null)}>
          <div className="sheet col gap-14" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-grab" />
            <div className="bold" style={{ fontSize: 16 }}>{t("notif_apt_decline_title")}</div>
            <div className="tiny muted">{t("notif_apt_decline_hint")}</div>
            <textarea
              className="input"
              rows={3}
              placeholder={t("notif_apt_decline_placeholder")}
              value={declineNote}
              onChange={(e) => setDeclineNote(e.target.value)}
              style={{ fontSize: 13, padding: 10 }}
            />
            <div className="row gap-8 end">
              <button className="btn btn-ghost btn-sm" onClick={() => setDeclining(null)}>{t("back_word")}</button>
              <button className="btn btn-primary btn-sm" onClick={confirmDecline}>{t("notif_apt_decline")}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
