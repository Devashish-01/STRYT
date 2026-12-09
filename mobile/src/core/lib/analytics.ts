import Constants from "expo-constants";
import { Platform } from "react-native";
import { syncStore } from "../adapters/storage";
import { getSupabase } from "../supabaseClient";
import { scrubValue } from "./scrubPii";
import type { Json } from "../types/database.types";

export const EVENTS = {
  OTP_SENT: "otp_sent",
  OTP_VERIFIED: "otp_verified",
  OTP_FAILED: "otp_failed",
  SIGNUP_COMPLETED: "signup_completed",
  REQUEST_VIEWED: "request_viewed",
  SEARCH_PERFORMED: "search_performed",
  SELLER_VIEWED: "seller_viewed",
  SELLER_CONTACTED: "seller_contacted",
  NOTIFICATION_OPENED: "notification_opened",
  SHARE_LINK_OPENED: "share_link_opened",
  DELIVERY_DECLINED: "delivery_declined",
} as const;

export type SellerRef = { type: "business" | "provider"; id: string };

type RequestEntry = "feed" | "notification" | "share_link" | "map" | "profile" | "direct";
type SellerEntry = "search" | "map" | "feed" | "category" | "notification" | "share_link" | "direct";

export interface ClientEvents {
  otp_sent: { is_native: boolean; is_resend: boolean };
  otp_verified: { is_native: boolean; is_auto_verified: boolean };
  otp_failed: { step: "send" | "verify" | "bridge" | "session"; error_code: string; provider_error_code?: string; is_native?: boolean };
  signup_completed: { interest_count: number; has_location: boolean };
  request_viewed: { request_id: string; is_guest: boolean; is_viewer_seller: boolean; entry_source?: RequestEntry };
  search_performed: { surface: "search" | "map" | "category"; has_query: boolean; category_id?: string; result_count: number; is_guest: boolean };
  notification_opened: { notification_type: string; is_push: boolean };
  share_link_opened: { link_type: "tracking"; is_valid: boolean };
  seller_viewed: { is_guest: boolean; entry_source?: SellerEntry };
  seller_contacted: { contact_method: "call" | "directions" };
  delivery_declined: { assignment_type: "single" | "run"; delivery_id?: string };
}

export type ClientEventName = (typeof EVENTS)[keyof typeof EVENTS];

type SellerRequired = typeof EVENTS.SELLER_VIEWED | typeof EVENTS.SELLER_CONTACTED;
type SellerOptional = typeof EVENTS.DELIVERY_DECLINED;
type TrackArgs<N extends ClientEventName> = N extends SellerRequired
  ? [props: ClientEvents[N], seller: SellerRef]
  : N extends SellerOptional
    ? [props: ClientEvents[N], seller?: SellerRef]
    : [props: ClientEvents[N]];

const ACTOR_ROLE: Partial<Record<ClientEventName, "staff">> = { [EVENTS.DELIVERY_DECLINED]: "staff" };
const MAX_PER_SESSION = 500;
let sent = 0;

const SESSION_KEY = "stryt_analytics_session";

function sessionId(): string {
  try {
    const existing = syncStore.getItem(SESSION_KEY);
    if (existing) return existing;
    const fresh = `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    syncStore.setItem(SESSION_KEY, fresh);
    return fresh;
  } catch {
    return "s_unknown";
  }
}

function platform(): "web" | "android" | "ios" {
  return Platform.OS === "android" || Platform.OS === "ios" ? Platform.OS : "web";
}

export function track<N extends ClientEventName>(name: N, ...args: TrackArgs<N>): void {
  try {
    if (sent >= MAX_PER_SESSION) return;
    sent++;
    const [props, seller] = args as unknown as [ClientEvents[N], SellerRef | undefined];
    void send(name, props, seller);
  } catch {
    // Analytics must never throw.
  }
}

export function resetAnalyticsSession(): void {
  try {
    sent = 0;
    syncStore.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

async function send(name: ClientEventName, props: object, seller: SellerRef | undefined): Promise<void> {
  try {
    const sb = getSupabase();
    const safe = (scrubValue(props) ?? {}) as NonNullable<Json>;
    await sb.from("events").insert({
      name,
      props: safe,
      session_id: sessionId(),
      app_version: Constants.expoConfig?.version ?? "1.0.107",
      source: "client",
      platform: platform(),
      seller_type: seller?.type ?? null,
      seller_id: seller?.id ?? null,
      actor_role: ACTOR_ROLE[name] ?? "customer",
    });
  } catch {
    // Fire-and-forget.
  }
}

