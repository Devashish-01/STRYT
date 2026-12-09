export type ParsedDeepLink =
  | { kind: "route"; screen: string; params?: Record<string, unknown> }
  | { kind: "external"; url: string };

const WEB_SETTINGS_SECTIONS: Record<string, string> = {
  notifications: "notifications",
  privacy: "privacy",
  "muted-stories": "muted",
  muted: "muted",
  discovery: "discovery",
  language: "language",
  security: "security",
  location: "location",
  data: "data",
};

/**
 * Pure deep-link path & URL matcher shared by NotificationsScreen,
 * LiveNotificationBanner, push-notification tap listeners, BuildDial, and stryt:// links.
 */
export function parseDeepLink(rawLink?: string | null): ParsedDeepLink | null {
  if (!rawLink) return null;
  const trimmed = rawLink.trim();
  if (!trimmed) return null;

  const isExplicitWeb =
    /^https?:\/\//i.test(trimmed) &&
    !/^https?:\/\/(stryt\.in|www\.stryt\.in|app\.stryt\.in)(\/|$)/i.test(trimmed);
  if (isExplicitWeb) {
    return { kind: "external", url: trimmed };
  }

  const cleaned = trimmed
    .replace(/^stryt:\/\//i, "/")
    .replace(/^https?:\/\/[^/]+/i, "");

  const [pathPart, queryPart = ""] = cleaned.split("?");
  const path = pathPart.startsWith("/") ? pathPart : `/${pathPart}`;
  const params = new URLSearchParams(queryPart);

  if (!cleaned || cleaned === "/" || path === "/home" || path === "/place/new") {
    return { kind: "route", screen: "CustomerTabs", params: { screen: "Home" } };
  }

  if (path === "/map") {
    return { kind: "route", screen: "CustomerTabs", params: { screen: "Map" } };
  }

  if (path === "/profile") {
    return { kind: "route", screen: "CustomerTabs", params: { screen: "Profile" } };
  }

  let match: RegExpExecArray | null;

  if ((match = /^\/business\/([^/]+)\/manage(?:\/(.*))?$/.exec(path))) {
    const bizId = match[1];
    const sub = match[2] || "";
    if (sub === "dashboard" || sub.startsWith("dashboard/")) {
      return { kind: "route", screen: "ManageDashboard", params: { businessId: bizId } };
    }
    if (sub === "queue" || sub.startsWith("queue/") || sub.startsWith("queues")) {
      return { kind: "route", screen: "QueueManager", params: { businessId: bizId } };
    }
    if (sub.startsWith("appointments")) return { kind: "route", screen: "BusinessAppointments", params: { businessId: bizId } };
    if (sub.startsWith("deliveries")) return { kind: "route", screen: "BusinessDeliveries", params: { businessId: bizId } };
    if (sub.startsWith("my-deliveries")) return { kind: "route", screen: "TeamMyDeliveries", params: { businessId: bizId } };
    if (sub.startsWith("payments")) return { kind: "route", screen: "BusinessPayments", params: { businessId: bizId } };
    if (sub.startsWith("qna")) return { kind: "route", screen: "QnaManager", params: { businessId: bizId } };
    if (sub.startsWith("reviews")) return { kind: "route", screen: "ReviewsManager", params: { businessId: bizId, entityType: "BUSINESS" } };
    if (sub.startsWith("inbox") || sub.startsWith("leads")) {
      return { kind: "route", screen: "LeadsInbox", params: { businessId: bizId, entityType: "BUSINESS" } };
    }
    if (sub.startsWith("catalog")) return { kind: "route", screen: "CatalogManager", params: { businessId: bizId } };
    if (sub.startsWith("inventory")) return { kind: "route", screen: "InventoryAlerts", params: { businessId: bizId } };
    const bulkDealMatch = /^bulk-deals\/([^/]+)$/.exec(sub);
    if (bulkDealMatch) {
      return { kind: "route", screen: "BulkDealDetail", params: { dealId: bulkDealMatch[1] } };
    }
    if (sub.startsWith("bulk")) return { kind: "route", screen: "BulkDealsManager", params: { businessId: bizId } };
    if (sub.startsWith("pg") || sub.startsWith("residents")) return { kind: "route", screen: "PgResidentsManager", params: { businessId: bizId } };
    if (sub.startsWith("verify")) return { kind: "route", screen: "VerificationCenter", params: { businessId: bizId } };
    if (sub.startsWith("settings")) return { kind: "route", screen: "BusinessSettings", params: { businessId: bizId } };
    if (sub.startsWith("store")) return { kind: "route", screen: "BusinessStoreHub", params: { businessId: bizId } };
    if (sub.startsWith("profile/preview")) return { kind: "route", screen: "BusinessDetail", params: { businessId: bizId } };
    if (sub.startsWith("profile/edit") || sub.startsWith("edit-profile")) {
      return { kind: "route", screen: "BusinessProfileEditor", params: { businessId: bizId } };
    }
    if (sub.startsWith("profile")) return { kind: "route", screen: "BusinessProfileHub", params: { businessId: bizId } };
    if (sub.startsWith("portfolio")) return { kind: "route", screen: "BusinessPortfolio", params: { businessId: bizId } };
    if (sub.startsWith("radius") || sub.startsWith("broadcast")) {
      return { kind: "route", screen: "BroadcastRadius", params: { businessId: bizId } };
    }
    if (sub.startsWith("requests")) return { kind: "route", screen: "BusinessRequests", params: { businessId: bizId } };
    if (sub.startsWith("community")) return { kind: "route", screen: "BusinessCommunity", params: { businessId: bizId } };
    if (sub.startsWith("hours")) return { kind: "route", screen: "HoursEditor", params: { businessId: bizId } };
    if (sub.startsWith("features")) return { kind: "route", screen: "BusinessFeatures", params: { businessId: bizId } };
    if (sub.startsWith("business")) return { kind: "route", screen: "BusinessHub", params: { businessId: bizId } };
    return { kind: "route", screen: "BusinessHome", params: { businessId: bizId } };
  }

  if ((match = /^\/business\/([^/]+)$/.exec(path))) {
    return { kind: "route", screen: "BusinessDetail", params: { businessId: match[1] } };
  }

  if ((match = /^\/provider\/([^/]+)\/manage(?:\/(.*))?$/.exec(path))) {
    const providerId = match[1];
    const sub = match[2] || "";
    if (sub === "dashboard" || sub.startsWith("dashboard/")) {
      return { kind: "route", screen: "ProviderDashboard", params: { providerId } };
    }
    if (sub.startsWith("availability")) return { kind: "route", screen: "ProviderAvailability", params: { providerId } };
    if (sub.startsWith("catalog")) return { kind: "route", screen: "ProviderCatalog", params: { providerId } };
    if (sub.startsWith("jobs")) return { kind: "route", screen: "ProviderJobs", params: { providerId } };
    if (sub.startsWith("find-work")) return { kind: "route", screen: "ProviderFindWork", params: { providerId } };
    if (sub.startsWith("inbox") || sub.startsWith("leads")) {
      return { kind: "route", screen: "ProviderLeadsInbox", params: { providerId, entityType: "PROVIDER" } };
    }
    if (sub.startsWith("reviews")) {
      return { kind: "route", screen: "ProviderReviews", params: { providerId, entityType: "PROVIDER" } };
    }
    if (sub.startsWith("verify")) return { kind: "route", screen: "ProviderVerification", params: { providerId } };
    if (sub.startsWith("money")) return { kind: "route", screen: "ProviderMoney", params: { providerId } };
    if (sub.startsWith("settings")) return { kind: "route", screen: "ProviderSettings", params: { providerId } };
    if (sub.startsWith("features")) return { kind: "route", screen: "ProviderFeatures", params: { providerId } };
    if (sub.startsWith("profile/preview")) return { kind: "route", screen: "ProviderDetail", params: { providerId } };
    if (sub.startsWith("profile/edit") || sub.startsWith("edit-profile")) {
      return { kind: "route", screen: "ProviderProfileEditor", params: { providerId } };
    }
    if (sub.startsWith("profile")) return { kind: "route", screen: "ProviderProfileHub", params: { providerId } };
    if (sub.startsWith("portfolio")) return { kind: "route", screen: "ProviderPortfolio", params: { providerId } };
    if (sub.startsWith("inventory")) return { kind: "route", screen: "ProviderInventory", params: { providerId } };
    if (sub.startsWith("community")) return { kind: "route", screen: "ProviderCommunity", params: { providerId } };
    return { kind: "route", screen: "ProviderHome", params: { providerId } };
  }

  if ((match = /^\/provider\/([^/]+)$/.exec(path))) {
    return { kind: "route", screen: "ProviderDetail", params: { providerId: match[1] } };
  }

  if ((match = /^\/place\/([^/]+)$/.exec(path))) {
    return { kind: "route", screen: "PlaceDetail", params: { placeId: match[1] } };
  }

  if (path === "/bulk") {
    return { kind: "route", screen: "CommunityHub", params: { initialTab: "deals" } };
  }

  if ((match = /^\/bulk\/([^/]+)$/.exec(path))) {
    return { kind: "route", screen: "BulkDealDetail", params: { dealId: match[1] } };
  }

  if ((match = /^\/request\/([^/]+)\/propose$/.exec(path))) {
    return { kind: "route", screen: "SubmitProposal", params: { requestId: match[1] } };
  }

  if ((match = /^\/request\/([^/]+)$/.exec(path))) {
    return { kind: "route", screen: "RequestDetail", params: { requestId: match[1] } };
  }

  if ((match = /^\/agreement\/([^/]+)$/.exec(path))) {
    return { kind: "route", screen: "Agreement", params: { agreementId: match[1] } };
  }

  if ((match = /^\/rate\/([^/]+)$/.exec(path))) {
    return { kind: "route", screen: "Rate", params: { targetId: match[1] } };
  }

  if ((match = /^\/chat\/([^/]+)$/.exec(path))) {
    return { kind: "route", screen: "ChatThread", params: { conversationId: match[1] } };
  }

  if (path === "/chats") {
    const scope = params.get("scope");
    const entityId = params.get("entityId") ?? params.get("id");
    if (scope || entityId) {
      return {
        kind: "route",
        screen: "ConversationList",
        params: { ...(scope ? { scope } : {}), ...(entityId ? { entityId } : {}) },
      };
    }
    return { kind: "route", screen: "ConversationList" };
  }

  if (path === "/community/activity") {
    return { kind: "route", screen: "CommunityActivity" };
  }

  if (path === "/community/new") {
    return { kind: "route", screen: "CommunityCompose" };
  }

  if (path === "/story/new") {
    return { kind: "route", screen: "StoryCompose" };
  }

  if (path === "/community-hub" || path === "/community") {
    return { kind: "route", screen: "CommunityHub" };
  }

  if ((match = /^\/community\/([^/]+)$/.exec(path))) {
    return { kind: "route", screen: "CommunityPostDetail", params: { postId: match[1] } };
  }

  if ((match = /^\/(?:user|u)\/([^/]+)$/.exec(path))) {
    return { kind: "route", screen: "PublicProfile", params: { userId: match[1] } };
  }

  if ((match = /^\/legal\/([^/]+)$/.exec(path))) {
    return { kind: "route", screen: "LegalDoc", params: { slug: match[1] } };
  }
  if (path === "/legal") {
    return { kind: "route", screen: "LegalIndex" };
  }

  if ((match = /^\/guide\/([^/]+)$/.exec(path))) {
    return { kind: "route", screen: "GuideDoc", params: { slug: match[1] } };
  }
  if (path === "/guide") {
    const role = params.get("role");
    return { kind: "route", screen: "GuideIndex", params: role ? { role } : undefined };
  }

  if ((match = /^\/settings\/([^/]+)$/.exec(path))) {
    const section = WEB_SETTINGS_SECTIONS[match[1]];
    if (section) {
      return { kind: "route", screen: "SettingsDetail", params: { section } };
    }
  }
  if (path === "/settings" || path === "/account") {
    return { kind: "route", screen: "AccountSettings" };
  }
  if (path === "/account/business-access") {
    return { kind: "route", screen: "BusinessAccess" };
  }
  if (path === "/business-login") {
    return { kind: "route", screen: "BusinessLogin" };
  }
  if (path === "/profile/edit") {
    return { kind: "route", screen: "ProfileEdit" };
  }
  if (path === "/manage") {
    return { kind: "route", screen: "ManageHub" };
  }
  if (path === "/onboard/business") {
    return { kind: "route", screen: "BusinessOnboard" };
  }
  if (path === "/onboard/provider") {
    return { kind: "route", screen: "ProviderOnboard" };
  }

  if (path.startsWith("/delivery")) return { kind: "route", screen: "DeliveryConsole" };
  if (path === "/appointments" || path === "/orders") return { kind: "route", screen: "MyAppointments" };
  if (path === "/queues") return { kind: "route", screen: "MyQueues" };
  if (path === "/stay" || path === "/pg" || path === "/my-stay") return { kind: "route", screen: "MyStay" };
  if (path === "/my-activity" || path === "/stories") return { kind: "route", screen: "MyActivity" };
  if (path === "/bookmarks") return { kind: "route", screen: "Bookmarks" };
  if (path === "/followers") return { kind: "route", screen: "Followers" };
  if (path === "/lists") return { kind: "route", screen: "Lists" };
  if (path === "/achievements") return { kind: "route", screen: "Achievements" };
  if (path === "/agreements") return { kind: "route", screen: "Agreements" };
  if (path === "/ask") return { kind: "route", screen: "AskCompose" };
  if (path === "/support") return { kind: "route", screen: "Support" };
  if (path === "/safety/contacts") return { kind: "route", screen: "EmergencyContacts" };
  if (path === "/safety" || path === "/emergency") return { kind: "route", screen: "SafetyHub" };
  if (path === "/notifications") return { kind: "route", screen: "Notifications" };
  if (path === "/search") return { kind: "route", screen: "Search" };
  if (path === "/categories") return { kind: "route", screen: "AllCategories" };
  if ((match = /^\/category\/([^/]+)$/.exec(path))) {
    return { kind: "route", screen: "CategoryListing", params: { categoryId: match[1] } };
  }
  if (path === "/requests") {
    return { kind: "route", screen: "Explore", params: { initialTab: "requests" } };
  }

  if ((match = /^\/track\/([^/]+)$/.exec(path))) {
    return { kind: "route", screen: "Tracking", params: { token: match[1] } };
  }

  const category = params.get("category");
  if (path === "/explore" && category) {
    return { kind: "route", screen: "CategoryListing", params: { categoryId: category } };
  }
  if (path === "/explore") {
    const tab = params.get("tab");
    return { kind: "route", screen: "Explore", params: tab ? { initialTab: tab } : undefined };
  }

  return { kind: "route", screen: "Notifications" };
}
