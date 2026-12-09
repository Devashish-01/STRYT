import { getSupabase } from "@/core/supabaseClient";
import { toApiError } from "@/core/lib/apiError";
import type { Database } from "@/core/types/database.types";

export type ListingCategoryChange = Database["public"]["Tables"]["listing_category_change_requests"]["Row"];
export type ListingKind = "business" | "provider";

export const listingCategoryReviewService = {
  async get(kind: ListingKind, id: string): Promise<ListingCategoryChange | null> {
    if (!id) return null;
    const column = kind === "business" ? "business_id" : "provider_id";
    const { data, error } = await getSupabase().from("listing_category_change_requests").select("*").eq(column, id)
      .neq("status", "SUPERSEDED").order("requested_at", { ascending: false }).limit(1).maybeSingle();
    if (error) throw toApiError(error);
    return data;
  },

  async pending(): Promise<ListingCategoryChange[]> {
    const { data, error } = await getSupabase().from("listing_category_change_requests").select("*")
      .eq("status", "PENDING").order("requested_at", { ascending: true });
    if (error) throw toApiError(error);
    return data ?? [];
  },

  async decide(id: string, approve: boolean): Promise<void> {
    const { error } = await getSupabase().rpc("review_listing_category_change", { p_request_id: id, p_approve: approve });
    if (error) throw toApiError(error);
  },
};
