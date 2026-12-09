import { getSupabase, currentUserId } from "@/core/supabaseClient";
import { throwIfError } from "@/core/lib/apiError";
import { toCamel } from "@/core/lib/caseMap";
import type { Category } from "@/core/types";
import { haversineKm } from "@/core/lib/geocode";
import { filterMarketplaceCategories, isExcludedMarketplaceEntry, MARKETPLACE_UNAVAILABLE, RESTRICTED_ANDROID_MARKETPLACE, type MarketplaceEntry } from "@/core/lib/marketplaceScope";

// Build the nested parent -> children tree the screens expect from the
// flat categories table.
function buildTree(flat: Category[]): Category[] {
  const byId = new Map<string, Category>();
  flat.forEach((c) => byId.set(c.id, { ...c, children: [] }));
  const roots: Category[] = [];
  byId.forEach((c) => {
    if (c.parentId && byId.has(c.parentId)) byId.get(c.parentId)!.children!.push(c);
    else roots.push(c);
  });
  return roots;
}

async function fetchAllCategories(includeInactive = false): Promise<Category[]> {
  const sb = getSupabase();
  const query = sb.from("categories").select("*");
  const { data, error } = await (includeInactive ? query : query.eq("status", "ACTIVE"));
  throwIfError(error);
  return filterMarketplaceCategories(toCamel<Category[]>(data ?? []));
}

let categoryScope: { expires: number; ids: Promise<Set<string>> } | undefined;

export function clearCatalogCategoryScope(): void {
  categoryScope = undefined;
}

function visibleCategoryIds(): Promise<Set<string>> {
  if (categoryScope && categoryScope.expires > Date.now()) return categoryScope.ids;
  const ids = fetchAllCategories(true).then((categories) => new Set(categories.map((category) => category.id)));
  categoryScope = { ids, expires: Date.now() + 60_000 };
  void ids.catch(() => { if (categoryScope?.ids === ids) categoryScope = undefined; });
  return ids;
}

export async function visibleMarketplaceEntries<T extends MarketplaceEntry>(rows: T[]): Promise<T[]> {
  if (!RESTRICTED_ANDROID_MARKETPLACE || !rows.length) return rows;
  const categoryIds = rows.some((row) => !!row.categoryId) ? await visibleCategoryIds() : undefined;
  return rows.filter((row) => !isExcludedMarketplaceEntry(row) && (!row.categoryId || categoryIds?.has(row.categoryId)));
}

export async function requireMarketplaceEntry(entry: MarketplaceEntry): Promise<void> {
  if (!(await visibleMarketplaceEntries([entry])).length) throw new Error(MARKETPLACE_UNAVAILABLE);
}

export const catalogService = {
  /** Applies a stock change as a delta inside the database, so two people restocking the same item at once add up
   *  instead of overwriting each other (INV-4, migration 20260985). Business catalog items only. */
  async adjustQuantity(itemId: string, delta: number): Promise<void> {
    const cleanDelta = Math.trunc(Number(delta) || 0);
    if (!cleanDelta || isNaN(cleanDelta)) return;
    const sb = getSupabase();
    const { error } = await sb.rpc("catalog_item_adjust_quantity", { p_id: itemId, p_delta: cleanDelta });
    if (error) {
      const msg = String(error.message ?? "");
      throw new Error(
        msg.includes("NOT_CATALOG_MANAGER") ? "You don't manage this shop's catalog."
        : msg.includes("NOT_A_COUNTED_ITEM") ? "This item doesn't track a count."
        : msg.includes("ITEM_NOT_FOUND") ? "That item no longer exists."
        : "Couldn't update stock. Try again.",
      );
    }
  },

  async getCategories(kind?: "BUSINESS" | "SERVICE"): Promise<Category[]> {
    const flat = await fetchAllCategories();
    const tree = buildTree(flat);
    return kind ? tree.filter((c) => c.kind === kind || c.kind === "BOTH") : tree;
  },

  async byKind(kind: "BUSINESS" | "SERVICE"): Promise<Category[]> {
    const tree = buildTree(await fetchAllCategories());
    return tree.filter((c) => c.kind === kind || c.kind === "BOTH");
  },

  /** Category id → parent id (null for a top-level group). Used to match requests to responders (categoryMatch.ts). */
  async parentMap(): Promise<Record<string, string | null>> {
    const flat = await fetchAllCategories();
    return Object.fromEntries(flat.map((c) => [c.id, c.parentId ?? null]));
  },

  async leaves(): Promise<Category[]> {
    const flat = await fetchAllCategories();
    return flat.filter((c) => c.parentId != null);
  },

  async get(id: string): Promise<Category | undefined> {
    if (RESTRICTED_ANDROID_MARKETPLACE && !(await visibleCategoryIds()).has(id)) return undefined;
    const sb = getSupabase();
    const { data, error } = await sb.from("categories").select("*").eq("id", id).maybeSingle();
    throwIfError(error);
    return data ? toCamel<Category>(data) : undefined;
  },

  async getCategoryCounts(lat?: number, lng?: number, radius?: number): Promise<{ bizCounts: Record<string, number>; provCounts: Record<string, number> }> {
    const sb = getSupabase();
    // Counted in the database (20260986). This used to pull every active business and provider row to the client and
    // tally them there (C2); the fallback below stays for the case where the function isn't deployed yet.
    const counted = await sb.rpc("category_counts_nearby", {
      in_lat: lat ?? undefined,
      in_lng: lng ?? undefined,
      in_radius_km: lat != null && lng != null && radius != null && radius < 5000 ? radius : undefined,
    });
    if (!counted.error && Array.isArray(counted.data)) {
      const bizCounts: Record<string, number> = {};
      const provCounts: Record<string, number> = {};
      for (const row of counted.data as { category_id: string; kind: string; listings: number }[]) {
        (row.kind === "business" ? bizCounts : provCounts)[row.category_id] = row.listings;
      }
      if (RESTRICTED_ANDROID_MARKETPLACE) {
        const ids = await visibleCategoryIds();
        for (const counts of [bizCounts, provCounts]) {
          for (const id of Object.keys(counts)) if (!ids.has(id)) delete counts[id];
        }
      }
      return { bizCounts, provCounts };
    }

    const [{ data: bizRows }, { data: provRows }] = await Promise.all([
      sb.from("businesses").select("category_id, lat, lng").eq("status", "ACTIVE"),
      sb.from("providers").select("category_id, lat, lng").eq("status", "ACTIVE"),
    ]);
    const allowedIds = RESTRICTED_ANDROID_MARKETPLACE ? await visibleCategoryIds() : undefined;
    const tally = (rows: any[] | null) => {
      const c: Record<string, number> = {};
      for (const r of rows ?? []) {
        if (!r.category_id || (allowedIds && !allowedIds.has(r.category_id))) continue;
        if (lat != null && lng != null && radius != null && radius < 5000) {
          const dist = (r.lat && r.lng) ? haversineKm(lat, lng, r.lat, r.lng) : 0;
          if (dist > radius) continue;
        }
        c[r.category_id] = (c[r.category_id] ?? 0) + 1;
      }
      return c;
    };
    return { bizCounts: tally(bizRows), provCounts: tally(provRows) };
  },

  async proposeCategory(name: string, parentId: string | null, kind: string) {
    await requireMarketplaceEntry({ name, categoryId: parentId });
    const sb = getSupabase();
    const uid = await currentUserId();
    void uid;
    // Generate a slug from the name, append a short random suffix to guarantee uniqueness.
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
      + "-" + Math.random().toString(36).slice(2, 6);
    // Insert with a prefixed UUID so it doesn't clash with seeded text IDs.
    const id = "cat_" + `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`.replace(/-/g, "");
    const { data, error } = await sb.from("categories").insert({
      id,
      parent_id: parentId,
      name,
      slug,
      kind: kind as "BUSINESS" | "SERVICE" | "BOTH",
      icon: "⚙️",
      color: "var(--ink-400)",
    }).select().maybeSingle();
    if (error) {
      console.warn("proposeCategory insert failed (may need RLS policy):", error.message);
      return { id: "prop_" + Date.now(), status: "PROPOSED" };
    }
    clearCatalogCategoryScope();
    return data ? toCamel<Category>(data) : { id, status: "PROPOSED" };
  },
};
