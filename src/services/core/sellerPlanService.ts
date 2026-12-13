import { getSupabase } from "@/lib/supabaseClient";
import type { SellerFeature, SellerKind } from "@/lib/sellerFeatures";
import type { Mode, Offer, Plans, Trade } from "@/lib/sellerPlans";

export const planApiEnabled = import.meta.env.VITE_SELLER_PLANS_ENABLED !== "false";
export interface Revision { id: string; author: string; groups: Plans; created: string; published: string | null; base: string | null }
export interface Member {
  id: string; kind: SellerKind; trade: Trade; mode: Mode; start: string; interested: boolean;
  week3: boolean; week4: boolean; completed: number; firstWeek: boolean; paid: number; revenue: number;
  expiry: string | null; active: string | null; claimed: string | null;
}
export interface Snapshot { current: string | null; versions: Revision[]; members: Member[]; promotion: boolean; days: number }
export interface Access {
  mode: Mode; tier: string; expires: string | null; current: Offer; offers: Offer[];
  allowed: SellerFeature[]; checkout: boolean;
  version: string; trade: Trade; eligible: boolean; started: string | null;
  days: number; enrolled: boolean; promotion: boolean;
}
type Rpc = {rpc: (name: string, args: Record<string, unknown>) => Promise<{data: unknown; error: {message:string} | null}>};
// Keep the private plan schema behind the public RPC boundary.
async function call<T>(name: string, args: Record<string, unknown>) {
  const { data, error } = await (getSupabase() as unknown as Rpc).rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}
export function planAdmin(action: "read" | "draft" | "publish" | "promotion" | "extend", payload: Record<string, unknown> = {}) {
  return call<Snapshot>("seller_plan_admin", { p_action: action, p_data: payload });
}
export async function getPlan(kind: SellerKind, id: string) {
  if (!planApiEnabled) return null;
  return call<Access | null>("seller_plan_access", { p_kind: kind, p_id: id });
}
export function selectPlan(kind: SellerKind, id: string, tier: string, access: Access) {
  return call<Access>("seller_select_plan", {p_kind: kind, p_id: id, p_tier: tier, p_version: access.version, p_days: access.days});
}
export function workflow<T>(kind: SellerKind, id: string, action: string, data: Record<string, unknown> = {}) {
  return call<T>("seller_workflow", {p_kind: kind, p_id: id, p_action: action, p_data: data});
}
export async function getPlanTools(kind: SellerKind, id: string) {
  if (!planApiEnabled) return null;
  // Keep the storefront and existing work readable when eligibility cannot be refreshed.
  return call<SellerFeature[] | null>("seller_plan_tools", {p_kind: kind, p_id: id}).catch(() => []);
}
