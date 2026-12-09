import { StackActions, createNavigationContainerRef } from "@react-navigation/native";
import { parseDeepLink } from "@/core/lib/deepLinkParser";

export const navigationRef = createNavigationContainerRef<Record<string, any>>();

/** Map current native route + params back to a canonical web path so `effectivePartForLocation` works identically to web. */
export function getCurrentVirtualLocation(): { pathname: string; search: string } {
  if (!navigationRef.isReady()) return { pathname: "/home", search: "" };
  const route = navigationRef.getCurrentRoute();
  if (!route) return { pathname: "/home", search: "" };
  const params = (route.params ?? {}) as Record<string, any>;
  const name = route.name;

  if (name === "Home" || name === "CustomerTabs") return { pathname: "/home", search: "" };
  if (name === "Map") return { pathname: "/explore", search: "" };
  if (name === "Explore") return { pathname: "/explore", search: "" };
  if (name === "Chats" || name === "ConversationList") {
    return { pathname: "/chats", search: params.scope ? `?scope=${encodeURIComponent(String(params.scope))}` : "" };
  }
  if (name === "Notifications") {
    return {
      pathname: "/notifications",
      search: params.scope ? `?scope=${encodeURIComponent(String(params.scope))}` : "",
    };
  }
  if (name === "MyAppointments") return { pathname: "/appointments", search: "" };
  if (name === "MyQueues") return { pathname: "/queues", search: "" };
  if (name === "MyStay") return { pathname: "/my-stay", search: "" };
  if (name === "Bookmarks") return { pathname: "/bookmarks", search: "" };
  if (name === "Followers") return { pathname: "/followers", search: "" };
  if (name === "Lists") return { pathname: "/lists", search: "" };
  if (name === "Achievements") return { pathname: "/achievements", search: "" };
  if (name === "SafetyHub" || name === "EmergencyContacts") return { pathname: "/safety", search: "" };
  if (name === "Profile" || name === "ProfileEdit" || name === "AccountSettings" || name === "SettingsDetail") {
    return { pathname: "/profile", search: "" };
  }

  // Business console routes
  if (
    name === "BusinessHome" ||
    name === "ManageDashboard" ||
    name === "BusinessHub" ||
    name === "BusinessStoreHub" ||
    name === "BusinessProfileHub" ||
    name === "BusinessProfileEditor" ||
    name === "BusinessPortfolio" ||
    name === "CatalogManager" ||
    name === "InventoryAlerts" ||
    name === "HoursEditor" ||
    name === "QueueManager" ||
    name === "BusinessAppointments" ||
    name === "BusinessDeliveries" ||
    name === "BusinessPayments" ||
    name === "QnaManager" ||
    name === "ReviewsManager" ||
    name === "LeadsInbox" ||
    name === "BulkDealsManager" ||
    name === "PgResidentsManager" ||
    name === "BusinessFeatures" ||
    name === "VerificationCenter" ||
    name === "BusinessSettings" ||
    name === "BusinessAccess" ||
    name === "BroadcastRadius" ||
    name === "BusinessRequests" ||
    name === "TeamMyDeliveries" ||
    name === "BusinessCommunity"
  ) {
    const bizId = params.businessId ? String(params.businessId) : "_";
    return { pathname: `/business/${encodeURIComponent(bizId)}/manage`, search: "" };
  }

  // Provider console routes
  if (
    name === "ProviderHome" ||
    name === "ProviderDashboard" ||
    name === "ProviderProfileHub" ||
    name === "ProviderProfileEditor" ||
    name === "ProviderPortfolio" ||
    name === "ProviderAvailability" ||
    name === "ProviderCatalog" ||
    name === "ProviderInventory" ||
    name === "ProviderJobs" ||
    name === "ProviderFindWork" ||
    name === "ProviderMoney" ||
    name === "ProviderFeatures" ||
    name === "ProviderVerification" ||
    name === "ProviderSettings" ||
    name === "ProviderCommunity" ||
    name === "ProviderReviews" ||
    name === "ProviderLeadsInbox"
  ) {
    const providerId = params.providerId ? String(params.providerId) : "_";
    return { pathname: `/provider/${encodeURIComponent(providerId)}/manage`, search: "" };
  }

  if (name === "DeliveryConsole") return { pathname: "/delivery", search: "" };

  return { pathname: "/", search: "" };
}

/** Navigate using either a canonical web path (`/business/:id/manage`) or a React Navigation screen name. */
export function navigateByPathOrScreen(
  dest: string,
  opts?: { replace?: boolean; params?: Record<string, any> },
): void {
  if (!navigationRef.isReady() || !dest) return;
  if (dest.startsWith("/") || dest.startsWith("http") || dest.startsWith("stryt://")) {
    const parsed = parseDeepLink(dest);
    if (parsed && parsed.kind === "route") {
      const mergedParams = opts?.params ? { ...parsed.params, ...opts.params } : parsed.params;
      if (opts?.replace) {
        navigationRef.dispatch(StackActions.replace(parsed.screen, mergedParams));
      } else {
        navigationRef.navigate(parsed.screen, mergedParams);
      }
      return;
    }
  }
  if (opts?.replace) {
    navigationRef.dispatch(StackActions.replace(dest, opts?.params));
  } else {
    navigationRef.navigate(dest, opts?.params);
  }
}

