import { getSupabase, currentUserId } from "@/lib/supabaseClient";

export type PaymentUpiContextType =
  | "APPOINTMENT"
  | "QUEUE_TOKEN"
  | "AGREEMENT"
  | "BULK_DEAL"
  | "PG_RESIDENT"
  | "WALK_IN"
  | "CUSTOM";

export interface ResolveUpiArgs {
  targetType: "BUSINESS" | "PROVIDER";
  targetId: string;
  contextType: PaymentUpiContextType;
  contextId?: string | null;
}

/**
 * Resolves a seller's payee UPI ID via the authorization-checked
 * `get_payment_upi_destination` RPC (SEC-18) so UPI handles are never exposed
 * on public business/provider listing reads.
 */
export async function resolvePaymentUpiId(args: ResolveUpiArgs): Promise<string | null> {
  if (!args.targetId) return null;
  const uid = await currentUserId();
  if (!uid) return null;
  const sb = getSupabase();
  if (typeof sb.rpc !== "function") return null;
  const { data, error } = await (sb.rpc as any)("get_payment_upi_destination", {
    p_target_type: args.targetType,
    p_target_id: args.targetId,
    p_context_type: args.contextType,
    p_context_id: args.contextId ?? undefined,
  });
  if (error) return null;
  return typeof data === "string" && data.trim() ? data.trim() : null;
}

/** Explicitly clears an owned listing's isolated UPI handle via `set_listing_upi` (SEC-18). */
export async function clearListingUpi(targetType: "BUSINESS" | "PROVIDER", targetId: string): Promise<void> {
  const sb = getSupabase();
  const { error } = await (sb.rpc as any)("set_listing_upi", {
    p_target_type: targetType,
    p_target_id: targetId,
    p_upi_id: "",
  });
  if (error) throw error;
}
