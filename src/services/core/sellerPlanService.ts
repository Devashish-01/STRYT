import { getSupabase } from "@/lib/supabaseClient";
import type { SellerFeature, SellerKind } from "@/lib/sellerFeatures";
import type { Mode, Offer, Plans, Trade } from "@/lib/sellerPlans";

export const planApiEnabled = import.meta.env.VITE_SELLER_PLANS_ENABLED === "true";
export interface Revision { id: string; author: string; groups: Plans; created: string; published: string | null; base: string | null }
export interface Member {
  id: string; kind: SellerKind; trade: Trade; mode: Mode; start: string; interested: boolean;
  week3: boolean; week4: boolean; completed: number; firstWeek: boolean; paid: number; revenue: number;
  expiry: string | null; active: string | null;
}
export interface Snapshot { current: string | null; versions: Revision[]; members: Member[] }
export interface Access {
  mode: Mode; tier: string; expires: string | null; current: Offer; offers: Offer[];
  allowed: SellerFeature[]; checkout: boolean;
}
type Rpc = {rpc: (name: string, args: Record<string, unknown>) => Promise<{data: unknown; error: {message:string} | null}>};
// Isolate the two pending migration signatures until database types are regenerated on staging.
async function call<T>(name: string, args: Record<string, unknown>) {
  const { data, error } = await (getSupabase() as unknown as Rpc).rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}
export function planAdmin(action: "read" | "draft" | "publish" | "enrol" | "interest" | "pause", payload: Record<string, unknown> = {}) {
  return call<Snapshot>("seller_plan_admin", { p_action: action, p_data: payload });
}
export async function getPlan(kind: SellerKind, id: string) {
  if (!planApiEnabled) return null;
  return call<Access | null>("seller_plan_access", { p_kind: kind, p_id: id });
}
