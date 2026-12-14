import { useNavigate, useLocation, Link } from "react-router-dom";
import { Capacitor } from "@capacitor/core";
import { APK_DOWNLOAD_URL, APK_FILENAME } from "@/lib/apkDownload";
import { useApp } from "@/store";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { useI18n } from "@/lib/i18n";
import { displayName } from "@/lib/publicName";
import { PLACEHOLDER_AVATAR } from "@/lib/placeholders";
import { SafeImg } from "@/components/common";
import {
  Home, Map, Plus, Settings, Bell, LogOut,
  LayoutDashboard, LayoutGrid, Inbox, CalendarClock, ImageIcon,
  UserCircle, User, Users, Search, Wallet, Package
} from "@/components/Icons";
import RoleSwitcher from "@/components/RoleSwitcher";
import BrandLockup from "@/components/BrandLockup";
import { useAmbientTheme } from "@/features/ambient/useAmbientTheme";
import { contextHomePath } from "@/lib/contextHome";
import { effectivePartForLocation } from "@/lib/partNavigation";
import { useSidebarBusinessAccess } from "@/lib/businessAccess";
import { resolveBusinessToolVisibility } from "@/lib/businessTools";
import { DELIVERY_AGENT_ENABLED } from "@/lib/features";
import { hasSellerFeature, sellerToolFeature } from "@/lib/sellerFeatures";
import { useQuery } from "@/hooks/useApi";
import { businessService, deliveryService, notificationService, providerService } from "@/services";
import type { Business, Provider } from "@/types/marketplace";

function isNavItemActive(itemTo: string, exact: boolean | undefined, pathname: string, search: string): boolean {
  const [targetPath, targetSearch] = itemTo.split("?");
  if (targetSearch) {
    const targetParams = new URLSearchParams(targetSearch);
    const currentParams = new URLSearchParams(search);
    if (pathname !== targetPath) return false;
    for (const [key, val] of targetParams.entries()) {
      if (currentParams.get(key) !== val) return false;
    }
    return true;
  }

  if (targetPath === "/community-hub") {
    if (search.includes("view=deals")) return false;
    return pathname === "/community-hub";
  }

  if (targetPath === "/delivery" && exact) return pathname === targetPath && !new URLSearchParams(search).has("tab");

  if (exact) {
    return pathname === targetPath;
  }

  return pathname.startsWith(targetPath);
}

export default function DesktopSidebar() {
  const nav = useNavigate();
  const loc = useLocation();
  const { t } = useI18n();
  const {
    user,
    activeContext,
    chatUnread,
    notifUnread,
    signOut,
    manageableBusinessIds,
    ownedProviderId,
    isGuest
  } = useApp();
  const requireAuth = useRequireAuth();
  const ambient = useAmbientTheme();

  // Profile isolation: console routes and exclusively-personal routes resolve directly
  // from the URL so the sidebar never shows a stale hat after navigation or Back.
  // Shared routes fall back to the persisted activeContext.
  const effPart = effectivePartForLocation(activeContext, loc.pathname, loc.search);
  const effType = effPart.type;
  const effId = effPart.type === "business" || effPart.type === "provider" ? effPart.id : null;

  const isBusiness = effType === "business";
  const isProvider = effType === "provider";
  const isDelivery = effType === "delivery" && DELIVERY_AGENT_ENABLED;
  const businessAccess = useSidebarBusinessAccess(isBusiness ? effId : null, user.id);
  const sellerKind = isBusiness ? "business" : isProvider ? "provider" : null;
  const { data: seller } = useQuery<Business | Provider | undefined>(
    () => effId && sellerKind ? (sellerKind === "business" ? businessService.get(effId) : providerService.get(effId)) : Promise.resolve(undefined),
    [effId, sellerKind], effId && sellerKind ? `${sellerKind}:${effId}` : undefined,
  );
  const { data: unread } = useQuery(
    () => user.id ? notificationService.getUnreadBreakdown() : Promise.resolve(undefined),
    [user.id, notifUnread],
    user.id ? `notif:breakdown:${user.id}` : undefined,
  );
  const { data: activeDeliveries } = useQuery(
    () => DELIVERY_AGENT_ENABLED && user.id ? deliveryService.countMyActiveDeliveries() : Promise.resolve(0),
    [user.id],
    user.id && DELIVERY_AGENT_ENABLED ? `delivery:active-count:${user.id}` : undefined,
  );
  // "Can this user switch hats at all" — a delegated grant is a hat too, so
  // this is the manageable set, not the ownership set.
  const hasMultipleRoles = manageableBusinessIds.length > 0 || Boolean(ownedProviderId) || isDelivery || (activeDeliveries ?? 0) > 0;

  function goHome() {
    nav(contextHomePath({ type: effType, id: effId, name: activeContext.name }));
  }

  // Custom action sheet toggle or navigate to ask
  const handleCreateAction = requireAuth(() => {
    nav("/ask");
  }, "Sign in to ask your street");

  // Log out function
  const handleLogOut = async () => {
    if (await signOut()) nav("/", { replace: true });
  };

  // Build items based on active role
  const getNavItems = () => {
    if (isBusiness && effId) {
      const base = `/business/${effId}/manage`;
      const tools = businessAccess && resolveBusinessToolVisibility(businessAccess, DELIVERY_AGENT_ENABLED, seller as Business | undefined);
      return [
        { to: base, label: t("home"), icon: Home, exact: true },
        ...(tools ? [{ to: `${base}/dashboard`, label: t("nav_dashboard"), icon: LayoutDashboard }] : []),
        ...(tools?.owner ? [{ to: `${base}/profile`, label: t("profile"), icon: User }] : []),
        ...(tools?.residents ? [{ to: `${base}/residents`, label: t("console_pg_residents"), icon: Users }] : []),
        ...(tools?.catalog ? [
          { to: `${base}/store`, label: t("console_store_tools"), icon: LayoutGrid },
          { to: `${base}/catalog`, label: t("scope_catalog"), icon: LayoutGrid },
          { to: `${base}/bulk-deals`, label: t("console_bulk_deals"), icon: Package },
        ] : []),
        ...(tools?.leads ? [{ to: `${base}/inbox`, label: t("console_reachouts"), icon: Inbox }] : []),
        ...(tools?.appointments ? [{ to: `${base}/appointments`, label: t("nav_appointments"), icon: CalendarClock }] : []),
        ...(tools?.queue ? [{ to: `${base}/queue`, label: t("nav_queue"), icon: Plus }] : []),
        ...(tools?.liveDeliveries ? [{ to: `${base}/deliveries`, label: t("bdial_live_deliveries"), icon: Package }] : []),
        ...(tools?.myDeliveries ? [{ to: `${base}/my-deliveries`, label: t("console_my_deliveries"), icon: Package }] : []),
        { to: `/notifications?scope=BUSINESS&id=${effId}`, label: t("notifications"), icon: Bell, badge: unread?.byKey[`business:${effId}`] || undefined },
        ...(tools?.owner ? [
          { to: `${base}/payments`, label: t("bdial_payments"), icon: Wallet },
          { to: `${base}/settings`, label: t("settings"), icon: Settings },
        ] : []),
      ];
    }

    if (isProvider && effId && ownedProviderId === effId) {
      const base = `/provider/${effId}/manage`;
      return [
        { to: base, label: t("home"), icon: Home, exact: true },
        { to: `${base}/dashboard`, label: t("nav_dashboard"), icon: LayoutDashboard },
        { to: `${base}/jobs`, label: t("nav_jobs"), icon: CalendarClock },
        { to: `${base}/find-work`, label: t("nav_find_work"), icon: Search },
        { to: `${base}/money`, label: t("nav_money"), icon: Wallet },
        { to: `${base}/catalog`, label: t("pphub_services"), icon: LayoutGrid },
        { to: `/notifications?scope=PROVIDER&id=${effId}`, label: t("notifications"), icon: Bell, badge: unread?.byKey[`provider:${effId}`] || undefined },
        { to: `${base}/profile`, label: t("profile"), icon: User },
        { to: `${base}/settings`, label: t("settings"), icon: Settings },
      ];
    }

    if (isDelivery) {
      return [
        { to: "/delivery", label: t("home"), icon: Home, exact: true },
        { to: "/delivery?tab=active", label: "Active deliveries", icon: Package },
        { to: "/delivery?tab=assigned", label: "Assigned deliveries", icon: Inbox },
        { to: "/delivery?tab=history", label: "Delivery history", icon: CalendarClock },
        { to: "/notifications?scope=DELIVERY", label: t("notifications"), icon: Bell, badge: unread?.delivery || undefined },
      ];
    }

    // A guest only gets what they can actually open — listing Notifications /
    // My Queues / Profile / Settings would be four links that all bounce
    // straight to login. See GUEST_MODE_PLAN.md §3.
    if (isGuest) {
      return [
        { to: "/home", label: t("home") || "Home", icon: Home, exact: true },
        { to: "/explore", label: "Explore", icon: UserCircle },
        { to: "/map", label: t("map") || "Map", icon: Map },
        { to: "/community-hub?view=deals", label: "Bulk & group buys", icon: Package },
        { to: "/community-hub", label: "Community", icon: ImageIcon },
      ];
    }

    // Default Customer context
    return [
      { to: "/home", label: t("home") || "Home", icon: Home, exact: true },
      { to: "/explore", label: "Explore", icon: UserCircle },
      { to: "/map", label: t("map") || "Map", icon: Map },
      { to: "/community-hub?view=deals", label: "Bulk & group buys", icon: Package },
      { to: "/community-hub", label: "Community", icon: ImageIcon },
      { to: "/notifications", label: "Notifications", icon: Bell, badge: unread?.personal || undefined },
      { to: "/queues", label: "My Queues", icon: Plus },
      { to: "/profile", label: t("profile") || "Profile", icon: User },
      { to: "/settings", label: "Settings", icon: Settings },
    ];
  };

  const navItems = getNavItems().filter(({ to }) => {
    if (!sellerKind) return true;
    const segment = to.split("/manage/")[1]?.split(/[/?]/)[0] ?? "";
    if (segment === "appointments") {
      return (["bookings", "catalog", "delivery"] as const).some((feature) =>
        hasSellerFeature(seller, feature, Boolean(seller)));
    }
    const feature = sellerToolFeature(segment, sellerKind);
    return !feature || hasSellerFeature(seller, feature, feature !== "residents" && Boolean(seller));
  });

  return (
    <aside className="desktop-sidebar">
      {/* Brand Header — context-aware: business/provider tap goes to that
          console's own dashboard, not the customer app (see goHome() above). */}
      <div className="sidebar-brand" style={{ color: "var(--brand-600)" }}>
        <BrandLockup glow={ambient.lampGlow} size={19} onClick={goHome} />
      </div>

      {/* User Profile Card & Switcher — for a guest there's no identity to show
          and no hats to switch between, so this becomes the sign-in call to
          action instead of an avatar placeholder above a blank name. */}
      {isGuest ? (
        <div className="sidebar-profile-box">
          <div className="bold" style={{ fontSize: 14.5, color: "var(--ink-900)" }}>You're just looking</div>
          <div className="tiny muted" style={{ fontSize: 11.5, marginTop: 2, lineHeight: 1.45 }}>
            Sign in to book, message and post on your street.
          </div>
          <button
            className="btn btn-primary btn-sm btn-block"
            style={{ marginTop: 12 }}
            onClick={() => nav("/auth/phone")}
          >
            {t("sign_in") || "Sign in"}
          </button>
        </div>
      ) : (
        <div className="sidebar-profile-box">
          <div className="row gap-10">
            <SafeImg
              src={user.avatar || PLACEHOLDER_AVATAR}
              alt={user.name}
              className="sidebar-avatar"
              style={{ width: 36, height: 36, borderRadius: "50%", border: "2px solid var(--brand-100)" }}
            />
            <div className="col grow" style={{ minWidth: 0 }}>
              <div className="bold ellipsis" style={{ fontSize: 14.5, color: "var(--ink-900)" }}>
                {displayName(user.name)}
              </div>
              <div className="tiny muted ellipsis" style={{ fontSize: 11.5 }}>
                {isBusiness ? "Business Mode" : isProvider ? "Provider Mode" : isDelivery ? t("part_delivery") : user.area || "Customer"}
              </div>
            </div>
          </div>

          {/* Real dropdown — lists every hat (Personal + each owned business/provider),
              not just a binary back-and-forth toggle. */}
          {hasMultipleRoles && (
            <div style={{ marginTop: 12 }}>
              <RoleSwitcher />
            </div>
          )}
        </div>
      )}

      {/* Navigation List */}
      <nav className="sidebar-nav" aria-label="Main Navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = isNavItemActive(item.to, item.exact, loc.pathname, loc.search);
          return (
            // Link, not NavLink: NavLink also marks every item with the same path as current, ignoring the query.
            <Link
              key={item.to}
              to={item.to}
              className={`sidebar-nav-item ${isActive ? "active" : ""}`}
              aria-current={isActive ? "page" : undefined}
            >
              <Icon size={20} strokeWidth={isActive ? 2.5 : 2} aria-hidden="true" />
              <span className="grow text-left">{item.label}</span>
              {item.badge ? <span className="count-badge sidebar-badge">{item.badge}</span> : null}
            </Link>
          );
        })}
      </nav>

      {/* Action Buttons */}
      <div className="sidebar-actions">
        {/* Create FAB shortcut on desktop (only in customer view) */}
        {!isBusiness && !isProvider && (
          <button className="sidebar-create-btn" onClick={handleCreateAction}>
            <Plus size={18} strokeWidth={2.8} />
            <span>Post a Request</span>
          </button>
        )}

        {/* Download Android APK Button — web only; never shown inside the native app */}
        {!Capacitor.isNativePlatform() && (
          <a href={APK_DOWNLOAD_URL} download={APK_FILENAME} className="sidebar-download-btn">
            <span>🤖</span>
            <span>Download Android App</span>
          </a>
        )}
      </div>

      {/* Log out Footer — a guest has no session to end. */}
      {!isGuest && (
        <div className="sidebar-footer">
          <button className="sidebar-logout-btn" onClick={handleLogOut}>
            <LogOut size={18} />
            <span>Log out</span>
          </button>
        </div>
      )}
    </aside>
  );
}
