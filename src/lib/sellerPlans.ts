import { SELLER_FEATURES, eligibleFeature, type SellerFeature, type SellerKind } from "./sellerFeatures";

export const trades = {
  dining: "Dining", takeaway: "Takeaway", salon: "Salon", shop: "Shop", grocery: "Grocery",
  fashion: "Fashion", electronics: "Electronics", homeservice: "Home service", learning: "Learning",
  fitness: "Fitness", professional: "Professional", pro_consult: "Advisory", pro_services: "Design & development",
  events: "Events", stay: "PG & stay", generic: "Other",
};
export type Trade = keyof typeof trades;
export const tradeKeys = Object.keys(trades) as Trade[];
export const sellerKinds: SellerKind[] = ["business", "provider"];
export const featureKeys = Object.keys(SELLER_FEATURES) as SellerFeature[];
export const layoutFor = (trade: Trade) => ["grocery", "fashion", "electronics"].includes(trade) ? "shop"
  : trade.startsWith("pro_") ? "professional" : trade;
export type Offer = {
  id: string; name: string; price: number; archived: boolean; features: SellerFeature[];
  items: number | null; photos: number | null; staff: number;
  assignments?: boolean; reminders?: boolean;
};
export type Plans = Record<string, Offer[]>;
export type Mode = "preview" | "trial" | "enforce";
export const groupKey = (kind: SellerKind, trade: Trade) => kind + ":" + trade;
export const catalogTools: SellerFeature[] = ["inventory", "delivery", "bulk_deals"];
export const optionsFor = (kind: SellerKind, trade: Trade) => featureKeys.filter(f => eligibleFeature(kind, f, layoutFor(trade)));
export function toggleOffer(features: SellerFeature[], id: SellerFeature) {
  if (features.includes(id)) return features.filter(x => x !== id && !(id === "catalog" && catalogTools.includes(x)));
  return Array.from(new Set<SellerFeature>([...features, ...(catalogTools.includes(id) ? ["catalog" as const] : []), id]));
}

export function defaultPlans(): Plans {
  const result: Plans = {};
  for (const kind of sellerKinds) for (const trade of tradeKeys) {
    const biz = kind === "business";
    const features = optionsFor(kind, trade).filter(f => {
      if (["inventory", "delivery"].includes(f)) return biz && ["dining", "takeaway", "shop"].includes(layoutFor(trade));
      if (f === "queue") return ["salon", "dining", "takeaway", "shop", "fitness", "learning"].includes(layoutFor(trade));
      return f !== "bookings" || !biz || trade !== "takeaway";
    });
    const free = features.filter(f => !["inventory", "bulk_deals", "team", "residents"].includes(f));
    const pro = { id: "pro", name: "Pro", price: biz ? 49900 : 19900, archived: false, features,
      items: biz ? null : 100, photos: biz ? 8 : null, staff: biz ? 3 : 0,
      assignments: biz && trade === "salon", reminders: !biz && trade === "homeservice" };
    result[groupKey(kind, trade)] = [
      { id: "free", name: "Free", price: 0, archived: false, features: free, items: 25, photos: biz ? 4 : null, staff: 0 },
      pro,
      { ...pro, id: "premium", name: "Premium", price: biz ? 149900 : 49900, items: null, staff: biz ? 10 : 0,
        assignments: biz && features.includes("bookings"), reminders: !biz && features.includes("leads") },
    ];
  }
  return result;
}

const record = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const integer = (v: unknown, max: number) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= max;
export function validatePlans(input: unknown): asserts input is Plans {
  if (!record(input) || Object.keys(input).length !== 32) throw Error("Expected all 32 seller groups.");
  for (const kind of sellerKinds) for (const trade of tradeKeys) {
    const key = groupKey(kind, trade), offers = input[key], ids = new Set<string>();
    const available = optionsFor(kind, trade);
    if (!Array.isArray(offers) || !offers.length || offers.length > 12) throw Error("Check plans in " + key);
    for (const p of offers) {
      const fail = () => Error("Check name, price, limits and feature dependencies in " + key + " / " + String(p?.id));
      if (!record(p) || typeof p.id !== "string" || !/^[a-z][a-z0-9_]{0,30}$/.test(p.id) || ids.has(p.id)
        || typeof p.archived !== "boolean" || typeof p.name !== "string" || !p.name.trim() || p.name.length > 50
        || !integer(p.price, 10000000) || (p.id === "free" ? p.price !== 0 || p.archived : Number(p.price) < 100)
        || !integer(p.staff, kind === "business" ? 100 : 0)
        || (p.items !== null && !integer(p.items, 100000)) || (p.photos !== null && !integer(p.photos, 100))
        || !Array.isArray(p.features) || new Set(p.features).size !== p.features.length) throw fail();
      const enabled = p.features;
      if (enabled.some(f => !available.includes(f) || (catalogTools.includes(f) && !enabled.includes("catalog")))
        || (Number(p.staff) > 0) !== enabled.includes("team")
        || (p.assignments !== undefined && typeof p.assignments !== "boolean")
        || (p.reminders !== undefined && typeof p.reminders !== "boolean")
        || (p.assignments && (kind !== "business" || !enabled.includes("team") || !enabled.includes("bookings")))
        || (p.reminders && (kind !== "provider" || !enabled.includes("leads")))) throw fail();
      ids.add(p.id);
    }
    if (!ids.has("free")) throw Error("Missing Free in " + key);
  }
}

// The HTML matrix also contains non-commercial surfaces and proposed capabilities.
// Only the shipped switches can change. Never evaluate HTML or trust embedded inventory.
export function importPlans(raw: unknown): Plans {
  if (!record(raw)) throw Error("Invalid file");
  if (raw.format === "stryt-plans-v1") {
    validatePlans(raw.groups);
    return raw.groups;
  }
  if (raw.schemaVersion !== 1 || !record(raw.state)) throw Error("Unsupported matrix version.");
  const { edits, pricing, tiers } = raw.state;
  if (!record(edits) || !record(pricing) || !Array.isArray(tiers) || !tiers.every(t => record(t) && typeof t.id === "string"))
    throw Error("Missing matrix terms.");
  const order = tiers.map(t => t.id);
  const result = defaultPlans();
  const cell = (key: string) => { const x = edits[key]; return record(x) ? x : {}; };
  for (const kind of sellerKinds) for (const trade of tradeKeys) {
    const key = groupKey(kind, trade);
    for (const p of result[key]) {
      if (!order.includes(p.id)) throw Error("Missing matrix tier " + p.id);
      const local = pricing[key + ":" + p.id];
      const term = record(local) ? local : tiers.find(t => t.id === p.id);
      if (term?.period !== "Monthly") throw Error("Only monthly plans are supported.");
      if (term.price !== "") {
        if (typeof term.price !== "string" || !/^\d+(\.\d{1,2})?$/.test(term.price)) throw Error("Invalid price in " + key);
        p.price = Math.round(Number(term.price) * 100);
      }
      p.features = optionsFor(kind, trade).filter(id => {
        const global = cell("F:" + id), exact = cell("T:" + id + ":" + trade + ":" + kind);
        const level = cell("L:" + id + ":" + p.id).value;
        const min = exact.tier || global.tier;
        if (global.action === "Remove" || cell("K:" + id + ":" + kind).value === "Exclude" ||
          exact.value === "Exclude" || level === "Exclude" || min === "none") return false;
        if (min && !order.includes(min)) throw Error("Unknown tier for " + id);
        if (min) return order.indexOf(p.id) >= order.indexOf(min);
        return level === "Include" || Boolean(exact.value) || p.features.includes(id);
      });
      p.staff = p.features.includes("team") ? p.staff || 3 : 0;
      if (!p.features.includes("team") || !p.features.includes("bookings")) p.assignments = false;
      if (!p.features.includes("leads")) p.reminders = false;
    }
  }
  validatePlans(result);
  return result;
}
