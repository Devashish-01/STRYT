import ProfileLoadError from "./components/ProfileLoadError";
import { Routes, Route, useLocation, useNavigate, useNavigationType, Navigate, Outlet, useParams } from "react-router-dom";
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { SidebarBusinessAccessContext, type SidebarBusinessAccess } from "./lib/businessAccess";
import UserProfileSheet from "./components/UserProfileSheet";
import DeliveryTrackingRunner from "./features/delivery-tracking/DeliveryTrackingRunner";
import BottomNav from "./components/BottomNav";
import OfflineBanner from "./components/OfflineBanner";
import NotificationPermissionExplainer from "./components/NotificationPermissionExplainer";
import { LiveShareProvider } from "./features/live-share/LiveShareProvider";
import { initNativeApp } from "./lib/nativeApp";
import LiveShareBanner from "./features/live-share/LiveShareBanner";
import DesktopSidebar from "./components/DesktopSidebar";
import BusinessAccessGuard from "./components/BusinessAccessGuard";
import BusinessManageLayout from "./components/BusinessManageLayout";
import RequireScope from "./components/RequireScope";
import RequireOwner from "./components/RequireOwner";
import RequireBusinessDeliveryMember from "./components/RequireBusinessDeliveryMember";
import ProviderAccessGuard from "./components/ProviderAccessGuard";
import RequireDeliveryAgent from "./components/RequireDeliveryAgent";
import PinGateSheet from "./components/PinGateSheet";
import { PartSwitchSheet } from "./components/PartSwitchSheet";
import BatteryOptimizationSheet from "./components/BatteryOptimizationSheet";
import StartupLocation from "./components/StartupLocation";
import SellerFeatureGuard from "./components/SellerFeatureGuard";
import RecentHatsNotifications from "./components/RecentHatsNotifications";
import type { LiveNotificationAlert } from "./store/useNotificationBadges";
import type { Part } from "./lib/partNavigation";
import LiveNotificationBanner from "./components/LiveNotificationBanner";
import RouteFallback from "./components/RouteFallback";
import { useApp } from "./store";
import { usePartNavigation } from "./hooks/usePartNavigation";
import { returnTo } from "./lib/returnTo";
import { notificationService } from "./services/engagement/notificationService";
import { contextHomePath } from "./lib/contextHome";
import { canGoBackInHat, isRestoredHistoryDocument, isStaleHatEntry, stampHatEntry } from "./lib/hatNavigation";
import { isPersonalOnlyRoute, partOfContext, partOfPath, samePart } from "./lib/partNavigation";
import { accountGate, isAuthCallbackUrl } from "./lib/machines/accountGate";
import { schedulePrefetch } from "./lib/prefetchRoutes";
import { useI18n, type Lang } from "./lib/i18n";
import { track, EVENTS } from "./lib/analytics";
import { Capacitor } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { StatusBar, Style } from "@capacitor/status-bar";

// Auth & onboarding
const Splash = lazy(() => import("./screens/Splash"));
const PhoneEntry = lazy(() => import("./screens/auth/PhoneEntry"));
const OtpVerify = lazy(() => import("./screens/auth/OtpVerify"));
const UserOnboard = lazy(() => import("./screens/auth/UserOnboard"));
const DeletionPending = lazy(() => import("./screens/auth/DeletionPending"));
const AccountSuspended = lazy(() => import("./screens/auth/AccountSuspended"));
const TermsAccept = lazy(() => import("./screens/auth/TermsAccept"));
const LegalIndex = lazy(() => import("./screens/legal/LegalIndex"));
const LegalDoc = lazy(() => import("./screens/legal/LegalDoc"));
const GuideIndex = lazy(() => import("./screens/guide/GuideIndex"));
const GuideDoc = lazy(() => import("./screens/guide/GuideDoc"));

// Core tabs
const Home = lazy(() => import("./screens/Home"));
const Explore = lazy(() => import("./screens/Explore"));
const Profile = lazy(() => import("./screens/Profile"));

// Discovery
const Search = lazy(() => import("./screens/Search"));
const MapView = lazy(() => import("./screens/MapView"));
const CategoryListing = lazy(() => import("./screens/CategoryListing"));
const AllCategories = lazy(() => import("./screens/AllCategories"));
const Notifications = lazy(() => import("./screens/Notifications"));
const Bookmarks = lazy(() => import("./screens/Bookmarks"));
const Followers = lazy(() => import("./screens/Followers"));
const MyQueues = lazy(() => import("./screens/MyQueues"));
// Settings is a tree, not a page: /account is the hub and each row below opens
// a screen whose title is that row's label. The old monolithic /settings page
// is gone — its route now redirects to the hub so existing links still work.
const NotificationSettings = lazy(() => import("./screens/settings/NotificationSettings"));
const PrivacySettings = lazy(() => import("./screens/settings/PrivacySettings"));
const MutedStories = lazy(() => import("./screens/settings/MutedStories"));
const DiscoverySettings = lazy(() => import("./screens/settings/DiscoverySettings"));
const LanguageSettings = lazy(() => import("./screens/settings/LanguageSettings"));
const SecuritySettings = lazy(() => import("./screens/settings/SecuritySettings"));
const LocationSettings = lazy(() => import("./screens/settings/LocationSettings"));
const DataSettings = lazy(() => import("./screens/settings/DataSettings"));
const Support = lazy(() => import("./screens/Support"));

// Detail
const BusinessDetail = lazy(() => import("./screens/business/BusinessDetail"));
const ProviderDetail = lazy(() => import("./screens/provider/ProviderDetail"));
const RequestDetail = lazy(() => import("./screens/requests/RequestDetail"));
const PlaceDetail = lazy(() => import("./screens/places/PlaceDetail"));
const CommunityActivity = lazy(() => import("./screens/CommunityActivity"));
const BulkDealsManager = lazy(() => import("./screens/business/manage/BulkDealsManager"));
const BulkDealDetail = lazy(() => import("./screens/business/manage/BulkDealDetail"));

// Pillar C flows
const AskCompose = lazy(() => import("./screens/requests/AskCompose"));
const SubmitProposal = lazy(() => import("./screens/requests/SubmitProposal"));
const AgreementScreen = lazy(() => import("./screens/requests/AgreementScreen"));
const Agreements = lazy(() => import("./screens/requests/Agreements"));
const RateScreen = lazy(() => import("./screens/requests/RateScreen"));
const MyAppointments = lazy(() => import("./screens/requests/MyAppointments"));

// Onboarding
const BusinessOnboard = lazy(() => import("./screens/business/BusinessOnboard"));
const ProviderOnboard = lazy(() => import("./screens/provider/ProviderOnboard"));
const ManageHub = lazy(() => import("./screens/ManageHub"));

// Chat
const ConversationList = lazy(() => import("./screens/chat/ConversationList"));
const ChatThread = lazy(() => import("./screens/chat/ChatThread"));

// Social & community
const CommunityHub = lazy(() => import("./screens/CommunityHub"));
const StoryCompose = lazy(() => import("./screens/StoryCompose"));
const CommunityCompose = lazy(() => import("./screens/CommunityCompose"));
const CommunityPostDetail = lazy(() => import("./screens/CommunityPostDetail"));
const Lists = lazy(() => import("./screens/Lists"));
const PublicProfile = lazy(() => import("./screens/PublicProfile"));
const ProfileEdit = lazy(() => import("./screens/ProfileEdit"));
const Achievements = lazy(() => import("./screens/Achievements"));

// Business console
const ManageDashboard = lazy(() => import("./screens/business/manage/ManageDashboard"));
const BusinessHome = lazy(() => import("./screens/business/manage/BusinessHome"));
const BusinessFeatures = lazy(() => import("./screens/business/manage/BusinessFeatures"));
const BusinessStoreHub = lazy(() => import("./screens/business/manage/BusinessStoreHub"));
const BusinessHub = lazy(() => import("./screens/business/manage/BusinessHub"));
const CatalogManager = lazy(() => import("./screens/business/manage/CatalogManager"));
const InventoryAlerts = lazy(() => import("./screens/business/manage/InventoryAlerts"));
const BusinessPortfolio = lazy(() => import("./screens/business/manage/BusinessPortfolio"));
const BusinessProfileHub = lazy(() => import("./screens/business/manage/BusinessProfileHub"));
const ProfileEditor = lazy(() => import("./screens/business/manage/ProfileEditor"));
const BroadcastRadius = lazy(() => import("./screens/business/manage/BroadcastRadius"));
const HoursEditor = lazy(() => import("./screens/business/manage/HoursEditor"));
const QueueManager = lazy(() => import("./screens/business/manage/QueueManager"));
const QnaManager = lazy(() => import("./screens/business/manage/QnaManager"));
const ReviewsManager = lazy(() => import("./screens/business/manage/ReviewsManager"));
const BusinessAppointments = lazy(() => import("./screens/business/manage/BusinessAppointments"));
const BusinessDeliveries = lazy(() => import("./screens/business/manage/BusinessDeliveries"));
const TeamMyDeliveries = lazy(() => import("./screens/business/manage/TeamMyDeliveries"));
const BusinessPayments = lazy(() => import("./screens/business/manage/BusinessPayments"));
const LeadsInbox = lazy(() => import("./screens/manage/LeadsInbox"));
const VerificationCenter = lazy(() => import("./screens/business/manage/VerificationCenter"));
const BusinessSettings = lazy(() => import("./screens/business/manage/BusinessSettings"));
const BusinessRequests = lazy(() => import("./screens/business/manage/BusinessRequests"));
const PgResidentsManager = lazy(() => import("./screens/business/manage/PgResidentsManager"));
const BusinessCommunity = lazy(() => import("./screens/ProfileCommunity"));
const MyStay = lazy(() => import("./screens/MyStay"));

// Provider console
const ProviderDashboard = lazy(() => import("./screens/provider/manage/ProviderDashboard"));
const ProviderHome = lazy(() => import("./screens/provider/manage/ProviderHome"));
const ProviderManageLayout = lazy(() => import("./features/provider-console/ProviderManageLayout"));
const ProviderOverviewLayout = lazy(() => import("./features/provider-console/ProviderOverviewLayout"));
const ProviderProfileHub = lazy(() => import("./screens/provider/manage/ProviderProfileHub"));
const ProviderProfileEditor = lazy(() => import("./screens/provider/manage/ProviderProfileEditor"));
const ProviderAvailability = lazy(() => import("./screens/provider/manage/ProviderAvailability"));
const ProviderCatalog = lazy(() => import("./screens/provider/manage/ProviderCatalog"));
const ProviderInventory = lazy(() => import("./screens/provider/manage/ProviderInventory"));
const ProviderPortfolio = lazy(() => import("./screens/provider/manage/ProviderPortfolio"));
const ProviderJobs = lazy(() => import("./screens/provider/manage/ProviderJobs"));
const ProviderFindWork = lazy(() => import("./screens/provider/manage/ProviderFindWork"));
const ProviderMoney = lazy(() => import("./screens/provider/manage/ProviderMoney"));
const ProviderSettings = lazy(() => import("./screens/provider/manage/ProviderSettings"));
const ProviderFeatures = lazy(() => import("./screens/provider/manage/ProviderFeatures"));
const ProviderVerification = lazy(() => import("./screens/provider/manage/ProviderVerification"));
const ProviderCommunity = lazy(() => import("./screens/provider/manage/ProviderCommunity"));

// Admin
const AdminPanel = lazy(() => import("./screens/admin/AdminPanel"));
const AdminLogin = lazy(() => import("./screens/admin/AdminLogin"));
const TrackingPage = lazy(() => import("./screens/TrackingPage"));
const SafetyHub = lazy(() => import("./screens/safety/SafetyHub"));
const EmergencyContacts = lazy(() => import("./screens/safety/EmergencyContacts"));
const MyActivity = lazy(() => import("./screens/MyActivity"));
const AccountSettings = lazy(() => import("./screens/AccountSettings"));
const BusinessAccess = lazy(() => import("./screens/BusinessAccess"));
const BusinessLogin = lazy(() => import("./screens/business/BusinessLogin"));

// Delivery agent console (Phase 2 — gated behind DELIVERY_AGENT_ENABLED via
// RequireDeliveryAgent, so the route is inert until the feature ships).
const DeliveryConsole = lazy(() => import("./screens/delivery/DeliveryConsole"));

// Society, Subscriptions, Pro upgrade, Neighborhood, Available Now, Wallet, Loyalty, Photos and Story were
// unrouted screens with no in-app link. Deleted in P12 (decision D3); git history holds them if one is ever wanted.

// Routes that show the bottom navigation bar
const TAB_ROUTES = ["/home", "/map", "/notifications", "/explore", "/chats", "/community-hub", "/profile"];

// Brief full-screen loader shown while the initial Supabase session resolves
function AuthSplash() {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 18,
        background: "linear-gradient(160deg, var(--brand-500) 0%, var(--brand-600) 55%, var(--brand-900) 100%)",
        color: "#fff",
      }}
    >
      <svg width="56" height="56" viewBox="0 0 64 64">
        <path d="M32 11 C21.5 11 13 19.5 13 30 C13 43 32 56 32 56 C32 56 51 43 51 30 C51 19.5 42.5 11 32 11 Z" fill="#fff" />
        <path d="M32 41 C24 35 40 24 32 17" stroke="var(--brand-600)" strokeWidth="5.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div
        style={{
          width: 26,
          height: 26,
          borderRadius: "50%",
          border: "3px solid rgba(255,255,255,0.35)",
          borderTopColor: "#fff",
          animation: "spin 0.8s linear infinite",
        }}
      />
    </div>
  );
}

// Post-auth loading state: a shimmering silhouette of the app shell (header,
// story row, tiles, bottom nav). Feels like the app is already open and just
// filling in — far less jarring than a full-screen branded splash on every
// refresh or deep-link.
function AppShellSkeleton() {
  const skel = (h: number, w: number | string, r = 10): React.CSSProperties => ({ height: h, width: w, borderRadius: r });
  return (
    <div className="screen" style={{ background: "var(--bg)", display: "flex", flexDirection: "column" }}>
      <div className="page-pad" style={{ paddingTop: 16, flex: 1 }}>
        {/* Header: greeting + icons */}
        <div className="row between" style={{ alignItems: "flex-start" }}>
          <div className="col gap-8">
            <div className="skel" style={skel(12, 90)} />
            <div className="skel" style={skel(20, 170)} />
          </div>
          <div className="row gap-8">
            <div className="skel" style={skel(38, 38, 12)} />
            <div className="skel" style={skel(38, 38, 12)} />
          </div>
        </div>
        {/* Search bar */}
        <div className="skel" style={{ ...skel(44, "100%", 14), marginTop: 14 }} />
        {/* Story circles */}
        <div className="row gap-12" style={{ marginTop: 18 }}>
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="skel" style={skel(56, 56, 28)} />
          ))}
        </div>
        {/* Category chips */}
        <div className="row gap-10" style={{ marginTop: 18 }}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skel" style={skel(64, 64, 16)} />
          ))}
        </div>
        {/* Banner + tiles */}
        <div className="skel" style={{ ...skel(76, "100%", 18), marginTop: 18 }} />
        <div className="row gap-12" style={{ marginTop: 14 }}>
          <div className="skel grow" style={skel(108, "48%", 18)} />
          <div className="skel grow" style={skel(108, "48%", 18)} />
        </div>
      </div>
      {/* Bottom nav silhouette */}
      <div className="row between" style={{ padding: "12px 28px 18px", borderTop: "1px solid var(--line)", background: "#fff" }}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="skel" style={skel(i === 2 ? 46 : 30, i === 2 ? 46 : 30, i === 2 ? 23 : 10)} />
        ))}
      </div>
    </div>
  );
}

/**
 * Routes a signed-out visitor is allowed to browse (see GUEST_MODE_PLAN.md).
 *
 * The third tier between PublicOnlyLayout (auth screens, bounce you OUT once
 * signed in) and ProtectedLayout (bounce you out unless signed in): this one
 * never redirects on auth at all — guest and signed-in both get through.
 *
 * Guests are NOT gated on `profileReady`: they have no profile to wait for, so
 * that check would strand them on the app-shell skeleton forever.
 *
 * Note this guards *viewing* only. Every action a guest can reach from these
 * screens is separately gated by `useRequireAuth()` at the point of tap — the
 * button stays visible on purpose, because a guest discovering the feature and
 * being asked to sign in is the entire point of guest mode.
 */
function GuestOrAuthLayout() {
  const { isAuthed, authReady, profileReady, profileLoadError, user } = useApp();
  const location = useLocation();

  const isAuthCallback = isAuthCallbackUrl();

  // Still resolving, or mid-OAuth-handoff: wait rather than briefly rendering
  // the guest experience to someone who does have a session.
  if (!authReady || isAuthCallback) {
    return <AuthSplash />;
  }

  // Signed in but profile still hydrating — same skeleton as ProtectedLayout,
  // so a signed-in user's experience of these routes is unchanged.
  if (isAuthed && !profileReady) {
    return <AppShellSkeleton />;
  }

  // A signed-in user gets the same account gates here as on ProtectedLayout routes. These screens (Home, Explore,
  // shop/provider pages, Search, Map) are where most actions start, and they used to skip every gate: an account
  // scheduled for deletion kept booking and messaging from Home, and a user who hadn't accepted the current terms
  // or finished first-login onboarding never saw those screens (E2E-029). Same order as ProtectedLayout.
  if (isAuthed && (profileLoadError || !user.id)) return <ProfileLoadError />;
  if (isAuthed && user.id) {
    const gate = accountGate(user);
    if (gate === "SUSPENDED") return <Navigate to="/auth/suspended" replace />;
    if (gate === "DELETION_PENDING") {
      return <Navigate to="/auth/deletion-pending" replace />;
    }
    if (gate === "TERMS") {
      returnTo.remember(location.pathname + location.search);
      return <Navigate to="/auth/terms" replace />;
    }
    if (gate === "ONBOARD") {
      // Onboarding's finish() consumes this, so a shared shop link opened by a brand-new user lands back on the shop.
      returnTo.remember(location.pathname + location.search);
      return <Navigate to="/auth/onboard" replace />;
    }
  }

  return <Outlet />;
}

function ProtectedLayout() {
  const { isAuthed, authReady, profileReady, profileLoadError, user, activeContext } = useApp();
  const location = useLocation();
  const { lang, setLang } = useI18n();

  useEffect(() => {
    if (isAuthed && user?.language && user.language !== lang) {
      setLang(user.language as Lang);
    }
  }, [isAuthed, user?.language, lang, setLang]);

  // Allow Supabase OAuth / magic-link to land and parse its token before any redirect.
  const isAuthCallback = isAuthCallbackUrl();

  if ((!authReady || isAuthCallback) && !isAuthed) {
    return <AuthSplash />;
  }

  if (!isAuthed && !isAuthCallback) {
    // /admin needs its own login, not the customer phone/OTP flow — a
    // signed-out admin visit used to funnel through sign-up before ever
    // reaching /admin/login.
    if (location.pathname.startsWith("/admin")) {
      return <Navigate to="/admin/login" replace />;
    }
    returnTo.remember(location.pathname + location.search);
    return <Navigate to="/auth/phone" replace />;
  }

  // We have a session but the real profile hasn't loaded yet — wait rather
  // than mounting screens against the blank seed user (name "", avatar "",
  // etc.). Show a skeleton of the app shell instead of the branded splash so
  // a refresh/deep-link feels like the app is already there, just filling in.
  if (!profileReady) {
    return <AppShellSkeleton />;
  }

  if (profileLoadError || !user.id) return <ProfileLoadError />;

  // The order of the account gates lives in accountGate(); this layout decides what each means on its own paths.
  const gate = accountGate(user);

  if (gate === "SUSPENDED") return <Navigate to="/auth/suspended" replace />;

  // Deletion pending: redirect to warning screen
  if (gate === "DELETION_PENDING") {
    if (location.pathname !== "/auth/deletion-pending") {
      return <Navigate to="/auth/deletion-pending" replace />;
    }
  } else {
    if (location.pathname === "/auth/deletion-pending") {
      return <Navigate to={contextHomePath(activeContext)} replace />;
    }
  }

  // Terms & Privacy acceptance (clickwrap) gate. A signed-in user must have
  // accepted the CURRENT LEGAL_VERSION before using the app — bumping that
  // constant after a policy update re-prompts everyone here automatically.
  // A failed profile read is handled above, never treated as accepted.
  if (gate === "TERMS") {
    if (!location.pathname.startsWith("/auth/")) returnTo.remember(location.pathname + location.search);
    return location.pathname === "/auth/terms" ? <Outlet /> : <Navigate to="/auth/terms" replace />;
  }
  if (location.pathname === "/auth/terms" && !(import.meta.env.DEV && new URLSearchParams(location.search).has("preview"))) {
    // Already accepted (or just accepted) — leave the acceptance screen for the link that triggered the
    // prompt, else this hat's home. (`?preview` is dev-only, for design tooling.)
    const dest = returnTo.consume();
    return <Navigate to={dest === "/home" ? contextHomePath(activeContext) : dest} replace />;
  }

  // First-login onboarding, gated on an explicit account-level flag rather
  // than inferring intent from user.name. That heuristic only worked for
  // phone-OTP signups (whose profile self-heal has nothing better than "New
  // user" to seed the name with) — Google OAuth seeds a real name and email
  // signups seed the email's local-part immediately, so both looked
  // "already onboarded" and silently skipped the location/phone/emergency-
  // contact step on their very first login. The flag is also account-level
  // (not localStorage), so skipping on one device sticks across all of them.
  if (gate === "ONBOARD" && location.pathname !== "/auth/onboard") {
    if (!location.pathname.startsWith("/auth/")) returnTo.remember(location.pathname + location.search);
    return <Navigate to="/auth/onboard" replace />;
  }

  // Location used to be a SECOND gate here, bouncing a new user to a dedicated
  // /auth/location screen on their first /home — even though the onboarding
  // screen they had just left already offered a location field. Asking twice
  // read as not listening. It's now beat 3 of onboarding itself, which is also
  // where the ask can pay for itself (it shows how many places are actually
  // nearby), so there is nothing left to gate on here.

  return <Outlet />;
}

function PublicOnlyLayout() {
  const { isAuthed, authReady, profileReady, profileLoadError, activeContext, user } = useApp();
  const isAuthCallback = isAuthCallbackUrl();

  if (!authReady || isAuthCallback) return <AuthSplash />;
  if (isAuthed && !profileReady) return <AppShellSkeleton />;
  if (isAuthed && (profileLoadError || !user.id)) return <ProfileLoadError />;
  if (isAuthed && !isAuthCallback) {
    const gate = accountGate(user);
    if (gate === "SUSPENDED") return <Navigate to="/auth/suspended" replace />;
    if (gate === "DELETION_PENDING") return <Navigate to="/auth/deletion-pending" replace />;
    if (gate === "TERMS") return <Navigate to="/auth/terms" replace />;
    // G1 — a BRAND NEW user is about to be bounced to /auth/onboard by
    // ProtectedLayout's needsOnboard gate. Consuming the remembered path here
    // would destroy it before onboarding could honour it: the guest who tapped
    // "Book appointment" on a shop, signed up, and completed four beats used to
    // land on /home with the shop forgotten — the conversion earned, then
    // thrown away at the last step. Leave it for UserOnboard.finish() to
    // consume; an existing user still consumes it here as before.
    if (user.id && gate === "ONBOARD") {
      return <Navigate to="/auth/onboard" replace />;
    }

    // Honour a remembered deep link (e.g. a shared /map link) first. Absent one,
    // returnTo.consume() falls back to "/home" — but for a business/provider
    // owner that's the wrong hat: the sidebar/nav/profile are already rendering
    // their console identity from the persisted activeContext, so land them on
    // that console's home instead of the customer Home (the two used to
    // disagree, showing business chrome over the customer page).
    const dest = returnTo.consume();
    return <Navigate to={dest === "/home" ? contextHomePath(activeContext) : dest} replace />;
  }

  return <Outlet />;
}

// Catch-all landing for unknown paths — routes to the home of whatever hat the
// user is currently wearing (customer Home, or the business/provider console
// dashboard) rather than always dumping owners on the customer Home.
function ContextHomeRedirect() {
  const { activeContext } = useApp();
  return <Navigate to={contextHomePath(activeContext)} replace />;
}

// Screens with their own dedicated full-bleed layout (auth/splash, admin login,
// tracking share-link) — the desktop sidebar has nothing useful to navigate to
// from here (not authenticated yet, or a standalone public page), so it's
// hidden on exactly these, and shown EVERYWHERE else once past them. This is
// deliberately broader than TAB_ROUTES (mobile's bottom-nav root list) — a
// desktop sidebar nav is expected to persist across every in-app screen
// (detail pages, chat, settings, manage consoles), not just the 4 tab roots.
function isAuthOrPublicScreen(pathname: string): boolean {
  return (
    pathname === "/" ||
    pathname.startsWith("/auth/") ||
    pathname.startsWith("/admin/login") ||
    pathname.startsWith("/track/") ||
    pathname.startsWith("/legal") ||
    pathname.startsWith("/guide")
  );
}

const ROUTE_TITLES: Record<string, string> = {
  "/": "STRYT - Local street discoveries & trusted pros",
  "/home": "Home · STRYT",
  "/explore": "Explore · STRYT",
  "/map": "Map · STRYT",
  "/search": "Search · STRYT",
  "/categories": "Categories · STRYT",
  "/community-hub": "Community · STRYT",
  "/chats": "Chats · STRYT",
  "/notifications": "Notifications · STRYT",
  "/profile": "Profile · STRYT",
  "/profile/edit": "Edit Profile · STRYT",
  "/bookmarks": "Saved · STRYT",
  "/lists": "Lists · STRYT",
  "/my-activity": "My Activity · STRYT",
  "/achievements": "Achievements · STRYT",
  "/queues": "My Queues · STRYT",
  "/my-stay": "My Stay · STRYT",
  "/appointments": "Appointments · STRYT",
  "/agreements": "Agreements · STRYT",
  "/delivery": "Delivery Console · STRYT",
  "/ask": "Ask your Street · STRYT",
  "/story/new": "New Story · STRYT",
  "/safety": "Safety & Location · STRYT",
  "/safety/contacts": "Emergency Contacts · STRYT",
  "/settings": "Settings · STRYT",
  "/settings/notifications": "Notifications · STRYT",
  "/settings/privacy": "Privacy · STRYT",
  "/settings/security": "Security · STRYT",
  "/settings/location": "Location · STRYT",
  "/settings/language": "Language · STRYT",
  "/settings/discovery": "Discovery · STRYT",
  "/settings/data": "Data & Account · STRYT",
  "/manage": "Manage Hub · STRYT",
  "/admin": "Admin Console · STRYT",
  "/admin/login": "Admin Sign In · STRYT",
  "/support": "Help & Support · STRYT",
  "/legal": "Legal & Terms · STRYT",
  "/guide": "Guides & Help · STRYT",
};

function getRouteDocumentTitle(pathname: string): string {
  if (ROUTE_TITLES[pathname]) return ROUTE_TITLES[pathname];
  if (pathname.startsWith("/business/") && pathname.endsWith("/manage")) return "Business Console · STRYT";
  if (pathname.startsWith("/business/") && pathname.includes("/manage/dashboard")) return "Dashboard · STRYT";
  if (pathname.startsWith("/business/") && pathname.includes("/manage/queue")) return "Queue · STRYT";
  if (pathname.startsWith("/business/") && pathname.includes("/manage/appointments")) return "Appointments · STRYT";
  if (pathname.startsWith("/business/") && pathname.includes("/manage/catalog")) return "Catalog · STRYT";
  if (pathname.startsWith("/business/") && pathname.includes("/manage/payments")) return "Payments · STRYT";
  if (pathname.startsWith("/business/") && pathname.includes("/manage/residents")) return "Residents & Rent · STRYT";
  if (pathname.startsWith("/business/") && pathname.includes("/manage/settings")) return "Business Settings · STRYT";
  if (pathname.startsWith("/business/")) return "Business · STRYT";
  if (pathname.startsWith("/provider/") && pathname.includes("/manage/jobs")) return "Jobs · STRYT";
  if (pathname.startsWith("/provider/") && pathname.includes("/manage/find-work")) return "Find Work · STRYT";
  if (pathname.startsWith("/provider/") && pathname.includes("/manage/money")) return "Money · STRYT";
  if (pathname.startsWith("/provider/") && pathname.includes("/manage/settings")) return "Provider Settings · STRYT";
  if (pathname.startsWith("/provider/") && pathname.includes("/manage/dashboard")) return "Provider Dashboard · STRYT";
  if (pathname.startsWith("/provider/") && pathname.endsWith("/manage")) return "Provider Home · STRYT";
  if (pathname.startsWith("/provider/")) return "Provider · STRYT";
  if (pathname.startsWith("/category/")) return "Category · STRYT";
  if (pathname.startsWith("/chat/")) return "Chat · STRYT";
  if (pathname.startsWith("/community/")) return "Community Post · STRYT";
  if (pathname.startsWith("/place/")) return "Place · STRYT";
  if (pathname.startsWith("/u/")) return "User Profile · STRYT";
  if (pathname.startsWith("/agreement/")) return "Agreement · STRYT";
  if (pathname.startsWith("/rate/")) return "Review & Rate · STRYT";
  if (pathname.startsWith("/track/")) return "Order Tracking · STRYT";
  if (pathname.startsWith("/auth/")) return "Sign In · STRYT";
  return "STRYT";
}

function ConsoleLeadsRedirect({ kind }: { kind: "business" | "provider" }) {
  const { id } = useParams();
  const { search, hash } = useLocation();
  if (!id) return <Navigate to="/home" replace />;
  const tool = kind === "business" ? "inbox" : "find-work";
  return <Navigate to={{ pathname: `/${kind}/${encodeURIComponent(id)}/manage/${tool}`, search, hash }} replace />;
}

export default function App() {
  useEffect(() => { void initNativeApp(); }, []);
  const [sidebarAccess, publishSidebarAccess] = useState<SidebarBusinessAccess | null>(null);
  const [locationPromptOpen, setLocationPromptOpen] = useState(false);
  const location = useLocation();
  const navigationType = useNavigationType();
  const staleHatEntry = isStaleHatEntry(navigationType === "POP", location.key);
  const {
    toast,
    notifExplainerPending,
    confirmNotifExplainer,
    dismissNotifExplainer,
    isAuthed,
    authReady,
    isGuest,
    profileReady,
    profileLoadError,
    user,
    activeContext,
    pendingContextSwitch,
    liveNotification,
    dismissLiveNotification,
    refreshNotifBadges,
  } = useApp();
  const showNav = TAB_ROUTES.includes(location.pathname);
  const showDesktopSidebar = !isAuthOrPublicScreen(location.pathname);

  useEffect(() => {
    if (!staleHatEntry) stampHatEntry(location.key);
  }, [location.key, staleHatEntry]);

  useEffect(() => {
    const recheckRestoredPage = (event: PageTransitionEvent) => {
      if (event.persisted && isStaleHatEntry(true)) window.location.reload();
    };
    window.addEventListener("pageshow", recheckRestoredPage);
    return () => window.removeEventListener("pageshow", recheckRestoredPage);
  }, []);

  const navigate = useNavigate();
  // A private route may request another identity, but only confirmation
  // can change it. Shared routes continue to use the active identity.
  const pathPart = partOfPath(location.pathname);
  const routePart = pathPart.type !== "customer" || isPersonalOnlyRoute(location.pathname) ? pathPart : null;
  const routeSwitch = isAuthed && profileReady && !profileLoadError && accountGate(user) === "READY"
    && routePart && !samePart(partOfContext(activeContext), routePart);
  const { go: goGuarded, sheet: partSheet } = usePartNavigation();
  const openLiveAlert = (alert: LiveNotificationAlert) => {
    dismissLiveNotification();
    if (alert.id && !alert.id.startsWith("push:")) {
      void notificationService.markRead(alert.id).then(() => refreshNotifBadges()).catch(() => undefined);
    }
    let target: Part | undefined;
    if (alert.scope === "BUSINESS" && alert.entityId) target = { type: "business", id: alert.entityId };
    else if (alert.scope === "PROVIDER" && alert.entityId) target = { type: "provider", id: alert.entityId };
    else if (alert.scope === "DELIVERY") target = { type: "delivery" };
    else if (alert.scope === "CUSTOMER") target = { type: "customer" };
    const path = /^\/(?!\/|\\)/.test(alert.deepLink) ? alert.deepLink : "/notifications";
    goGuarded(path, undefined, target);
  };
  const goGuardedRef = useRef(goGuarded);
  goGuardedRef.current = goGuarded;
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const openLink = (raw: string) => {
      try {
        const url = new URL(raw);
        let path: string;
        if (url.protocol === "https:" && (url.hostname === "stryt.in" || url.hostname === "www.stryt.in")) {
          path = url.pathname;
        } else if (url.protocol === "stryt:" || url.protocol === "in.stryt.app:") {
          if (url.hostname === "auth") return;
          path = `/${url.hostname}${url.pathname}`;
        } else return;
        if (path.startsWith("//")) return;
        goGuardedRef.current(`${path}${url.search}${url.hash}`);
      } catch { /* Ignore malformed external links. */ }
    };
    const listener = CapApp.addListener("appUrlOpen", ({ url }) => openLink(url));
    void CapApp.getLaunchUrl().then((result) => { if (result?.url) openLink(result.url); });
    return () => { void listener.then((handle) => handle.remove()); };
  }, []);

  // Warm the map chunk (~320 KB gzipped, maplibre-gl dominating) during idle
  // time so tapping the Map tab doesn't start a cold download + parse. See
  // lib/prefetchRoutes.ts.
  useEffect(() => { schedulePrefetch(); }, []);

  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      const sub = CapApp.addListener("backButton", ({ canGoBack }) => {
        // Sheet-first: every modal/sheet renders a .overlay whose backdrop
        // click closes it — so hardware BACK dismisses the topmost sheet
        // instead of popping the whole screen underneath it.
        // `[data-back-close]` is for full-screen layers that are not a `.overlay` (the story viewer and its sheets):
        // a click on the element itself closes it.
        const overlays = document.querySelectorAll<HTMLElement>(".overlay, [data-back-close]");
        if (overlays.length > 0) {
          overlays[overlays.length - 1].click();
          return;
        }
        if (canGoBack && canGoBackInHat()) {
          window.history.back();
        } else {
          void CapApp.exitApp();
        }
      });

      // Draw the app edge-to-edge under the status bar / notch and let CSS
      // safe-area insets (--safe-area-top/-bottom) pad content. Android 15+
      // forces edge-to-edge regardless, so owning it here — rather than relying
      // on an opaque status bar that the OS ignores — is the reliable fix for
      // content hiding under the notch. Icon contrast is set per-route below.
      void StatusBar.setOverlaysWebView({ overlay: true }).catch(() => {});

      return () => {
        void sub.then((s) => s.remove());
      };
    }
  }, []);

  // Status-bar icon contrast follows the top of the current screen: light icons
  // over the dark gradient surfaces (splash, Home header), dark icons over the
  // white AppBar everywhere else. (Style.Dark = light icons for dark backgrounds.)
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const darkTop = location.pathname === "/" || location.pathname === "/home";
    void StatusBar.setStyle({ style: darkTop ? Style.Dark : Style.Light }).catch(() => {});
  }, [location.pathname]);

  // Route change: update document title and manage accessible focus target (S5)
  useEffect(() => {
    document.title = getRouteDocumentTitle(location.pathname);
    const mainHeading = document.querySelector<HTMLElement>("main h1, .screen h1, h1, h2");
    if (mainHeading && !document.querySelector(".overlay, [role='dialog']")) {
      mainHeading.setAttribute("tabindex", "-1");
      if (document.activeElement === document.body || !document.activeElement) {
        mainHeading.focus({ preventScroll: true });
      }
    }
  }, [location.pathname]);

  // Push-notification taps route into the SPA instead of forcing a full reload.
  // Two sources feed the same navigation:
  //  - native (Capacitor): pushNotifications.ts dispatches a "push-nav" event.
  //  - web: the service worker (public/sw.js) postMessages { type: "NAVIGATE" }
  //    to the focused client on notificationclick. Nothing listened for that
  //    before, so tapping a web push did nothing — wired up here.
  useEffect(() => {
    const onPushNav = (e: Event) => {
      const url = (e as CustomEvent<string>).detail;
      if (url && url.startsWith("/")) goGuarded(url);
    };
    const onSwMessage = (e: MessageEvent) => {
      if (e.data?.type === "NAVIGATE" && typeof e.data.path === "string" && e.data.path.startsWith("/")) {
        if (typeof e.data.notificationType === "string") {
          track(EVENTS.NOTIFICATION_OPENED, { notification_type: e.data.notificationType, is_push: true });
        }
        goGuarded(e.data.path);
      }
    };
    window.addEventListener("push-nav", onPushNav);
    navigator.serviceWorker?.addEventListener("message", onSwMessage);
    return () => {
      window.removeEventListener("push-nav", onPushNav);
      navigator.serviceWorker?.removeEventListener("message", onSwMessage);
    };
  }, [goGuarded]);

  // A stale entry must never mount a console guard or adopt its context.
  if (staleHatEntry) {
    if (!authReady) return <AuthSplash />;
    return <Navigate to={isAuthed ? contextHomePath(activeContext) : "/"} replace />;
  }
  if (routeSwitch) {
    if (navigationType === "POP" && isRestoredHistoryDocument()) {
      return <Navigate to={contextHomePath(activeContext)} replace />;
    }
    return <PartSwitchSheet
      part={routePart}
      to={location.pathname + location.search + location.hash}
      options={{ state: location.state, replace: true }}
      onClose={() => navigate(contextHomePath(activeContext), { replace: true })}
    />;
  }

  return (
    <SidebarBusinessAccessContext.Provider value={{ snapshot: sidebarAccess, publish: publishSidebarAccess }}>
    <div className="desktop-layout">
      {showDesktopSidebar && <DesktopSidebar />}

      {/* Main app container */}
      <div className={`app-shell-container ${showDesktopSidebar ? "has-sidebar" : ""}`}>
        <div className="app-shell">
          <LiveShareProvider>
          <OfflineBanner />
          <LiveShareBanner />
      <Suspense fallback={<AuthSplash />}>
      {/* Nested boundary: once the outer one has painted successfully once
          (first route of the session), React catches any LATER route's
          not-yet-loaded lazy chunk here instead of re-triggering the outer
          fallback — so navigating deeper into the app (e.g. first tap into
          Settings) shows the light RouteFallback, not the full cold-boot
          splash again. */}
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          {/* Public only auth routes */}
          <Route element={<PublicOnlyLayout />}>
            <Route path="/" element={<Splash />} />
            <Route path="/auth/phone" element={<PhoneEntry />} />
            <Route path="/auth/otp" element={<OtpVerify />} />
          </Route>

          {/* Completely public / un-guarded routes */}
          <Route path="/track/:token" element={<TrackingPage />} />
          {/* Admin login is its own identity, separate from the customer/seller
              session — unguarded either way so an already-signed-in customer can
              still switch into the admin account here. */}
          <Route path="/admin/login" element={<AdminLogin />} />

          {/* Public legal / policy documents. Un-guarded so guests can read them
              and, crucially, so a signed-in user can open them from the Terms-
              acceptance gate before agreeing (the gate lives in ProtectedLayout,
              which these routes sit outside of). */}
          {/* An admin-suspended account lands here and is signed out; outside every layout so it stays readable. */}
          <Route path="/auth/suspended" element={<AccountSuspended />} />
          <Route path="/legal" element={<LegalIndex />} />
          <Route path="/legal/:slug" element={<LegalDoc />} />

          {/* Public user guide & FAQ — same "readable before you're signed in
              or committed" reasoning as /legal above. */}
          <Route path="/guide" element={<GuideIndex />} />
          <Route path="/guide/:slug" element={<GuideDoc />} />

          {/* Browsable signed-out — a guest sees these (capped to 1 km), and so
              does a signed-in user. Actions inside them are gated individually
              via useRequireAuth(). See GUEST_MODE_PLAN.md §3 for what's in this
              list and why. Add to this list deliberately; never invert it. */}
          <Route element={<GuestOrAuthLayout />}>
            <Route path="/home" element={<Home />} />
            <Route path="/explore" element={<Explore />} />
            {/* Retired: request browsing is now Explore's "Requests" tab.
                Redirect rather than 404 — kept inside GuestOrAuthLayout, the
                same guard /explore already carries, so a signed-out visitor
                following an old /requests link or bookmark isn't newly
                bounced to sign-in. */}
            <Route path="/requests" element={<Navigate to="/explore?tab=requests" replace />} />
            <Route path="/request/:id" element={<RequestDetail />} />
            <Route path="/business/:id" element={<BusinessDetail />} />
            <Route path="/provider/:id" element={<ProviderDetail />} />
            <Route path="/place/:id" element={<PlaceDetail />} />
            {/* Retired: bulk buying is now part of Community itself (group
                buys join inline in the feed, deals get their own section).
                Redirect rather than 404 — kept inside GuestOrAuthLayout so a
                signed-out visitor following an old /bulk link or bookmark
                lands on Community, not bounced to sign-in. */}
            <Route path="/bulk" element={<Navigate to="/community-hub" replace />} />
            <Route path="/community/activity" element={<CommunityActivity />} />
            <Route path="/search" element={<Search />} />
            <Route path="/categories" element={<AllCategories />} />
            <Route path="/category/:id" element={<CategoryListing />} />
            {/* Guests get the map too, pinned to 1 km (the radius strip is
                hidden for them — see MapView). */}
            <Route path="/map" element={<MapView />} />
            {/* Read-only for guests — reading a post is "seeing", so the detail
                page opens too (a feed you can't tap into isn't browsable).
                Every write inside it (like/vote/comment/recommend) is gated by
                useRequireAuth; composing a new post is protected below. */}
            <Route path="/community-hub" element={<CommunityHub />} />
            <Route path="/community/:id" element={<CommunityPostDetail />} />
          </Route>

          {/* Protected routes */}
          <Route element={<ProtectedLayout />}>
            <Route path="/auth/terms" element={<TermsAccept />} />
            <Route path="/auth/onboard" element={<UserOnboard />} />
            <Route path="/auth/deletion-pending" element={<DeletionPending />} />

            <Route path="/profile" element={<Profile />} />
            <Route path="/profile/edit" element={<ProfileEdit />} />

            <Route path="/notifications" element={<Notifications />} />
            <Route path="/bookmarks" element={<Bookmarks />} />
            <Route path="/followers" element={<Followers />} />
            <Route path="/queues" element={<MyQueues />} />
            <Route path="/my-stay" element={<MyStay />} />
            <Route path="/my-activity" element={<MyActivity />} />
            {/* "Someone reacted to your story" notifications link here (the database writes /stories). */}
            <Route path="/stories" element={<Navigate to="/my-activity" replace />} />
            <Route path="/account" element={<AccountSettings />} />
            <Route path="/account/business-access" element={<BusinessAccess />} />
            {/* Staff entry point for the shared shop login. Inside the authed
                layout on purpose: business_login_attempt raises UNAUTHENTICATED
                without a session, because this decides WHICH shop you open, not
                WHO you are. */}
            <Route path="/business-login" element={<BusinessLogin />} />
            {/* /settings is now the hub's old address — Home, DesktopSidebar
                and BusinessAccess all still link to it, so it redirects rather
                than 404s. Each real setting lives on its own screen below. */}
            <Route path="/settings" element={<Navigate to="/account" replace />} />
            <Route path="/settings/notifications" element={<NotificationSettings />} />
            <Route path="/settings/privacy" element={<PrivacySettings />} />
            <Route path="/settings/muted-stories" element={<MutedStories />} />
            <Route path="/settings/discovery" element={<DiscoverySettings />} />
            <Route path="/settings/language" element={<LanguageSettings />} />
            <Route path="/settings/security" element={<SecuritySettings />} />
            <Route path="/settings/location" element={<LocationSettings />} />
            <Route path="/settings/data" element={<DataSettings />} />
            <Route path="/support" element={<Support />} />

            <Route path="/ask" element={<AskCompose />} />
            {/* Line-1 scope lock: place creation is admin-only inside AdminQueue (embedded PlaceRequestForm). */}
            <Route path="/place/new" element={<ContextHomeRedirect />} />
            <Route path="/request/:id/propose" element={<SubmitProposal />} />
            <Route path="/agreement/:id" element={<AgreementScreen />} />
            <Route path="/agreements" element={<Agreements />} />
            <Route path="/appointments" element={<MyAppointments />} />
            <Route path="/orders" element={<Navigate to="/agreements?section=orders" replace />} />
            <Route path="/rate/:id" element={<RateScreen />} />

            <Route path="/onboard/business" element={<BusinessOnboard />} />
            <Route path="/onboard/provider" element={<ProviderOnboard />} />
            <Route path="/manage" element={<ManageHub />} />

            {/* Business console — gated behind BusinessAccessGuard so a
                revoked delegate is bounced out of every manage screen for
                this business, not just blocked on individual writes by RLS. */}
            <Route element={<BusinessAccessGuard />}>
              <Route element={<BusinessManageLayout />}>
              {/* Home and the Business hub itself are open to every session —
                  both self-filter what they show a SCOPED team member (see
                  BusinessHome.tsx / ManageDashboard.tsx / BusinessHub.tsx), rather than being
                  hard-gated, since they mix owner-only and scoped content. */}
              <Route path="/business/:id/manage" element={<BusinessHome />} />
              <Route path="/business/:id/manage/dashboard" element={<ManageDashboard />} />
              <Route path="/business/:id/manage/business" element={<BusinessHub />} />

              {/* Role/scope authorization MUST run before SellerFeatureGuard so an
                  unauthorized teammate never sees feature status and is bounced first. */}
              <Route element={<RequireScope scope="catalog" />}>
                <Route element={<SellerFeatureGuard kind="business" />}>
                  <Route path="/business/:id/manage/store" element={<BusinessStoreHub />} />
                  <Route path="/business/:id/manage/catalog" element={<CatalogManager />} />
                  <Route path="/business/:id/manage/inventory" element={<InventoryAlerts />} />
                  <Route path="/business/:id/manage/portfolio" element={<BusinessPortfolio />} />
                  <Route path="/business/:id/manage/hours" element={<HoursEditor />} />
                  <Route path="/business/:id/manage/bulk-deals" element={<BulkDealsManager />} />
                  <Route path="/business/:id/manage/bulk-deals/:dealId" element={<BulkDealDetail />} />
                </Route>
              </Route>

              <Route element={<RequireScope scope="queue" />}>
                <Route element={<SellerFeatureGuard kind="business" />}>
                  <Route path="/business/:id/manage/queue" element={<QueueManager />} />
                </Route>
              </Route>

              <Route element={<RequireScope scope="appointments" />}>
                <Route element={<SellerFeatureGuard kind="business" />}>
                  <Route path="/business/:id/manage/appointments" element={<BusinessAppointments />} />
                  {/* Live delivery tracking — same scope as bookings, since it's
                      the same work seen mid-flight rather than a new capability. */}
                  <Route path="/business/:id/manage/deliveries" element={<BusinessDeliveries />} />
                </Route>
              </Route>

              <Route element={<RequireBusinessDeliveryMember />}>
                <Route element={<SellerFeatureGuard kind="business" />}>
                  <Route path="/business/:id/manage/my-deliveries" element={<TeamMyDeliveries />} />
                </Route>
              </Route>

              <Route element={<RequireScope scope="leads" />}>
                <Route element={<SellerFeatureGuard kind="business" />}>
                  <Route path="/business/:id/manage/qna" element={<QnaManager />} />
                  <Route path="/business/:id/manage/inbox" element={<LeadsInbox entityType="BUSINESS" />} />
                  <Route path="/business/:id/manage/requests" element={<BusinessRequests />} />
                  <Route path="/business/:id/manage/leads" element={<ConsoleLeadsRedirect kind="business" />} />
                </Route>
              </Route>

              <Route element={<RequireScope scope="residents" />}>
                <Route element={<SellerFeatureGuard kind="business" />}>
                  <Route path="/business/:id/manage/residents" element={<PgResidentsManager />} />
                </Route>
              </Route>

              {/* Owner-only — FULL delegates and scoped team members are bounced. */}
              <Route element={<RequireOwner />}>
                <Route element={<SellerFeatureGuard kind="business" />}>
                  <Route path="/business/:id/manage/profile" element={<BusinessProfileHub />} />
                  <Route path="/business/:id/manage/profile/preview" element={<BusinessProfileHub preview />} />
                  <Route path="/business/:id/manage/edit-profile" element={<ProfileEditor />} />
                  <Route path="/business/:id/manage/broadcast" element={<BroadcastRadius />} />
                  <Route path="/business/:id/manage/reviews" element={<ReviewsManager />} />
                  <Route path="/business/:id/manage/payments" element={<BusinessPayments />} />
                  <Route path="/business/:id/manage/verify" element={<VerificationCenter />} />
                  <Route path="/business/:id/manage/settings" element={<BusinessSettings />} />
                  <Route path="/business/:id/manage/community" element={<BusinessCommunity />} />
                  <Route path="/business/:id/manage/features" element={<BusinessFeatures />} />
                </Route>
              </Route>
              </Route>
            </Route>

            {/* Provider console — gated behind ProviderAccessGuard, parity with
                the business console's BusinessAccessGuard above. */}
            <Route element={<ProviderAccessGuard />}>
              <Route element={<ProviderManageLayout />}>
                <Route element={<SellerFeatureGuard kind="provider" />}>
                <Route element={<ProviderOverviewLayout />}>
                  <Route path="/provider/:id/manage" element={<ProviderHome />} />
                  <Route path="/provider/:id/manage/dashboard" element={<ProviderDashboard />} />
                </Route>
                <Route path="/provider/:id/manage/profile" element={<ProviderProfileHub />} />
                <Route path="/provider/:id/manage/profile/preview" element={<ProviderProfileHub preview />} />
                <Route path="/provider/:id/manage/edit-profile" element={<ProviderProfileEditor />} />
                <Route path="/provider/:id/manage/availability" element={<ProviderAvailability />} />
                <Route path="/provider/:id/manage/catalog" element={<ProviderCatalog />} />
                <Route path="/provider/:id/manage/inventory" element={<ProviderInventory />} />
                <Route path="/provider/:id/manage/portfolio" element={<ProviderPortfolio />} />
                <Route path="/provider/:id/manage/inbox" element={<LeadsInbox entityType="PROVIDER" />} />
                <Route path="/provider/:id/manage/jobs" element={<ProviderJobs />} />
                <Route path="/provider/:id/manage/find-work" element={<ProviderFindWork />} />
                <Route path="/provider/:id/manage/leads" element={<ConsoleLeadsRedirect kind="provider" />} />
                <Route path="/provider/:id/manage/money" element={<ProviderMoney />} />
                <Route path="/provider/:id/manage/community" element={<ProviderCommunity />} />
                <Route path="/provider/:id/manage/reviews" element={<ReviewsManager />} />
                <Route path="/provider/:id/manage/verify" element={<ProviderVerification />} />
                <Route path="/provider/:id/manage/settings" element={<ProviderSettings />} />
                <Route path="/provider/:id/manage/features" element={<ProviderFeatures />} />
                </Route>
              </Route>
            </Route>

            {/* Delivery agent console — a focused, delivery-only hat. Gated by
                RequireDeliveryAgent (active `delivery` grant + feature flag), so
                it never renders for anyone else. */}
            <Route element={<RequireDeliveryAgent />}>
              <Route path="/delivery" element={<DeliveryConsole />} />
            </Route>

            {/* Safety — live location sharing */}
            <Route path="/safety" element={<SafetyHub />} />
            <Route path="/safety/contacts" element={<EmergencyContacts />} />

            {/* Chat */}
            <Route path="/chats" element={<ConversationList />} />
            <Route path="/chat/:id" element={<ChatThread />} />

            {/* Community + social — the read-only feed and post detail
                (/community, /community-hub, /community/:id) are browsable
                signed-out and registered above. */}
            <Route path="/story/new" element={<StoryCompose />} />
            <Route path="/community/new" element={<CommunityCompose />} />
            <Route path="/lists" element={<Lists />} />
            <Route path="/u/:id" element={<PublicProfile />} />
            <Route path="/achievements" element={<Achievements />} />

            {/* Admin */}
            <Route path="/admin" element={<AdminPanel />} />

            {/* Catch-all: redirect unknown paths to the active context's home */}
            <Route path="*" element={<ContextHomeRedirect />} />
          </Route>
        </Routes>
      </Suspense>
      </Suspense>

      {/* Every business/provider manage screen already renders its own
          ManageNav / ProviderManageNav inline (they're not TAB_ROUTES, so
          `showNav` is false there) — this block exists only for the 8
          customer tab routes. It used to pick the nav from `activeContext`
          alone, so a user who had switched into their business/provider hat
          would see the console's nav stuck on top of the customer Home/Map/
          etc. long after navigating away from `/business/:id/manage*`, because
          `activeContext` persists across navigation and doesn't change just
          by visiting "/home". Gating on the actual current path keeps this
          block doing only the one job it's for: the customer bottom nav on
          customer tab routes. */}
      {showNav && <BottomNav />}
      <UserProfileSheet />
      <PinGateSheet />
      <BatteryOptimizationSheet />
      <StartupLocation
        key={user.id || "guest"}
        onPromptChange={setLocationPromptOpen}
        enabled={showDesktopSidebar && !location.pathname.startsWith("/admin") &&
          (isGuest || (isAuthed && profileReady && !profileLoadError && Boolean(user.id) && accountGate(user) === "READY"))}
      />
      {/* Delivery location sharing outlives any one screen (it used to stop when the rider left the console). */}
      <DeliveryTrackingRunner />
      {partSheet}
      {/* An automatic digest must never steal focus from an active booking, form or deep link. */}
      {showDesktopSidebar && location.pathname === "/home" && isAuthed && profileReady && !profileLoadError &&
        Boolean(user.id) && accountGate(user) === "READY" && !pendingContextSwitch && (
          <RecentHatsNotifications
            key={user.id}
            userId={user.id}
            onOpen={openLiveAlert}
            open={locationPromptOpen ? false : undefined}
          />
        )}
      {liveNotification && (
        <LiveNotificationBanner
          alert={liveNotification}
          onDismiss={dismissLiveNotification}
          onOpen={openLiveAlert}
        />
      )}
      {toast && <div className="toast">{toast}</div>}
      {notifExplainerPending && location.pathname === "/home" && (
        <NotificationPermissionExplainer onConfirm={confirmNotifExplainer} onClose={dismissNotifExplainer} />
      )}
          </LiveShareProvider>
        </div>
      </div>
    </div>
    </SidebarBusinessAccessContext.Provider>
  );
}
