import type { AppointmentRecord } from "@/types";
import { isAutoOrderNote } from "@/lib/orderLines";

const COMMERCE_ORDER_PACKAGES = new Set(["shop", "takeaway"]);

export type OrderClassificationFields = Pick<
  AppointmentRecord,
  "fulfillmentType" | "items" | "notes" | "packageId" | "targetPackageKey" | "readyAt"
>;

/**
 * True when an appointment carries real catalog-order line items rather than a
 * single-service slot booking whose 1-row `appointment_items` entry was only
 * synthesized server-side (`appointment_create`) for inventory tracking.
 */
export function hasOrderLineItems(
  a: Pick<AppointmentRecord, "items" | "notes" | "packageId" | "targetPackageKey" | "readyAt">,
): boolean {
  if (a.packageId === "walkin_service") return false;
  if (!a.items || a.items.length === 0) return false;
  if (a.packageId === "cart" || a.packageId === "walkin_cart") return true;
  if (a.items.length > 1) return true;
  if (isAutoOrderNote(a.notes, true)) return true;
  if (a.targetPackageKey && COMMERCE_ORDER_PACKAGES.has(a.targetPackageKey)) return true;
  if (a.readyAt) return true;
  if (a.packageId && a.items[0].catalogItemId === a.packageId) return false;
  return true;
}

/**
 * Distinguishes commerce fulfillment (grocery, food, pharmacy order with items/delivery)
 * from scheduled calendar/time-slot bookings (salon, doctor consultation, tutor).
 */
export function isOrderActivity(a: OrderClassificationFields): boolean {
  return a.fulfillmentType === "DELIVERY" || hasOrderLineItems(a);
}

/**
 * Whether an order still belongs in the "live" lists (the owner's Upcoming, the customer's Upcoming).
 *
 * A slot booking is live until its time passes. A home-delivery order is not a slot: it is live until a rider hands it over or
 * someone cancels it, however late it runs — the way every delivery platform treats an order. The server enforces the same rule
 * (sweep_my_appointments never completes or cancels an accepted delivery order by the clock); this keeps the lists in step with it.
 * A pending payment verification claim on a live record also stays in the active list until verified or rejected.
 */
export function isLiveOrder(
  a: Pick<AppointmentRecord, "status" | "fulfillmentType" | "scheduledForISO"> & Partial<Pick<AppointmentRecord, "paymentStatus">>,
  now: number = Date.now(),
): boolean {
  if (a.status !== "PENDING" && a.status !== "ACCEPTED") return false;
  if (a.fulfillmentType === "DELIVERY") return true;
  if (a.paymentStatus === "PENDING_CONFIRM") return true;
  return new Date(a.scheduledForISO).getTime() > now;
}

/** How long a delivered order stays on the customer's Upcoming list before it moves to Past. */
export const RECENTLY_DELIVERED_MS = 3 * 60 * 60 * 1000;

/**
 * A home-delivery order that was handed over in the last few hours. It stays on the customer's Upcoming list in its "Delivered" state —
 * the moment worth seeing, with the celebration and "Order again" — instead of vanishing the instant the rider taps done.
 */
export function isRecentlyDelivered(
  a: Pick<AppointmentRecord, "status" | "fulfillmentType" | "createdAtISO">,
  now: number = Date.now(),
): boolean {
  return a.fulfillmentType === "DELIVERY" && a.status === "COMPLETED" && now - new Date(a.createdAtISO).getTime() < RECENTLY_DELIVERED_MS;
}

/**
 * Builds the deep-link into My Deals → Store Orders → Active (for live orders)
 * or History (for completed/cancelled orders), targeting that exact order card.
 */
export function myDealsOrderUrl(
  apt: Pick<AppointmentRecord, "id" | "status" | "fulfillmentType" | "scheduledForISO">,
  now: number = Date.now(),
): string {
  const tab = isLiveOrder(apt, now) ? "active" : "completed";
  return `/agreements?section=orders&tab=${tab}&orderId=${encodeURIComponent(apt.id)}`;
}
