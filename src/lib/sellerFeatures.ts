import { DELIVERY_AGENT_ENABLED } from "@/lib/features";

export const SELLER_FEATURES = {
  catalog: "Products and services",
  inventory: "Stock tracking",
  bookings: "Bookings and appointments",
  queue: "Live walk-in queue",
  delivery: "Home delivery",
  bulk_deals: "Group and bulk deals",
  leads: "Customer requests and quotes",
  qna: "Public questions and answers",
  payments: "Digital payments",
  portfolio: "Work portfolio",
  posts: "Posts and stories",
  team: "Staff and business access",
  residents: "PG residents & monthly rent",
} as const;

export type SellerFeature = keyof typeof SELLER_FEATURES;
export type SellerKind = "business" | "provider";

export interface SellerFeatureConfig {
  planTools?: SellerFeature[] | null;
  packageKey?: string | null;
  featuresConfigured?: boolean;
  enabledFeatures?: SellerFeature[] | null;
}

const BUSINESS_ONLY = new Set<SellerFeature>(["queue", "delivery", "bulk_deals", "qna", "team", "residents"]);
const CATALOG_DEPENDENTS = new Set<SellerFeature>(["inventory", "delivery", "bulk_deals"]);
const COMMERCE_LAYOUTS = new Set(["shop", "dining", "takeaway"]);

export function eligibleFeature(kind: SellerKind, feature: SellerFeature, layout?: string | null) {
  if (kind === "provider" && BUSINESS_ONLY.has(feature)) return false;
  if (feature === "residents") return layout === "stay";
  if (feature === "bulk_deals") return COMMERCE_LAYOUTS.has(layout ?? "");
  if (layout && (feature === "delivery" || feature === "inventory")) return COMMERCE_LAYOUTS.has(layout);
  return true;
}

export function sellerFeatureOptions(kind: SellerKind): SellerFeature[] {
  return (Object.keys(SELLER_FEATURES) as SellerFeature[]).filter((feature) =>
    (kind === "business" || !BUSINESS_ONLY.has(feature)) && (feature !== "delivery" || DELIVERY_AGENT_ENABLED),
  );
}

export function toggleSellerFeature(features: readonly SellerFeature[], feature: SellerFeature): SellerFeature[] {
  if (features.includes(feature)) {
    return features.filter((item) => item !== feature && !(feature === "catalog" && CATALOG_DEPENDENTS.has(item)));
  }
  return [...new Set([...features, ...(CATALOG_DEPENDENTS.has(feature) ? (["catalog"] as const) : []), feature])];
}

export function hasSellerFeature(
  seller: SellerFeatureConfig | null | undefined,
  feature: SellerFeature,
  legacy = true,
): boolean {
  if (feature === "delivery" && !DELIVERY_AGENT_ENABLED) return false;
  if (!seller?.featuresConfigured) return legacy;
  const features = seller.enabledFeatures ?? [];
  // Older campaigns still need fulfilment even if this seller cannot start another one.
  return features.includes(feature) && (feature === "bulk_deals" || !CATALOG_DEPENDENTS.has(feature) || features.includes("catalog"));
}

// Existing fulfilment screens still use hasSellerFeature to keep older work reachable.
export function canStartSellerWork(seller: SellerFeatureConfig | null | undefined, feature: SellerFeature, legacy = true) {
  return (!seller?.planTools || seller.planTools.includes(feature)) && hasSellerFeature(seller, feature, legacy);
}

export function sellerToolFeature(segment: string, kind: SellerKind): SellerFeature | undefined {
  switch (segment) {
    case "store": case "catalog": return "catalog";
    case "inventory": return "inventory";
    // The provider's existing jobs and unpaid work remain reachable even with new bookings off.
    case "jobs": return kind === "provider" ? undefined : "bookings";
    case "queue": return "queue";
    case "deliveries": case "delivery-settings": return "delivery";
    case "bulk-deals": return "bulk_deals";
    case "inbox": case "requests": case "find-work": return "leads";
    case "qna": return "qna";
    case "payments": case "money": return "payments";
    case "portfolio": return "portfolio";
    case "community": case "broadcast": return "posts";
    case "access": case "team": return kind === "business" ? "team" : undefined;
    case "residents": return kind === "business" ? "residents" : undefined;
  }
}
