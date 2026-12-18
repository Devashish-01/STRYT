// Regular visits (ISSUE-050): a customer asks a provider or business to come on fixed days at a fixed hour
// (a cook every day at 8 am). The seller accepts once; the server then books each visit as its own ACCEPTED
// appointment a week ahead (supabase/migrations/20261218100000_regular_visit_plans.sql), so attendance, skipping
// one day and payment work exactly like any other booking.
import { getSupabase, currentUserId } from "@/lib/supabaseClient";
import { errorMessage } from "@/lib/errorMessage";

export type VisitTargetType = "BUSINESS" | "PROVIDER";
export type VisitPlanStatus = "PENDING" | "ACTIVE" | "PAUSED" | "DECLINED" | "CANCELLED" | "ENDED";
export type VisitPlanAction = "PAUSE" | "RESUME" | "CANCEL";
export type VisitPlanSide = "CUSTOMER" | "OWNER" | "SYSTEM";

export interface VisitPlan {
  id: string;
  targetType: VisitTargetType;
  targetId: string;
  targetOwnerUserId: string;
  targetName: string;
  targetAvatar?: string;
  customerUserId: string;
  customerName: string;
  customerAvatar?: string;
  serviceId?: string;
  serviceName?: string;
  /** 0 = Sunday … 6 = Saturday, sorted. */
  weekdays: number[];
  /** "HH:MM" in India time. */
  visitTime: string;
  startDate: string;
  endDate?: string;
  pricePerVisit?: number;
  notes?: string;
  status: VisitPlanStatus;
  responseNote?: string;
  pausedBy?: VisitPlanSide;
  cancelledBy?: VisitPlanSide;
  createdAtISO: string;
}

export interface VisitPlanSettings {
  enabled: boolean;
  note?: string;
}

export interface VisitPlanRequestInput {
  targetType: VisitTargetType;
  targetId: string;
  weekdays: number[];
  visitTime: string;
  startDate: string;
  endDate?: string;
  serviceId?: string;
  notes?: string;
}

export const OPEN_VISIT_PLAN_STATUSES: VisitPlanStatus[] = ["PENDING", "ACTIVE", "PAUSED"];

// Server error codes → the message a person reads. Codes the server raises in the RPCs above.
const ERROR_TEXT: Record<string, string> = {
  UNAUTHENTICATED: "Please sign in again.",
  TARGET_NOT_FOUND: "This listing is no longer available.",
  TARGET_UNAVAILABLE: "This listing is not taking bookings right now.",
  OWN_LISTING: "You can't book regular visits with your own listing.",
  REGULAR_VISITS_OFF: "This seller doesn't take regular visits right now.",
  NOT_ALLOWED: "You can't change this plan.",
  INVALID_DAYS: "Choose at least one day.",
  INVALID_TIME: "Choose a time for the visits.",
  INVALID_START_DATE: "Choose a start date within the next 60 days.",
  INVALID_END_DATE: "The end date must be after the start date and within a year.",
  ITEM_NOT_FOUND: "That service is no longer offered.",
  TOO_MANY_PLANS: "You already have 10 regular-visit plans. End one before asking for another.",
  PLAN_EXISTS: "You already have a plan with this seller. Change that plan instead.",
  PROFILE_NOT_FOUND: "Finish setting up your profile first.",
  PLAN_NOT_FOUND: "This plan no longer exists.",
  INVALID_TRANSITION: "This plan has already changed. Refresh to see its latest state.",
  INVALID_PRICE: "Enter a price between ₹0 and ₹10,00,000.",
  PLAN_ENDED: "This plan's end date has passed.",
};

export function visitPlanErrorText(err: unknown): string {
  const raw = errorMessage(err, "");
  const code = Object.keys(ERROR_TEXT).find((k) => raw === k || raw.startsWith(`${k}:`) || raw.includes(k));
  return code ? ERROR_TEXT[code] : errorMessage(err);
}

function fail(err: unknown): never {
  throw new Error(visitPlanErrorText(err));
}

const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "Every day", "Mon–Fri", "Mon–Sat" or "Mon, Wed, Fri" (Monday first), like the server's own label. */
export function weekdaysLabel(days: number[]): string {
  const set = [...new Set(days)].filter((d) => d >= 0 && d <= 6).sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  const has = (list: number[]) => list.every((d) => set.includes(d));
  if (set.length === 7) return "Every day";
  if (set.length === 5 && has([1, 2, 3, 4, 5])) return "Mon–Fri";
  if (set.length === 6 && has([1, 2, 3, 4, 5, 6])) return "Mon–Sat";
  return set.map((d) => DAY_SHORT[d]).join(", ");
}

/** "08:00" or "08:00:00" → "8:00 AM", the shape the booking screens use. */
export function visitTimeLabel(time: string): string {
  const [hRaw, mRaw = "0"] = time.split(":");
  const h = Number(hRaw);
  const m = Number(mRaw);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return time;
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function rowToVisitPlan(r: any): VisitPlan {
  return {
    id: r.id,
    targetType: r.target_type,
    targetId: r.target_id,
    targetOwnerUserId: r.target_owner_user_id,
    targetName: r.target_name ?? "",
    targetAvatar: r.target_avatar ?? undefined,
    customerUserId: r.customer_user_id,
    customerName: r.customer_name ?? "Customer",
    customerAvatar: r.customer_avatar ?? undefined,
    serviceId: r.service_id ?? undefined,
    serviceName: r.service_name ?? undefined,
    weekdays: Array.isArray(r.weekdays) ? r.weekdays.map(Number) : [],
    visitTime: String(r.visit_time ?? "").slice(0, 5),
    startDate: r.start_date,
    endDate: r.end_date ?? undefined,
    pricePerVisit: r.price_per_visit == null ? undefined : Number(r.price_per_visit),
    notes: r.notes ?? undefined,
    status: r.status,
    responseNote: r.response_note ?? undefined,
    pausedBy: r.paused_by ?? undefined,
    cancelledBy: r.cancelled_by ?? undefined,
    createdAtISO: r.created_at,
  };
}

function one(data: unknown): VisitPlan {
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error(ERROR_TEXT.PLAN_NOT_FOUND);
  return rowToVisitPlan(row);
}

export const visitPlanService = {
  /** Whether a seller offers regular visits. Missing row = off. */
  async getSettings(targetType: VisitTargetType, targetId: string): Promise<VisitPlanSettings> {
    const { data, error } = await getSupabase()
      .from("visit_plan_settings")
      .select("enabled, note")
      .eq("target_type", targetType)
      .eq("target_id", targetId)
      .maybeSingle();
    if (error) fail(error);
    return { enabled: Boolean(data?.enabled), note: data?.note ?? undefined };
  },

  async saveSettings(targetType: VisitTargetType, targetId: string, enabled: boolean, note?: string): Promise<VisitPlanSettings> {
    const { data, error } = await getSupabase().rpc("visit_plan_settings_save", {
      p_target_type: targetType,
      p_target_id: targetId,
      p_enabled: enabled,
      p_note: note?.trim() || undefined,
    });
    if (error) fail(error);
    return { enabled: Boolean(data?.enabled), note: data?.note ?? undefined };
  },

  /** The signed-in customer's plans, newest first. */
  async listForCustomer(): Promise<VisitPlan[]> {
    const uid = await currentUserId();
    if (!uid) return [];
    const { data, error } = await getSupabase()
      .from("visit_plans")
      .select("*")
      .eq("customer_user_id", uid)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) fail(error);
    return (data ?? []).map(rowToVisitPlan);
  },

  /** A seller's plans (owner or staff with booking access), newest first. */
  async listForTarget(targetType: VisitTargetType, targetId: string): Promise<VisitPlan[]> {
    const { data, error } = await getSupabase()
      .from("visit_plans")
      .select("*")
      .eq("target_type", targetType)
      .eq("target_id", targetId)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) fail(error);
    return (data ?? []).map(rowToVisitPlan);
  },

  async request(input: VisitPlanRequestInput): Promise<VisitPlan> {
    const { data, error } = await getSupabase().rpc("visit_plan_request", {
      p_target_type: input.targetType,
      p_target_id: input.targetId,
      p_weekdays: input.weekdays,
      p_visit_time: input.visitTime,
      p_start_date: input.startDate,
      p_end_date: input.endDate || undefined,
      p_service_id: input.serviceId || undefined,
      p_notes: input.notes?.trim() || undefined,
    });
    if (error) fail(error);
    return one(data);
  },

  async respond(planId: string, accept: boolean, pricePerVisit?: number, note?: string): Promise<VisitPlan> {
    const { data, error } = await getSupabase().rpc("visit_plan_respond", {
      p_plan_id: planId,
      p_accept: accept,
      p_price_per_visit: pricePerVisit,
      p_note: note?.trim() || undefined,
    });
    if (error) fail(error);
    return one(data);
  },

  async setStatus(planId: string, action: VisitPlanAction, note?: string): Promise<VisitPlan> {
    const { data, error } = await getSupabase().rpc("visit_plan_set_status", {
      p_plan_id: planId,
      p_action: action,
      p_note: note?.trim() || undefined,
    });
    if (error) fail(error);
    return one(data);
  },

  async update(planId: string, input: { weekdays: number[]; visitTime: string; endDate?: string; notes?: string }): Promise<VisitPlan> {
    const { data, error } = await getSupabase().rpc("visit_plan_update", {
      p_plan_id: planId,
      p_weekdays: input.weekdays,
      p_visit_time: input.visitTime,
      p_end_date: input.endDate || undefined,
      p_notes: input.notes?.trim() || undefined,
    });
    if (error) fail(error);
    return one(data);
  },
};
