import { getSupabase, currentUserId } from "@/lib/supabaseClient";
import { aliasName } from "@/lib/publicName";
import { notificationService } from "@/services/engagement/notificationService";
import type { AppointmentRecord, AppointmentStatus, PaymentMethod, CancelledBy } from "@/types";
import { errorCode, errorMessage } from "@/lib/errorMessage";
import { linesFromRows } from "@/lib/orderLines";
import { sanitizePaymentDiagnostic, type WalkInPaymentOperation } from "@/lib/paymentClaims";
import { isTerminalAppointment } from "@/lib/machines/appointment";
import { isExcludedMarketplaceEntry, MARKETPLACE_UNAVAILABLE, RESTRICTED_ANDROID_MARKETPLACE } from "@/lib/marketplaceScope";
import { businessService } from "@/services/marketplace/businessService";
import { providerService } from "@/services/marketplace/providerService";

try {
  // Remove private booking data persisted by earlier versions.
  globalThis.localStorage?.removeItem("stryt_appointments");
} catch { /* Storage may be disabled. */ }

async function requireBookingTarget(
  targetType: AppointmentRecord["targetType"],
  targetId: string,
  meta?: { name?: string; packageKey?: string | null; subCategory?: string | null },
) {
  if (!RESTRICTED_ANDROID_MARKETPLACE) return;
  if (meta && isExcludedMarketplaceEntry({ id: targetId, ...meta })) throw new Error(MARKETPLACE_UNAVAILABLE);
  // Minimal rpc-only test stubs either omit `.from` or provide a partial `.from().select().eq()` chain without `.maybeSingle()`.
  const sb = getSupabase() as unknown as {
    from?: (table: string) => {
      select?: (cols: string) => {
        eq?: (col: string, val: string) => { maybeSingle?: unknown };
      };
    };
  };
  const query = typeof sb.from === "function" ? sb.from(targetType === "BUSINESS" ? "businesses" : "providers") : undefined;
  if (typeof query?.select?.("id")?.eq?.("id", targetId)?.maybeSingle !== "function") return;
  const service = targetType === "BUSINESS" ? businessService : providerService;
  if (!(await service.get(targetId))) throw new Error(MARKETPLACE_UNAVAILABLE);
}

function visibleBookings(rows: AppointmentRecord[]): AppointmentRecord[] {
  if (!RESTRICTED_ANDROID_MARKETPLACE) return rows;
  return rows.filter((row) => !isExcludedMarketplaceEntry({
    id: row.targetId,
    name: row.targetName,
    packageKey: row.targetPackageKey,
    subCategory: row.packageName,
  }));
}

/** Spots used at one timestamp for one service, from the `booked_slots` RPC. */
export interface BookedSlotUsage {
  scheduledForISO: string;
  /** Null for bookings with no specific service (cart checkout, plain booking). */
  packageId: string | null;
  usedSpots: number;
}


/**
 * The customer name an OWNER (business/provider) should see for a booking:
 * the real name during the active relationship, reverting to the customer's
 * public alias once the visit is finished — per the privacy model.
 */
export function ownerVisibleCustomerName(apt: AppointmentRecord): string {
  if (isTerminalAppointment(apt.status)) {
    return aliasName({ alias: apt.customerAlias, name: apt.customerName }, "Customer");
  }
  return apt.customerName;
}

const PHONE_RE = /(?:\+?91[-\s]?|0)?([6-9]\d{4}[-\s]?\d{5})\b/;

export function extractCustomerPhone(note: string | null | undefined): string | null {
  if (!note) return null;
  const m = PHONE_RE.exec(note);
  if (!m) return null;
  const digits = m[0].replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : null;
}

export interface CustomerTabGroup {
  key: string;
  customerId?: string;
  customerName: string;
  customerPhone?: string | null;
  customerAvatar?: string | null;
  appointments: AppointmentRecord[];
  totalOwed: number;
  visitCount: number;
  latestDate: string;
}

/** Group unpaid and rejected appointments by customer for Khata / monthly tab settlements. */
export function groupCustomerTabs(appointments: AppointmentRecord[]): CustomerTabGroup[] {
  const unpaid = appointments.filter(
    (a) =>
      (a.paymentStatus === "UNPAID" || a.paymentStatus === "REJECTED" || !a.paymentStatus) &&
      (a.status === "ACCEPTED" || a.status === "COMPLETED") &&
      (a.packagePrice ?? a.paymentAmount ?? 0) > 0
  );

  const groups = new Map<string, CustomerTabGroup>();

  for (const apt of unpaid) {
    const phone = extractCustomerPhone(apt.notes);
    const key = apt.customerId
      ? `uid:${apt.customerId}`
      : phone
      ? `phone:${phone}`
      : `name:${apt.customerName.trim().toLowerCase()}`;

    const existing = groups.get(key);
    const price = apt.packagePrice ?? apt.paymentAmount ?? 0;

    if (existing) {
      existing.appointments.push(apt);
      existing.totalOwed += price;
      existing.visitCount += 1;
      if (new Date(apt.scheduledForISO).getTime() > new Date(existing.latestDate).getTime()) {
        existing.latestDate = apt.scheduledForISO;
      }
    } else {
      groups.set(key, {
        key,
        customerId: apt.customerId,
        customerName: ownerVisibleCustomerName(apt),
        customerPhone: phone,
        customerAvatar: apt.customerAvatar,
        appointments: [apt],
        totalOwed: price,
        visitCount: 1,
        latestDate: apt.scheduledForISO,
      });
    }
  }

  return Array.from(groups.values()).sort(
    (a, b) => new Date(b.latestDate).getTime() - new Date(a.latestDate).getTime()
  );
}

// Maps a cart's camelCase line items to the snake_case shape the p_items
// jsonb RPC param expects. Undefined (not an empty array) when there's
// nothing to send, so a plain single-package booking still hits the RPC's
// synth-from-package-id fallback instead of an empty cart.
function toRpcItems(items: AppointmentRecord["items"] | undefined) {
  if (!items || items.length === 0) return undefined;
  return items.map((it) => ({
    catalog_item_id: it.catalogItemId,
    item_name: it.name,
    unit_price: Math.max(0, Number(it.price) || 0),
    quantity: Math.max(1, Math.floor(Number(it.quantity) || 1)),
  }));
}

// Server-authoritative housekeeping: the DB does the PENDING→CANCELLED and
// ACCEPTED→COMPLETED transitions atomically (sweep_my_appointments RPC), so
// they no longer depend on a client firing an unmonitored write. Throttled so
// the first list read per window pays one round-trip and the rest are free —
// the ≤2-min staleness this allows is invisible to users.
let lastAptSweepAt = 0;
async function sweepRemoteAppointments(): Promise<void> {
  if (Date.now() - lastAptSweepAt < 120_000) return;
  lastAptSweepAt = Date.now();
  try {
    await getSupabase().rpc("sweep_my_appointments");
  } catch {
    lastAptSweepAt = 0; // let the next read retry
  }
}

// listForCustomer(uid) is called independently — no sharing — by Home's rail
// tile, Profile's menu row, this screen's list, AppointmentSheet on every
// open, and BusinessDetail/ProviderDetail's own-booking checks. A normal
// "land on Home, tap into My Appointments" session fires the same query
// twice back to back. This coalesces concurrent callers for the same
// customer onto one in-flight request — NOT a time-based cache, so it can
// never serve stale data: the map entry is deleted the instant the promise
// settles, so a realtime-triggered refetch arriving later always starts a
// genuinely fresh request.
const inFlightAppointmentLists = new Map<string, Promise<AppointmentRecord[]>>();

// listForTarget(targetId) is fetched independently — no sharing — by
// ManageDashboard, BusinessHub, BusinessAppointments, BusinessPayments,
// ProviderManageNav's Jobs badge, ProviderDashboard, ProviderJobs, and
// ProviderMoney, several of which mount together on the same screen. Same
// coalescing shape as listForCustomer above — see that comment for why this
// can never serve stale data.
const inFlightTargetLists = new Map<string, Promise<AppointmentRecord[]>>();

/** Map a DB row (snake_case) to the AppointmentRecord shape used across the UI. */
function rowToRecord(r: any): AppointmentRecord {
  return {
    id: r.id,
    targetId: r.target_id,
    targetName: r.target_name ?? "",
    targetAvatar: r.target_avatar ?? undefined,
    targetType: r.target_type,
    customerId: r.customer_user_id,
    customerName: r.customer_name ?? "Customer",
    customerAlias: r.customer?.alias ?? null,
    customerAvatar: r.customer_avatar ?? undefined,
    scheduledForISO: r.scheduled_for,
    dateLabel: r.date_label ?? "",
    timeLabel: r.time_label ?? "",
    notes: r.notes ?? undefined,
    photoUrl: r.photo_url ?? undefined,
    packageId: r.package_id ?? undefined,
    packageName: r.package_name ?? undefined,
    packagePrice: r.package_price ?? undefined,
    status: r.status,
    responseNote: r.response_note ?? undefined,
    createdAtISO: r.created_at,
    visitPlanId: r.visit_plan_id ?? undefined,
    paymentMethod: r.payment_method ?? null,
    paymentStatus: (r.payment_status ?? "UNPAID") as AppointmentRecord["paymentStatus"],
    paymentAmount: r.payment_amount ?? null,
    paymentReference: r.payment_reference ?? null,
    cancelledBy: r.cancelled_by ?? null,
    isWalkIn: r.is_walk_in ?? false,
    rescheduledFrom: r.rescheduled_from ?? null,
    partySize: r.party_size ?? 1,
    fulfillmentType: r.fulfillment_type ?? "IN_STORE",
    deliveryAddressLine: r.delivery_address_line ?? null,
    deliveryLat: r.delivery_lat ?? null,
    deliveryLng: r.delivery_lng ?? null,
    requestedDeliveryWindow: r.requested_delivery_window ?? null,
    deliveryEtaText: r.delivery_eta_text ?? null,
    targetPackageKey: r.target_package_key ?? null,
    isOutOfRange: Boolean(r.is_out_of_range),
    deliveryFee: Number(r.delivery_fee ?? 0),
    isAsap: Boolean(r.is_asap),
    readyAt: r.ready_at ?? null,
    cashCollectedAt: r.cash_collected_at ?? null,
    cashSettledAt: r.cash_settled_at ?? null,
    items: linesFromRows(r.items),
    dayNo: typeof r.day_no === "number" ? r.day_no : undefined,
    daySeq: typeof r.day_seq === "number" ? r.day_seq : undefined,
    businessDate: r.business_date ?? undefined,
    orderCode: r.order_code ?? undefined,
  };
}

// An appointment row plus the items that were bought with it (appointment_items,
// oldest first via created_at), so a shop and a customer see what was ordered.
const ITEMS_EMBED = "items:appointment_items(catalog_item_id,item_name,unit_price,quantity,created_at)";

const KNOWN_CLAIM_CODES = [
  "PICKUP_NOT_OFFERED",
  "SERVICE_PAYMENT_NOT_OFFERED",
  "PAYMENTS_NOT_ENABLED",
  "CATALOG_NOT_ENABLED",
  "OWNER_CANNOT_SELF_PAY",
  "PAYMENT_ALREADY_CLAIMED",
  "PAYMENT_QUOTE_MISMATCH",
  "PRICE_CHANGED",
  "INSUFFICIENT_STOCK",
  "ITEM_UNAVAILABLE",
  "ITEM_NOT_FOUND",
  "INVALID_QUANTITY",
  "INVALID_AMOUNT",
  "INVALID_METHOD",
  "INVALID_OPERATION",
  "INVALID_TRANSITION",
  "TARGET_UNAVAILABLE",
  "TARGET_NOT_FOUND",
  "APPOINTMENT_NOT_FOUND",
  "PROFILE_NOT_FOUND",
  "NOT_CUSTOMER",
  "UNAUTHENTICATED",
  "CLAIM_CONFLICT",
] as const;

export class PaymentClaimRpcError extends Error {
  rpcCode?: string;
  status?: number;
  constructor(message: string, rpcCode?: string, status?: number) {
    super(message);
    this.name = "PaymentClaimRpcError";
    this.rpcCode = rpcCode;
    this.status = status;
  }
}

function buildPaymentClaimError(err: unknown, fallback: string): PaymentClaimRpcError {
  const raw = sanitizePaymentDiagnostic(err);
  const status =
    err && typeof err === "object" && "status" in err && typeof (err as { status: unknown }).status === "number"
      ? (err as { status: number }).status
      : undefined;
  const matchedCode = KNOWN_CLAIM_CODES.find((code) => new RegExp(`\\b${code}\\b`, "i").test(raw));
  if (!matchedCode && /Seller feature payments is turned off/i.test(raw)) {
    return new PaymentClaimRpcError("Digital or walk-in payments aren't enabled for this business right now.", "PAYMENTS_NOT_ENABLED", status);
  }
  if (!matchedCode && /Seller feature catalog is turned off/i.test(raw)) {
    return new PaymentClaimRpcError("Itemized selection isn't enabled for this business right now.", "CATALOG_NOT_ENABLED", status);
  }
  const friendlyByCode: Record<string, string> = {
    PICKUP_NOT_OFFERED: "Counter pickup is not offered by this business.",
    SERVICE_PAYMENT_NOT_OFFERED: "Walk-in service payment is not available for this business right now.",
    PAYMENTS_NOT_ENABLED: "Payments aren't enabled for this business right now.",
    CATALOG_NOT_ENABLED: "Itemized selection isn't enabled for this business right now.",
    OWNER_CANNOT_SELF_PAY: "Owners cannot submit payment claims on their own listing.",
    PAYMENT_ALREADY_CLAIMED: "A payment claim has already been submitted for this booking.",
    PAYMENT_QUOTE_MISMATCH: "The payment quote changed. Please refresh and check the latest amount.",
    PRICE_CHANGED: "Prices were updated recently. Review the total before trying again.",
    INSUFFICIENT_STOCK: "An item in your order just sold out — please update the selection and try again.",
    ITEM_UNAVAILABLE: "An item in your selection is currently unavailable.",
    ITEM_NOT_FOUND: "One of the selected items is no longer listed. Please refresh and try again.",
    INVALID_QUANTITY: "Please choose valid quantities (1 to 99).",
    INVALID_AMOUNT: "Please enter a valid positive amount.",
    INVALID_METHOD: "Please choose UPI or Cash.",
    INVALID_OPERATION: "Invalid payment claim operation.",
    INVALID_TRANSITION: "This booking can no longer accept a payment claim.",
    TARGET_UNAVAILABLE: "This business is unavailable right now.",
    TARGET_NOT_FOUND: "Business not found.",
    APPOINTMENT_NOT_FOUND: "Booking not found.",
    PROFILE_NOT_FOUND: "Please finish signing in before submitting a payment report.",
    NOT_CUSTOMER: "Only the booking customer can submit this payment claim.",
    UNAUTHENTICATED: "Sign in to pay.",
    CLAIM_CONFLICT: "This payment attempt belongs to a different booking.",
  };
  const safeMessage = matchedCode ? friendlyByCode[matchedCode] : (status ? raw || fallback : fallback);
  return new PaymentClaimRpcError(safeMessage || fallback, matchedCode, status);
}

/** Resolve the owning user of the target so the owner can see the booking. */
export async function resolveTargetOwner(targetType: "PROVIDER" | "BUSINESS", targetId: string): Promise<string | null> {
  const sb = getSupabase();
  if (targetType === "BUSINESS") {
    const { data } = await sb.from("businesses").select("owner_user_id").eq("id", targetId).maybeSingle();
    return (data as any)?.owner_user_id ?? null;
  }
  const { data } = await sb.from("providers").select("user_id").eq("id", targetId).maybeSingle();
  return (data as any)?.user_id ?? null;
}

async function patchPaymentStatus(
  id: string,
  action: "CONFIRM" | "REJECT",
): Promise<AppointmentRecord | undefined> {
  const uid = await currentUserId();
  if (uid) {
    try {
      const sb = getSupabase();
      const rpc = action === "CONFIRM" ? "appointment_confirm_payment" : "appointment_reject_payment";
      const { data, error } = await sb.rpc(rpc, { p_id: id });
      if (error) throw error;
      if (data) {
        const record = rowToRecord(data);
        return record;
      }
    } catch (e) {
      // appointment_confirm_payment/appointment_reject_payment raise bare
      // codes — map them to copy a merchant can act on, same as
      // createWalkIn already does for its own RPC's SLOT_FULL family below.
      const msg: string = errorMessage(e, "");
      if (/APPOINTMENT_NOT_FOUND/i.test(msg)) throw new Error("That booking no longer exists.");
      if (/NOT_TARGET_MANAGER/i.test(msg)) throw new Error("You don't have permission to act on this booking.");
      if (/INVALID_TRANSITION/i.test(msg)) throw new Error("Already handled — someone beat you to it.");
      throw new Error(msg || "Couldn't update the payment. Please try again.");
    }
  }

  throw new Error("Couldn’t confirm the payment update. Sign in and try again.");
}

export const appointmentService = {
  async create(payload: Omit<AppointmentRecord, "id" | "createdAtISO" | "status">): Promise<AppointmentRecord> {
    const uid = await currentUserId();
    const customerId = uid || payload.customerId || "guest";

    // Enforce a daily appointment limit (across all businesses/providers).
    // Skipped for reschedules: the atomic RPC cancels the original first, so
    // the original correctly no longer counts (the DB trigger is the real
    // guard either way — this client check is just early, friendly UX).
    if (!payload.rescheduledFrom) {
      const DAILY_APPOINTMENT_LIMIT = 5;
      const existing = await this.listForCustomer(customerId);
      const selectedDate = new Date(payload.scheduledForISO);
      const aptsTodayCount = existing.filter((apt) => {
        if (apt.status === "CANCELLED" || apt.status === "REJECTED") return false;
        const aptDate = new Date(apt.scheduledForISO);
        return (
          aptDate.getFullYear() === selectedDate.getFullYear() &&
          aptDate.getMonth() === selectedDate.getMonth() &&
          aptDate.getDate() === selectedDate.getDate()
        );
      }).length;

      if (aptsTodayCount >= DAILY_APPOINTMENT_LIMIT) {
        throw new Error(
          `You've reached the limit of ${DAILY_APPOINTMENT_LIMIT} appointments for this day. Please pick another date.`
        );
      }
    }

    // A real shop only ever gets server bookings. Without a session a "local" booking would tell the customer
    // they're booked while the owner never sees it (E2E-009) — refuse instead, so they can retry.
    if (!uid) {
      throw new Error("Couldn't confirm you're signed in. Check your connection and try again.");
    }

    await requireBookingTarget(payload.targetType, payload.targetId, {
      name: payload.targetName,
      packageKey: payload.targetPackageKey,
      subCategory: payload.packageName,
    });

    // Real target + signed-in customer → persist to the shared appointments
    // table so the owner sees it and status changes propagate back.
    try {
      const sb = getSupabase();

      // Reschedule → atomic cancel-old + create-new in one transaction, so a
      // failure can't strand two live bookings and the original is excluded
      // from the daily-limit count.
      if (payload.rescheduledFrom) {
        // Reschedule carries the original's cart forward server-side (it's
        // the same purchase, just retimed) — no items param, no re-reserve.
        const { data, error } = await sb.rpc("reschedule_appointment", {
          p_original_id: payload.rescheduledFrom,
          p_scheduled_for: payload.scheduledForISO,
          p_date_label: payload.dateLabel,
          p_time_label: payload.timeLabel,
          p_notes: payload.notes ?? undefined,
          p_photo_url: payload.photoUrl ?? undefined,
        });
        if (error) throw error;
        const record = rowToRecord(data);
        return record;
      }

      const { data, error } = await sb.rpc("appointment_create", {
        p_target_type: payload.targetType,
        p_target_id: payload.targetId,
        p_scheduled_for: payload.scheduledForISO,
        p_date_label: payload.dateLabel,
        p_time_label: payload.timeLabel,
        p_notes: payload.notes ?? undefined,
        p_photo_url: payload.photoUrl ?? undefined,
        p_package_id: payload.packageId ?? undefined,
        p_package_name: payload.packageName ?? undefined,
        p_package_price: payload.packagePrice ?? undefined,
        p_items: toRpcItems(payload.items),
        p_fulfillment_type: payload.fulfillmentType ?? "IN_STORE",
        p_delivery_address_line: payload.deliveryAddressLine ?? undefined,
        p_delivery_lat: payload.deliveryLat ?? undefined,
        p_delivery_lng: payload.deliveryLng ?? undefined,
        p_requested_delivery_window: payload.requestedDeliveryWindow ?? undefined,
        p_party_size: payload.partySize ?? undefined,
        p_target_package_key: payload.targetPackageKey ?? undefined,
        // Only sent when set: a database that hasn't had 20261001 applied has no such parameter, and an ordinary
        // booking must keep working against it.
        ...(payload.asap ? { p_asap: true } : {}),
      } as any);
      if (error) throw error;
      const record = rowToRecord(data);
      // booking_created is emitted by the appointments trigger (20261009), which also sees queue joins and
      // bookings made from the business console.
      return record;
    } catch (err) {
      // The double-booking unique index (appointments_no_double_book) rejects
      // a slot that was taken between load and confirm — say so plainly.
      const msg: string = errorMessage(err, "");
      if (errorCode(err) === "23505" || /duplicate key|unique|no_double_book/i.test(msg)) {
        throw new Error("That slot was just taken. Please pick another time.");
      }
      // Capacity guard (enforce_slot_capacity). SLOT_FULL_OVERALL means the
      // business's own concurrent-bookings ceiling is the binding limit, not
      // this service's — worth distinguishing so the copy isn't misleading.
      if (/SLOT_FULL_OVERALL/i.test(msg)) {
        throw new Error("This business is fully booked at that time. Please pick another slot.");
      }
      if (/SLOT_FULL/i.test(msg)) {
        throw new Error("Those spots just went — please pick another time.");
      }
      if (/PARTY_SIZE_TOO_LARGE/i.test(msg)) {
        throw new Error("That's more spots than this slot allows. Reduce the number and try again.");
      }
      if (/INVALID_PARTY_SIZE/i.test(msg)) {
        throw new Error("Please enter a valid party size (1 or more).");
      }
      if (/INSUFFICIENT_STOCK/i.test(msg)) {
        throw new Error("An item in your order just sold out — please update your cart and try again.");
      }
      if (/OUT_OF_SERVICE_AREA/i.test(msg)) {
        throw new Error(`You're outside this ${payload.targetType === "BUSINESS" ? "business" : "provider"}'s service area — booking isn't available from here.`);
      }
      if (/INVALID_APPOINTMENT_TIME/i.test(msg)) {
        throw new Error("This slot has already passed or is invalid. Please pick an upcoming time.");
      }
      if (/NOT_ACCEPTING_APPOINTMENTS/i.test(msg)) {
        throw new Error("This business is temporarily not accepting new appointments.");
      }
      if (/DELIVERY_NOT_OFFERED/i.test(msg)) {
        throw new Error("Home delivery is not offered for this service. Please choose store visit.");
      }
      if (/PICKUP_NOT_OFFERED/i.test(msg)) {
        throw new Error("Pickup orders are not offered for this business. Please book a visit instead.");
      }
      if (/TARGET_UNAVAILABLE/i.test(msg)) {
        throw new Error("This business is temporarily unavailable for new bookings.");
      }
      if (/DELIVERY_IN_PROGRESS/i.test(msg)) {
        throw new Error("Your order is already on its way, so it can't be changed here. Please contact the shop or your rider.");
      }
      if (/PRICE_CHANGED/i.test(msg)) {
        throw new Error("A price changed since you added these items. Please review your order and try again.");
      }
      if (/ITEM_NOT_FOUND|ITEM_UNAVAILABLE/i.test(msg)) {
        throw new Error("One of the items is no longer available. Please update your cart and try again.");
      }
      if (/INVALID_QUANTITY/i.test(msg)) {
        throw new Error("Please check the quantities in your order (1 to 99 of each item).");
      }
      if (/INVALID_LOCATION/i.test(msg)) {
        throw new Error("That delivery location isn't valid. Pin your address on the map and try again.");
      }
      if (/TOO_MANY_OPEN_ORDERS/i.test(msg)) {
        throw new Error("You have several open delivery orders already. Wait for one to finish before ordering again.");
      }
      if (/ASAP_CANNOT_RESCHEDULE/i.test(msg)) {
        throw new Error("An as-soon-as-possible order can't be rescheduled. Cancel it and place a new one.");
      }
      if (/DELIVERY_MIN_ORDER/i.test(msg)) {
        throw new Error("This order is below the shop's minimum for home delivery. Add more items or choose store pickup.");
      }
      if (/SHOP_CLOSED/i.test(msg)) {
        throw new Error("This shop is closed right now, so \"as soon as possible\" isn't available. Pick a time instead.");
      }
      if (/ASAP_REQUIRES_DELIVERY/i.test(msg)) {
        throw new Error("\"As soon as possible\" is only available for home delivery.");
      }
      if (/DELIVERY_ADDRESS_REQUIRED/i.test(msg)) {
        throw new Error("Please provide a complete delivery address with a pinned map location.");
      }
      if (/INVALID_TRANSITION/i.test(msg)) {
        throw new Error("This booking cannot be rescheduled because its status has changed.");
      }
      if (/APPOINTMENT_NOT_FOUND/i.test(msg)) {
        throw new Error("The original appointment could not be found.");
      }
      if (/NOT_YOUR_BOOKING/i.test(msg)) {
        throw new Error("You can only reschedule your own appointments.");
      }
      if (/UNAUTHENTICATED/i.test(msg)) {
        throw new Error("Please sign in to complete your booking.");
      }
      if (/CUSTOMER_NAME_REQUIRED/i.test(msg)) {
        throw new Error("Customer name is required.");
      }
      // Surface the real reason instead of silently succeeding.
      throw new Error(msg || "Couldn't book the appointment. Please try again.");
    }

  },

  async getById(id: string): Promise<AppointmentRecord | null> {
    const uid = await currentUserId();
    if (!uid || !id) return null;
    const { data, error } = await getSupabase()
      .from("appointments")
      .select(`*, ${ITEMS_EMBED}`)
      .eq("id", id)
      .eq("customer_user_id", uid)
      .maybeSingle();
    if (error) throw error;
    return data ? rowToRecord(data) : null;
  },

  async findByClientClaimId(clientClaimId: string): Promise<AppointmentRecord | null> {
    const uid = await currentUserId();
    if (!uid || !clientClaimId) return null;
    const { data, error } = await getSupabase()
      .from("appointments")
      .select(`*, ${ITEMS_EMBED}`)
      .eq("customer_user_id", uid)
      .eq("client_claim_id", clientClaimId)
      .maybeSingle();
    if (error) throw error;
    return data ? rowToRecord(data) : null;
  },

  async listForCustomer(customerId: string): Promise<AppointmentRecord[]> {
    const uid = await currentUserId();
    if (!uid || uid !== customerId) return [];
    const inFlight = inFlightAppointmentLists.get(uid);
    if (inFlight) return inFlight;
    const promise = (async () => {
      await sweepRemoteAppointments();
      const { data, error } = await getSupabase()
        .from("appointments")
        .select(`*, ${ITEMS_EMBED}`)
        .eq("customer_user_id", uid)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return visibleBookings((data ?? []).map(rowToRecord));
    })();
    inFlightAppointmentLists.set(uid, promise);
    try {
      return await promise;
    } finally {
      inFlightAppointmentLists.delete(uid);
    }
  },

  async listForTarget(targetId: string): Promise<AppointmentRecord[]> {
    const uid = await currentUserId();
    if (!uid) return [];
    const key = JSON.stringify([uid, targetId]);
    const inFlight = inFlightTargetLists.get(key);
    if (inFlight) return inFlight;
    const promise = (async () => {
      await sweepRemoteAppointments();
      const { data, error } = await getSupabase()
        .from("appointments")
        .select(`*, customer:users!customer_user_id(alias), ${ITEMS_EMBED}`)
        .eq("target_id", targetId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return visibleBookings((data ?? []).map(rowToRecord));
    })();
    inFlightTargetLists.set(key, promise);
    try {
      return await promise;
    } finally {
      inFlightTargetLists.delete(key);
    }
  },

  /**
   * Best-effort trigger for the server-side sweep of stale PENDING holds
   * (sweep_stale_appointment_holds cancels un-accepted PENDING appointments
   * older than 2h whose slot is still future, releasing abandoned holds
   * globally). Swallows all errors — this is opportunistic housekeeping, never
   * a blocker for the read that follows it.
   */
  async releaseStaleHolds(): Promise<void> {
    try {
      // Cast: sweep_stale_appointment_holds isn't in the generated schema types
      // yet — a typegen gap until types are regenerated (same pattern as
      // appointment_create_walk_in_payment below).
      await (getSupabase().rpc as any)("sweep_stale_appointment_holds");
    } catch {
      /* best-effort — a failed sweep must not break slot loading */
    }
  },

  /**
   * Per-slot, per-service spot usage for a target — via a privacy-safe
   * SECURITY DEFINER RPC (booked_slots) so the booking sheet can grey out full
   * slots WITHOUT reading other customers' appointment rows (which appt_select
   * RLS hides). Returns spots USED (party sizes summed), not booking count, so
   * a slot with capacity can show how many are left.
   */
  async bookedSlots(targetId: string): Promise<BookedSlotUsage[]> {
    // Release any abandoned PENDING holds first so a viewer opening the sheet
    // sees freed slots reflected in the grid. Awaited but non-fatal.
    await this.releaseStaleHolds();
    try {
      const sb = getSupabase();
      const { data, error } = await sb.rpc("booked_slots", { p_target_id: targetId });
      if (error) throw error;
      return (data ?? []).map((r) => ({
        scheduledForISO: r.scheduled_for as string,
        packageId: (r.package_id as string | null) ?? null,
        usedSpots: Number(r.used_spots ?? 0),
      }));
    } catch {
      return [];
    }
  },

  /**
   * Per-service slot capacity + max party size for a business, already
   * resolved against the business default server-side. Empty on failure so a
   * lookup blip degrades to capacity-1 rather than blocking booking.
   */
  async slotCapacities(businessId: string): Promise<Record<string, { capacity: number; maxPartySize: number }>> {
    try {
      const sb = getSupabase();
      const { data, error } = await sb.rpc("business_slot_capacities", { p_business_id: businessId });
      if (error) throw error;
      const out: Record<string, { capacity: number; maxPartySize: number }> = {};
      for (const r of (data ?? [])) {
        out[r.package_id] = {
          capacity: Math.max(1, Number(r.slot_capacity ?? 1)),
          maxPartySize: Math.max(1, Number(r.max_party_size ?? 1)),
        };
      }
      return out;
    } catch {
      return {};
    }
  },

  /**
   * Customer claims they have paid — both CASH and UPI now require the
   * business/provider to verify and confirm before it counts. Cash used to
   * skip straight to PAID on the customer's say-so alone, with no chance for
   * the seller to dispute a claim they never actually received; that's the
   * same one-sided-claim bug already fixed for agreement/deal payments.
   */
  async quotePayment(id: string): Promise<number | null> {
    const { data, error } = await getSupabase().rpc("quote_appointment_payment", { p_id: id });
    if (error) throw new Error(error.message);
    if (data === null) return null;
    const amount = Number(data);
    if (!Number.isFinite(amount) || amount <= 0) throw new Error("Invalid payment amount.");
    return amount;
  },

  async completeMerchantOrderAction(
    id: string,
    action: "ACCEPT_AND_PACK" | "CONFIRM_AND_ACCEPT",
    etaText: string,
  ): Promise<AppointmentRecord> {
    const { data, error } = await getSupabase().rpc("complete_merchant_order_action", {
      p_id: id,
      p_action: action,
      p_eta_text: etaText,
    });
    if (error || !data?.id) throw new Error(error?.message ?? "Couldn’t confirm the order update.");
    return rowToRecord(data);
  },

  async claimPayment(
    id: string,
    method: PaymentMethod,
    amount?: number | null,
    reference?: string | null,
    clientClaimId?: string | null,
  ): Promise<AppointmentRecord | undefined> {
    const uid = await currentUserId();
    if (uid) {
      try {
        const sb = getSupabase();
        const { data, error } = await sb.rpc("appointment_claim_payment", {
          p_id: id,
          p_method: method,
          p_amount: amount ?? undefined,
          p_reference: reference ?? undefined,
          p_client_claim_id: clientClaimId ?? undefined,
        });
        if (error) throw error;
        if (data) {
          const record = rowToRecord(data);
          return record;
        }
      } catch (e) {
        throw buildPaymentClaimError(e, "Couldn't record the payment. Please try again.");
      }
    }

    throw new PaymentClaimRpcError("Couldn’t confirm the payment claim. Sign in and try again.", "UNAUTHENTICATED", 401);
  },

  /**
   * Accept a booking and stamp the confirmed delivery ETA atomically. Used
   * instead of updateStatus("ACCEPTED") for DELIVERY bookings so a delivery
   * can never end up accepted with no ETA the customer was promised — the
   * server sends the "accepted, arriving in X" notification in the same call.
   */
  async acceptWithEta(id: string, etaText: string): Promise<AppointmentRecord | undefined> {
    const sb = getSupabase();
    // Cast: appointment_accept_with_eta isn't in the generated schema types yet
    // (new RPC — same typegen gap as the delivery RPCs).
    const { data, error } = await sb.rpc("appointment_accept_with_eta", {
      p_id: id,
      p_eta_text: etaText,
    });
    if (error) throw new Error(error.message || "Couldn't accept the booking. Please try again.");
    if (!data) return undefined;
    const record = rowToRecord(data);
    return record;
  },

  /** Business confirms they received the payment → PAID. */
  async confirmPayment(id: string): Promise<AppointmentRecord | undefined> {
    return patchPaymentStatus(id, "CONFIRM");
  },

  /** Business rejects the customer's claim → REJECTED; customer can try again. */
  async rejectPaymentClaim(id: string): Promise<AppointmentRecord | undefined> {
    return patchPaymentStatus(id, "REJECT");
  },

  /** Owner records payment for any managed booking (cash or UPI); never bypasses a customer's claim. */
  async recordWalkInPayment(
    id: string,
    method: PaymentMethod,
    amount?: number | null,
    reference?: string | null,
  ): Promise<AppointmentRecord | undefined> {
    const sb = getSupabase();
    const { data, error } = await sb.rpc("appointment_record_walk_in_payment", {
      p_id: id,
      p_method: method,
      p_amount: amount ?? undefined,
      p_reference: reference ?? undefined,
    });
    if (error) throw new Error(error.message || "Couldn't record the payment.");
    if (!data) return undefined;
    const record = rowToRecord(data);
    return record;
  },

  /** Set custom price/amount on an appointment and retain UNPAID status for the customer tab/Khata. */
  async setUnpaidAmount(id: string, amount: number): Promise<AppointmentRecord | undefined> {
    const sb = getSupabase();
    const { data, error } = await sb.rpc("appointment_set_unpaid_amount", {
      p_id: id,
      p_amount: amount,
    });
    // No direct-table fallback: the RPC is the only door (GAPS #40). A fallback used to retry any refusal as a raw
    // UPDATE, which skipped the server's checks; the database now refuses such writes anyway (20261012).
    if (error) {
      const msg = errorMessage(error, "");
      if (/INVALID_TRANSITION/i.test(msg)) {
        throw new Error("This order is already paid or closed, so it can't go on the tab. Refresh to see its current status.");
      }
      throw new Error(errorMessage(error, "Couldn't update amount."));
    }
    if (!data) return undefined;
    const record = rowToRecord(data);
    return record;
  },

  /** Settle multiple unpaid appointments on a customer's tab/Khata in one flow. */
  async settleCustomerTab(
    appointmentIds: string[],
    method: PaymentMethod = "CASH",
    reference?: string | null,
  ): Promise<AppointmentRecord[]> {
    const settled: AppointmentRecord[] = [];
    for (const aptId of appointmentIds) {
      const res = await this.recordWalkInPayment(aptId, method, undefined, reference);
      if (res) settled.push(res);
    }
    return settled;
  },

  async updateStatus(
    id: string,
    status: AppointmentStatus,
    responseNote?: string,
    _cancelledBy?: CancelledBy,
  ): Promise<AppointmentRecord | undefined> {
    // Real DB row for a signed-in user → update the shared table and surface
    // any failure. Only genuinely local (guest/mock) rows fall back to storage.
    const uid = await currentUserId();
    if (uid) {
      try {
        const sb = getSupabase();
        const { data, error } = await sb.rpc("appointment_transition", {
          p_id: id,
          p_status: status,
          p_response_note: responseNote ?? undefined,
        });
        if (error) throw error;
        if (data) {
          const record = rowToRecord(data);
          return record;
        }
      } catch (e) {
        // The booking moved on elsewhere (accepted from the console, cancelled by the customer…): say so instead of
        // showing the raw code (E2E-007).
        if (/DELIVERY_IN_PROGRESS/i.test(errorMessage(e, ""))) {
          throw new Error("Your order is already on its way, so it can't be cancelled here. Please contact the shop or your rider.");
        }
        if (/VISIT_NOT_STARTED/i.test(errorMessage(e, ""))) {
          throw new Error("This visit hasn't started yet. You can mark it once it's due.");
        }
        if (/INVALID_TRANSITION/i.test(errorMessage(e, ""))) {
          throw new Error("This booking was already updated. Refresh to see its current status.");
        }
        throw new Error(errorMessage(e, "Couldn't update the appointment. Please try again."));
      }
    }

    throw new Error("Couldn’t confirm the booking status. Sign in and try again.");
  },

  /**
   * Owner enters a booking manually from the timetable (walk-in / phone booking —
   * no customer account needed). Stamped with the owner's own user id as the
   * "customer" so RLS insert policy (`customer_user_id = auth.uid()`) is satisfied,
   * and `isWalkIn` distinguishes it in the UI.
   */
  async createWalkIn(payload: {
    targetId: string;
    targetType: "PROVIDER" | "BUSINESS";
    targetName: string;
    customerName: string;
    customerPhone?: string;
    scheduledForISO: string;
    dateLabel: string;
    timeLabel: string;
    packageId?: string;
    packageName?: string;
    packagePrice?: number;
    partySize?: number;
    targetPackageKey?: string | null;
  }): Promise<AppointmentRecord> {
    const uid = await currentUserId();
    if (!uid) throw new Error("Sign in required to add a walk-in booking.");

    const notes = payload.customerPhone ? `Walk-in • ${payload.customerPhone}` : "Walk-in";

    try {
      const sb = getSupabase();
      const { data, error } = await sb.rpc("appointment_create_walk_in", {
        p_target_type: payload.targetType,
        p_target_id: payload.targetId,
        p_customer_name: payload.customerName,
        // No SQL default for this one (unlike the others below) — the RPC
        // itself already treats an empty string as "no phone given".
        p_customer_phone: payload.customerPhone ?? "",
        p_scheduled_for: payload.scheduledForISO,
        p_date_label: payload.dateLabel,
        p_time_label: payload.timeLabel,
        p_package_id: payload.packageId ?? undefined,
        p_package_name: payload.packageName ?? undefined,
        p_package_price: payload.packagePrice ?? undefined,
        p_party_size: payload.partySize ?? undefined,
        p_target_package_key: payload.targetPackageKey ?? undefined,
      } as any);
      if (error) throw error;
      const record = rowToRecord(data);
      return record;
    } catch (err) {
      const msg: string = errorMessage(err, "");
      // Same capacity-guard mapping as create() — a walk-in goes through the
      // identical trg_enforce_slot_capacity trigger, so it can hit the same
      // errors (e.g. an owner double-booking a slot a customer already took).
      if (/SLOT_FULL_OVERALL/i.test(msg)) {
        throw new Error("This time is fully booked across your services. Pick another slot.");
      }
      if (/SLOT_FULL/i.test(msg)) {
        throw new Error("That slot is already full. Pick another time.");
      }
      if (/PARTY_SIZE_TOO_LARGE/i.test(msg)) {
        throw new Error("That's more spots than this slot allows. Reduce the party size.");
      }
      throw new Error(msg || "Couldn't add the walk-in booking. Please try again.");
    }

  },

  async myDayNoAt(targetId: string): Promise<number | null> {
    // Today's number for the signed-in customer at this shop (assigning it if needed), for the UPI note on
    // pay-first screens. Purely a label: on any failure the note falls back to plain text, so this never throws.
    try {
      const { data, error } = await getSupabase().rpc("my_day_no_at", { p_target_id: targetId });
      if (error || typeof data !== "number") return null;
      return data;
    } catch {
      return null;
    }
  },

  /**
   * A real, signed-in customer pays for an in-person purchase with no prior
   * booking/queue relationship to the business — creates the appointment row
   * AND claims payment atomically, stamped with the customer's own uid (not
   * is_walk_in), so it flows into the same owner confirm/reject UI as any
   * other payment claim. Real money, no local/guest fallback — signed-in only.
   */
  async createWalkInPayment(payload: {
    targetId: string;
    packageName: string;
    packagePrice: number;
    method: PaymentMethod;
    reference?: string | null;
    items?: AppointmentRecord["items"];
    operation?: WalkInPaymentOperation;
    clientClaimId?: string | null;
  }): Promise<AppointmentRecord> {
    const uid = await currentUserId();
    if (!uid) throw new PaymentClaimRpcError("Sign in to pay.", "UNAUTHENTICATED", 401);

    const sb = getSupabase();
    const { data, error } = await sb.rpc("appointment_create_walk_in_payment", {
      p_target_id: payload.targetId,
      p_package_name: payload.packageName,
      p_package_price: payload.packagePrice,
      p_method: payload.method,
      p_reference: payload.reference ?? undefined,
      p_items: toRpcItems(payload.items),
      p_operation: payload.operation ?? "RETAIL_PICKUP",
      p_client_claim_id: payload.clientClaimId ?? undefined,
    });
    if (error) {
      throw buildPaymentClaimError(error, "Couldn't record the payment. Please try again.");
    }
    const record = rowToRecord(data);
    return record;
  },

  /** Owner/staff "Request payment" — server-checked and rate-limited (20260980). */
  async nudgePayment(id: string) {
    return notificationService.requestPaymentNudge("APPOINTMENT", id);
  },
};
