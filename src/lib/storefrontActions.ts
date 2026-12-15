/**
 * Dynamic Storefront Action Engine
 *
 * Implements the Round 2 specification from brainstorm.md:
 * Eliminates static "Book Appointment" buttons for retail, kiranas, supermarkets,
 * bakeries, and cloud kitchens, dynamically resolving primary and secondary actions
 * from the business operating model and fulfillment capabilities.
 */

import type { Business } from "@/types/marketplace";
import { resolvePackage, BUSINESS_PACKAGES, type BusinessPackageKey } from "@/lib/businessPackages";
import { canStartSellerWork } from "@/lib/sellerFeatures";

export type StorefrontFulfillmentKind =
  | "RETAIL_COMMERCE"
  | "FOOD_DINING_TAKEAWAY"
  | "SERVICE_APPOINTMENT"
  | "FIELD_SERVICE_DISPATCH"
  | "BATCH_OR_SESSION"
  | "PROFESSIONAL_QUOTE"
  | "RETAIL_SHOWROOM";

export interface ResolvedStorefrontActions {
  operatingModel: StorefrontFulfillmentKind;
  isCommerce: boolean;
  canDeliver: boolean;
  canPickup: boolean;
  canBookSlot: boolean;
  canJoinQueue: boolean;
  primaryCtaLabel: string;
  closedLabel: string;
  ownerManagementLabel: string;
  ownerManagementPath: string;
  catalogHeading: string;
  ctaIcon: "cart" | "clock" | "package";
}

export function configuredOperatingModel(
  key: BusinessPackageKey,
  hasCatalog: boolean,
): StorefrontFulfillmentKind {
  switch (key) {
    case "shop": return "RETAIL_COMMERCE";
    case "takeaway": case "dining": return "FOOD_DINING_TAKEAWAY";
    case "salon": case "fitness": case "stay": return "SERVICE_APPOINTMENT";
    case "homeservice": return "FIELD_SERVICE_DISPATCH";
    case "learning": return "BATCH_OR_SESSION";
    case "professional": return "PROFESSIONAL_QUOTE";
    default: return hasCatalog ? "RETAIL_COMMERCE" : "SERVICE_APPOINTMENT";
  }
}

export function isCommerceBusiness(
  b: Pick<Business, "operatingModel" | "packageKey" | "categoryName" | "subCategory" | "categoryId" | "catalog">,
): boolean {
  const pkgKey = resolvePackage(b);
  const pkg = BUSINESS_PACKAGES[pkgKey];
  const model = b.operatingModel ?? configuredOperatingModel(pkgKey, Boolean(b.catalog?.length && !pkg.bookingsDefault));
  return model === "RETAIL_COMMERCE" || model === "FOOD_DINING_TAKEAWAY" || model === "RETAIL_SHOWROOM";
}

export function resolveStorefrontActions(
  b: Business,
  t: (key: string) => string
): ResolvedStorefrontActions {
  const pkgKey = resolvePackage(b);
  const pkg = BUSINESS_PACKAGES[pkgKey];

  const model = b.operatingModel ?? configuredOperatingModel(pkgKey, Boolean(b.catalog?.length && !pkg.bookingsDefault));

  const isCommerce = model === "RETAIL_COMMERCE" || model === "FOOD_DINING_TAKEAWAY" || model === "RETAIL_SHOWROOM";

  const canDeliver = canStartSellerWork(b, "delivery", b.deliveryEnabled === true || Boolean(b.fulfillmentCapabilities?.delivery));
  // The database sets `pickup` for anything with a catalogue, and a PG's rooms or a salon's services are a catalogue too.
  // Only a listing that sells goods or food has something to collect.
  const canPickup = isCommerce && canStartSellerWork(b, "catalog", b.fulfillmentCapabilities?.pickup !== false)
    && b.fulfillmentCapabilities?.pickup !== false;
  const canBookSlot = canStartSellerWork(b, "bookings", !isCommerce && (b.bookingsEnabled ?? pkg.bookingsDefault));
  const canJoinQueue = canStartSellerWork(b, "queue", b.fulfillmentCapabilities?.queue !== false);

  let primaryCtaLabel = pkg.primaryCtaLabel;
  let closedLabel = pkg.bookingClosedLabel;
  let ctaIcon: "cart" | "clock" | "package" = isCommerce ? "cart" : "clock";

  if (isCommerce) {
    if (canDeliver && canPickup) {
      primaryCtaLabel = t("order_now") || "Order Delivery / Pickup";
    } else if (canDeliver) {
      primaryCtaLabel = t("order_delivery") || "Order for Delivery";
    } else {
      primaryCtaLabel = t("in_store_pickup") || "Order / In-Store Pickup";
    }
    closedLabel = t("store_closed_now") || "Store closed right now";
    ctaIcon = "cart";
  }

  const ownerManagementLabel = isCommerce
    ? (t("orders_and_fulfillment") || "Orders & Fulfillment")
    : (t("view_appointments") || "View Appointments");

  const ownerManagementPath = isCommerce && canDeliver
    ? `/business/${b.id}/manage/deliveries`
    : `/business/${b.id}/manage/appointments`;

  const catalogHeading = pkg.catalogNoun;

  return {
    operatingModel: model,
    isCommerce,
    canDeliver,
    canPickup,
    canBookSlot,
    canJoinQueue,
    primaryCtaLabel,
    closedLabel,
    ownerManagementLabel,
    ownerManagementPath,
    catalogHeading,
    ctaIcon,
  };
}
