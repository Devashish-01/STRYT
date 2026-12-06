import { hasSellerFeature } from "./sellerFeatures";
import type { Business } from "@/types";
import type { Scope } from "@/services/marketplace/businessAccessService";

export interface BusinessToolAccess {
  isOwner: boolean;
  hasScope: (scope: Scope) => boolean;
  hasActiveDeliveries: boolean;
}

/** Authorization only. Package preferences and counts decide where to promote a tool. */
export function resolveBusinessToolVisibility(access: BusinessToolAccess, deliveryEnabled: boolean, business?: Business) {
  return {
    owner: access.isOwner,
    appointments: access.hasScope("appointments") && (hasSellerFeature(business, "bookings") || hasSellerFeature(business, "catalog") || hasSellerFeature(business, "delivery")),
    queue: access.hasScope("queue") && hasSellerFeature(business, "queue"),
    catalog: access.hasScope("catalog") && hasSellerFeature(business, "catalog"),
    leads: access.hasScope("leads") && hasSellerFeature(business, "leads"),
    messages: access.hasScope("leads"),
    qna: access.hasScope("leads") && hasSellerFeature(business, "qna"),
    hours: access.hasScope("catalog"),
    inventory: access.hasScope("catalog") && hasSellerFeature(business, "inventory"),
    bulkDeals: access.hasScope("catalog") && hasSellerFeature(business, "bulk_deals"),
    portfolio: access.hasScope("catalog") && hasSellerFeature(business, "portfolio"),
    payments: access.isOwner && hasSellerFeature(business, "payments"),
    posts: access.isOwner && hasSellerFeature(business, "posts"),
    liveDeliveries: deliveryEnabled && hasSellerFeature(business, "delivery") && access.hasScope("appointments"),
    myDeliveries: deliveryEnabled && (access.hasActiveDeliveries || (hasSellerFeature(business, "delivery") && access.hasScope("delivery"))),
    residents: access.hasScope("residents") && hasSellerFeature(business, "residents", false),
  };
}

type BusinessVisibility = ReturnType<typeof resolveBusinessToolVisibility>;

export function businessToolLinks(businessId: string, allowed: BusinessVisibility, queueUsed: boolean) {
  const base = `/business/${businessId}/manage`;
  return [
    ...(allowed.residents ? [{ to: `${base}/residents`, labelKey: "console_pg_residents" }] : []),
    ...(allowed.appointments ? [{ to: `${base}/appointments`, labelKey: "nav_appointments" }] : []),
    ...(allowed.queue ? [{ to: `${base}/queue`, labelKey: queueUsed ? "nav_queue" : "console_queue_setup" }] : []),
    ...(allowed.liveDeliveries ? [{ to: `${base}/deliveries`, labelKey: "bdial_live_deliveries" }] : []),
    ...(allowed.myDeliveries ? [{ to: `${base}/my-deliveries`, labelKey: "console_my_deliveries" }] : []),
    ...(allowed.catalog ? [
      { to: `${base}/store`, labelKey: "console_store_tools" },
      { to: `${base}/catalog`, labelKey: "scope_catalog" },
    ] : []),
    ...(allowed.leads ? [
      { to: `${base}/inbox`, labelKey: "console_reachouts" },
      { to: `${base}/requests`, labelKey: "console_find_requests" },
    ] : []),
    ...(allowed.inventory ? [{ to: `${base}/inventory`, labelKey: "pphub_inventory" }] : []),
    ...(allowed.bulkDeals ? [{ to: `${base}/bulk-deals`, labelKey: "console_bulk_deals" }] : []),
    ...(allowed.portfolio ? [{ to: `${base}/portfolio`, labelKey: "pon_step_portfolio" }] : []),
    ...(allowed.hours ? [{ to: `${base}/hours`, labelKey: "bdial_hours" }] : []),
    ...(allowed.qna ? [{ to: `${base}/qna`, labelKey: "qna_title" }] : []),
    ...(allowed.payments ? [{ to: `${base}/payments`, labelKey: "bdial_payments" }] : []),
    ...(allowed.posts ? [{ to: `${base}/community`, labelKey: "community" }] : []),
    ...(allowed.messages ? [{ to: `/chats?scope=BUSINESS&id=${encodeURIComponent(businessId)}`, labelKey: "messages_header" }] : []),
    ...(allowed.owner ? [
      { to: `${base}/profile`, labelKey: "profile" },
      { to: `${base}/reviews`, labelKey: "bdial_reviews" },
      { to: `${base}/features`, labelKey: "bdial_features" },
      { to: `${base}/settings`, labelKey: "settings" },
    ] : []),
  ];
}
