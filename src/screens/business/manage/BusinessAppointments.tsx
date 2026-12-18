import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { AppBar, EmptyState, SafeImg, PullToRefreshIndicator } from "@/components/common";
import { inr } from "@/lib/format";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useMessageUser } from "@/hooks/useMessageUser";
import { appointmentService, businessService, slotBlockService } from "@/services";
import { ownerVisibleCustomerName } from "@/services/engagement/appointmentService";
import { useQuery, useQueryWithRealtime } from "@/hooks/useApi";
import { ListSkeleton, ErrorView } from "@/components/states";
import { useApp } from "@/store";
import { useI18n } from "@/lib/i18n";
import { AccessibleSheet } from "@/components/ui/AccessibleSheet";
import {
  Calendar, Check, X as XIcon, Image as ImageIcon, CheckCircle2, AlertTriangle,
  Share2, IndianRupee, Ban, Package, MapPin, MessageCircle, Repeat,
} from "@/components/Icons";
import { haversineKm } from "@/lib/geocode";
import type { AppointmentRecord, BlockedSlot, CancelledBy, PaymentMethod } from "@/types";
import { dateKey, DEFAULT_WORKING_HOURS, parseTimeToMinutes } from "@/utils/availability";
import { copyText } from "@/lib/clipboard";
import { DayNumberBadge } from "@/components/DayNumberBadge";
import { matchesOrderQuery } from "@/lib/dayNumber";
import ManageNav from "./ManageNav";
import DateStrip from "@/components/appointments/DateStrip";
import DayTimetable from "@/components/appointments/DayTimetable";
import DayFullnessBar from "@/components/appointments/DayFullnessBar";
import BlockSlotModal from "@/components/appointments/BlockSlotModal";
import WalkInModal from "@/components/appointments/WalkInModal";
import { PhotoPreviewModal } from "@/components/appointments/PhotoPreviewModal";
import { CancelAttributionNote } from "@/components/appointments/CancelAttributionNote";
import { AppointmentNote } from "@/components/appointments/AppointmentNote";
import { OrderLines } from "@/components/OrderLines";
import { OrderPackLines } from "@/components/delivery/OrderPackLines";
import { OwnerOrderJourney } from "@/components/delivery/OwnerOrderJourney";
import { amountDue, isAutoOrderNote } from "@/lib/orderLines";
import { isOrderActivity } from "@/lib/orderLists";
import { RecordPaymentModal } from "@/components/appointments/RecordPaymentModal";
import { appointmentStatusBadge } from "@/lib/statusBadges";
import { haptics } from "@/lib/haptics";
import { hasSellerFeature } from "@/lib/sellerFeatures";
import { isLiveOrder } from "@/lib/orderLists";
import { visitOutcomeActions } from "@/lib/machines/appointment";
import DeliveryAssignControl from "@/components/delivery/DeliveryAssignControl";
import DeliveryOwnerPanels from "@/components/delivery/DeliveryOwnerPanels";
import { LiveBoardContent } from "@/components/delivery/LiveBoardContent";
import { deliveryService } from "@/services";
import { resolvePackage, resolveTradeCopy, BUSINESS_PACKAGES } from "@/lib/businessPackages";
import { useBusinessAccess } from "@/lib/businessAccess";
import { errorMessage } from "@/lib/errorMessage";

type ConsoleTab = "TODAY" | "UPCOMING" | "DELIVERIES" | "HISTORY" | "CANCELLED";

export default function BusinessAppointments() {
  const { id = "" } = useParams();
  const { user, showToast } = useApp();
  const { t, tf } = useI18n();
  const { isOwner, hasScope } = useBusinessAccess();
  const canSeeMoney = isOwner || hasScope("money");
  const messageUser = useMessageUser();
  const { data: b } = useQuery(() => businessService.get(id), [id], `business:${id}`);
  const bookingsOn = Boolean(b && hasSellerFeature(b, "bookings", b.bookingsEnabled !== false));
  const deliveryOn = Boolean(b && hasSellerFeature(b, "delivery", b.deliveryEnabled === true));
  const { data, loading, error, refetch } = useQueryWithRealtime<AppointmentRecord[]>(
    () => appointmentService.listForTarget(id),
    "appointments",
    [id],
    `target_id=eq.${id}`
  );
  // A new order arriving while the shop has this screen open deserves a nudge: a tick under the thumb and a line saying who it is from.
  const knownOrderIds = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!data) return;
    const fresh = knownOrderIds.current ? data.filter((a) => !knownOrderIds.current!.has(a.id) && a.status === "PENDING" && !a.isWalkIn) : [];
    knownOrderIds.current = new Set(data.map((a) => a.id));
    if (fresh.length > 0) {
      haptics.success();
      showToast(tf("own_new_order_toast", { name: ownerVisibleCustomerName(fresh[0]) }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);
  const { data: blockedData, refetch: refetchBlocked } = useQuery<BlockedSlot[]>(
    () => bookingsOn ? slotBlockService.list(id) : Promise.resolve([]),
    [id, bookingsOn]
  );
  const { containerRef, pullDistance, refreshing, threshold } = usePullToRefresh<HTMLDivElement>(async () => {
    refetch();
    refetchBlocked();
  });

  // ?tab=deliveries lands straight on the dispatch list (the dashboard's Delivery tile uses it);
  // ?view=live|dispatch|finished selects the sub-view inside Deliveries.
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const viewParam = searchParams.get("view");
  const [chosenTab, setTab] = useState<ConsoleTab>("UPCOMING");
  const tab = deliveryOn && tabParam === "deliveries" ? "DELIVERIES"
    : chosenTab === "TODAY" && !bookingsOn ? "UPCOMING" : chosenTab;
  function selectTab(next: ConsoleTab) {
    if (next !== "DELIVERIES") setTab(next);
    if (next === "DELIVERIES" || tabParam === "deliveries") {
      const params = new URLSearchParams(searchParams);
      if (next === "DELIVERIES") params.set("tab", "deliveries");
      else { params.delete("tab"); params.delete("view"); }
      setSearchParams(params, { replace: true });
    }
  }
  const [deliveryView, setDeliveryView] = useState<"dispatch" | "live" | "finished">(
    viewParam === "live" ? "live" : viewParam === "finished" ? "finished" : "dispatch"
  );
  const [liveCount, setLiveCount] = useState(0);
  useEffect(() => {
    if (viewParam === "live" || viewParam === "dispatch" || viewParam === "finished") {
      setDeliveryView(viewParam);
    }
  }, [viewParam]);
  const [selectedDate, setSelectedDate] = useState(new Date());
  // Counter lookup: a customer says "I'm #7" or reads out their order ID.
  const [orderQuery, setOrderQuery] = useState("");

  const [activeApt, setActiveApt] = useState<AppointmentRecord | null>(null);
  const [actionType, setActionType] = useState<"ACCEPT" | "REJECT" | "CANCEL" | null>(null);
  const [responseNote, setResponseNote] = useState("");
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);
  const [paymentAction, setPaymentAction] = useState<{ apt: AppointmentRecord; action: "CONFIRM" | "REJECT" } | null>(null);
  const [processingPayment, setProcessingPayment] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [blockModal, setBlockModal] = useState<{ date: Date; timeLabel: string | null } | null>(null);
  const [blockSubmitting, setBlockSubmitting] = useState(false);
  const [walkInModal, setWalkInModal] = useState<{ date: Date; timeLabel: string } | null>(null);
  const [walkInSubmitting, setWalkInSubmitting] = useState(false);
  const [noShowBusy, setNoShowBusy] = useState<string | null>(null);
  const [paymentModalApt, setPaymentModalApt] = useState<AppointmentRecord | null>(null);

  // Delivery: bulk-assign N eligible appointments to one agent in a single run.
  // ETA the owner confirms when accepting a DELIVERY booking (the business
  // half of the two-way ETA; the customer's requested window is on the row).
  const [deliveryEta, setDeliveryEta] = useState("");
  const [deliverySelectMode, setDeliverySelectMode] = useState(false);
  const [selectedForBatch, setSelectedForBatch] = useState<Set<string>>(new Set());
  const [batchAgentPicking, setBatchAgentPicking] = useState(false);
  const [batchAssigning, setBatchAssigning] = useState(false);
  const { data: deliveryTeam } = useQuery(
    () => (deliveryOn ? deliveryService.deliveryTeam(id) : Promise.resolve([])),
    [id, deliveryOn],
    `delivery:team:${id}`
  );

  // Orders accepted for delivery that no rider has yet — the dispatch board's "needs you" list. Degrades to empty on a
  // database without migration 20261001 so the existing list is unaffected.
  const { data: awaiting, refetch: refetchAwaiting } = useQuery(
    () => (deliveryOn ? deliveryService.awaitingDriver(id).catch(() => []) : Promise.resolve([])),
    [id, deliveryOn],
    `delivery:awaiting:${id}`
  );
  const awaitingIds = useMemo(() => new Set((awaiting ?? []).map((o) => o.appointmentId)), [awaiting]);
  const nav = useNavigate();
  const [packingId, setPackingId] = useState<string | null>(null);
  const [checkedPackingMap, setCheckedPackingMap] = useState<Record<string, Set<string>>>({});

  function togglePackingItem(aptId: string, itemId: string) {
    setCheckedPackingMap((prev) => {
      const current = new Set(prev[aptId] ?? []);
      if (current.has(itemId)) current.delete(itemId);
      else current.add(itemId);
      return { ...prev, [aptId]: current };
    });
  }

  async function markPacked(apt: AppointmentRecord) {
    if (packingId) return;
    setPackingId(apt.id);
    try {
      await deliveryService.markOrderReady(apt.id);
      showToast(t("dlv_marked_packed"));
      refetch();
      refetchAwaiting();
    } catch (e) {
      showToast(errorMessage(e, "Couldn't update — try again"));
    } finally {
      setPackingId(null);
    }
  }

  const appointments = useMemo(() => data ?? [], [data]);

  // One query for every delivery card's current delivery, not one per card (D8). Above the early returns: hooks can't be conditional.
  const deliveryOrderIds = useMemo(
    () => appointments.filter((a) => a.fulfillmentType === "DELIVERY" && (a.status === "ACCEPTED" || a.status === "COMPLETED")).map((a) => a.id),
    [appointments],
  );
  const { data: deliveryMap, refetch: refetchDeliveryMap } = useQuery(
    () =>
      deliveryOn && deliveryOrderIds.length > 0
        ? deliveryService.forAppointments(deliveryOrderIds)
        : Promise.resolve({} as Record<string, import("@/services/engagement/deliveryService").AppointmentDelivery>),
    [deliveryOrderIds.join(","), deliveryOn],
    `delivery:for-appointments:${id}`,
  );
  // Precomputed once per data change rather than re-filtering the full
  // appointments array on every card's render (renderAppointmentCard calls
  // both of these once per row, across every tab/list — O(n²) over a
  // season's booking history otherwise). Must sit above the `!id` early
  // return below — hooks can't run conditionally.
  const rejectedClaimsByCustomer = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of appointments) {
      if (a.paymentStatus === "REJECTED") m.set(a.customerId, (m.get(a.customerId) ?? 0) + 1);
    }
    return m;
  }, [appointments]);
  const noShowsByCustomer = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of appointments) {
      if (a.status === "NO_SHOW") m.set(a.customerId, (m.get(a.customerId) ?? 0) + 1);
    }
    return m;
  }, [appointments]);
  const blockedSlots = blockedData ?? [];
  // Same resolution the storefront and CatalogManager use, so the owner's
  // console calls a booking whatever the customer-facing page called it.
  const bizPackageKey = resolvePackage(b ?? {});
  const tradeCopy = resolveTradeCopy(b ?? {});
  const vocab = BUSINESS_PACKAGES[bizPackageKey].vocabulary;
  const apptsTitle = t(tradeCopy.appointmentsTitle);

  if (!id) {
    return (
      <div className="screen">
        <AppBar title={t("appointments")} />
        <ErrorView error={{ code: "BAD_REQUEST", message: "Missing target ID parameter." } as any} />
      </div>
    );
  }

  /** Straight-line distance shop → delivery address, or null if either end
   *  has no coords (bookings made before delivery addresses were captured). */
  function deliveryDistanceKm(apt: AppointmentRecord): number | null {
    if (!b?.lat || !b?.lng || apt.deliveryLat == null || apt.deliveryLng == null) return null;
    return haversineKm(b.lat, b.lng, apt.deliveryLat, apt.deliveryLng);
  }

  /** Mirrors the server's resolve_slot_capacity: a catalog item's own
   *  capacity, falling back to the business default. Used to show real
   *  fill-rate ("3/5 booked") on the owner's day timetable, which mixes every
   *  service together and so can't use one blanket capacity value the way
   *  the single-service customer booking sheet does. */
  function resolveSlotCapacity(packageId: string | null): number {
    const fallback = Math.max(1, b?.defaultSlotCapacity ?? 1);
    if (!packageId) return fallback;
    const item = (b?.catalog ?? []).find((c) => c.id === packageId);
    return Math.max(1, item?.slotCapacity ?? fallback);
  }

  async function handleUpdateStatus() {
    if (!activeApt || !actionType) return;
    setUpdatingStatus(true);
    try {
      const newStatus = actionType === "ACCEPT" ? "ACCEPTED" : actionType === "REJECT" ? "REJECTED" : "CANCELLED";
      const cancelledBy: CancelledBy | undefined = actionType === "CANCEL" ? "OWNER" : undefined;
      // Accepting a DELIVERY booking goes through a dedicated RPC so the
      // confirmed ETA is stamped in the same transaction as the status flip —
      // a delivery can't end up ACCEPTED with no ETA the customer was promised.
      if (actionType === "ACCEPT" && activeApt.fulfillmentType === "DELIVERY") {
        await appointmentService.acceptWithEta(activeApt.id, deliveryEta.trim());
      } else {
        await appointmentService.updateStatus(activeApt.id, newStatus, responseNote.trim() || undefined, cancelledBy);
      }
      if (actionType === "ACCEPT") haptics.success(); else haptics.warning();
      showToast(
        actionType === "ACCEPT" ? `${vocab.nounCap} accepted 📅`
        : actionType === "REJECT" ? `${vocab.nounCap} declined.`
        : `${vocab.nounCap} cancelled — customer has been notified.`
      );
      setActiveApt(null);
      setActionType(null);
      setResponseNote("");
      setDeliveryEta("");
      refetch();
    } catch (e) {
      const msg = errorMessage(e, "");
      if (/SLOT_FULL/i.test(msg) || /fully booked/i.test(msg)) {
        showToast(t("bapt_slot_taken"));
      } else {
        showToast(errorMessage(e, `Couldn't update ${vocab.noun}`));
      }
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function handlePaymentAction(apt: AppointmentRecord, action: "CONFIRM" | "REJECT") {
    setProcessingPayment(apt.id);
    try {
      if (action === "CONFIRM") {
        await appointmentService.confirmPayment(apt.id);
        haptics.success();
        showToast(t("notif_pay_confirmed_toast"));
      } else {
        await appointmentService.rejectPaymentClaim(apt.id);
        haptics.warning();
        showToast(t("bapt_payment_rejected"));
      }
      setPaymentAction(null);
      refetch();
    } catch (e: any){
      console.error("Payment action failed:", e);
      const errorMsg = e?.message || "Couldn't update payment status. Try again.";
      showToast(errorMsg);
    } finally {
      setProcessingPayment(null);
    }
  }

  async function handleRecordPaymentSubmit(apt: AppointmentRecord, method: PaymentMethod, amount: number) {
    setProcessingPayment(apt.id);
    try {
      await appointmentService.recordWalkInPayment(apt.id, method, amount);
      haptics.success();
      showToast(tf("bapt_payment_recorded", { amount: inr(amount), method }));
      refetch();
    } catch (e) {
      showToast(errorMessage(e, "Couldn't record the payment. Try again."));
    } finally {
      setProcessingPayment(null);
    }
  }

  async function handleSaveUnpaidTab(apt: AppointmentRecord, amount: number) {
    setProcessingPayment(apt.id);
    try {
      await appointmentService.setUnpaidAmount(apt.id, amount);
      haptics.success();
      showToast(tf("bapt_added_to_tab", { amount: inr(amount), name: ownerVisibleCustomerName(apt) }));
      refetch();
    } catch (e) {
      showToast(errorMessage(e, "Couldn't update tab amount."));
    } finally {
      setProcessingPayment(null);
    }
  }

  async function handleNudgePayment(apt: AppointmentRecord) {
    if (!apt.customerId) return;
    try {
      await appointmentService.nudgePayment(apt.id);
      showToast(t("bapt_nudge_sent"));
    } catch {
      showToast(t("bapt_nudge_failed"));
    }
  }

  /** The shop records how a slot booking went: "Done" or "Didn't show up" (appointment_transition, 20261015). */
  async function markOutcome(apt: AppointmentRecord, outcome: "COMPLETED" | "NO_SHOW") {
    setNoShowBusy(apt.id);
    try {
      await appointmentService.updateStatus(apt.id, outcome);
      showToast(t(outcome === "NO_SHOW" ? "bapt_no_show" : "bapt_marked_done"));
      refetch();
    } catch (e: any) {
      const msg = errorMessage(e, "");
      if (/VISIT_NOT_STARTED/i.test(msg)) {
        showToast("Order scheduled for later. Handover can be completed once within 1 hour of scheduled time.");
      } else if (/INVALID_TRANSITION/i.test(msg)) {
        showToast("This order was already updated. Refreshing...");
        refetch();
      } else {
        showToast(errorMessage(e, t("bapt_update_failed")));
      }
    } finally {
      setNoShowBusy(null);
    }
  }

  function toggleSelectedForBatch(appointmentId: string) {
    setSelectedForBatch((prev) => {
      const next = new Set(prev);
      if (next.has(appointmentId)) next.delete(appointmentId); else next.add(appointmentId);
      return next;
    });
  }

  async function assignBatchToAgent(agentUserId: string) {
    setBatchAssigning(true);
    try {
      await deliveryService.assignBatch(Array.from(selectedForBatch), agentUserId);
      haptics.success();
      showToast(tf(selectedForBatch.size === 1 ? "bapt_deliveries_assigned_one" : "bapt_deliveries_assigned_many", { n: selectedForBatch.size }));
      setSelectedForBatch(new Set());
      setDeliverySelectMode(false);
      setBatchAgentPicking(false);
      refetch();
      refetchDeliveryMap();
      refetchAwaiting();
    } catch (e) {
      showToast(errorMessage(e, "Couldn't assign — try again"));
    } finally {
      setBatchAssigning(false);
    }
  }

  const rejectedClaimsCount = (customerId: string): number => rejectedClaimsByCustomer.get(customerId) ?? 0;
  const noShowCount = (customerId: string): number => noShowsByCustomer.get(customerId) ?? 0;

  async function confirmBlock(opts: { recurring: boolean; reason: string }) {
    if (!blockModal) return;
    setBlockSubmitting(true);
    try {
      if (opts.recurring) {
        await slotBlockService.blockRecurring(id, "BUSINESS", blockModal.date.getDay(), blockModal.timeLabel, opts.reason || undefined);
      } else {
        await slotBlockService.blockDate(id, "BUSINESS", dateKey(blockModal.date), blockModal.timeLabel, opts.reason || undefined);
      }
      showToast(blockModal.timeLabel ? "Slot blocked" : "Day blocked");
      setBlockModal(null);
      refetchBlocked();
    } catch (e) {
      showToast(errorMessage(e, "Couldn't block. Try again."));
    } finally {
      setBlockSubmitting(false);
    }
  }

  async function unblock(block: BlockedSlot) {
    try {
      await slotBlockService.unblock(block.id, id);
      showToast(t("bapt_unblocked"));
      refetchBlocked();
    } catch {
      showToast(t("bapt_unblock_failed"));
    }
  }

  async function confirmWalkIn(opts: { name: string; phone: string; packageId?: string; packageName?: string; packagePrice?: number; partySize?: number }) {
    if (!walkInModal) return;
    setWalkInSubmitting(true);
    try {
      const iso = new Date(walkInModal.date);
      const mins = parseTimeToMinutes(walkInModal.timeLabel);
      iso.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
      await appointmentService.createWalkIn({
        targetId: id,
        targetType: "BUSINESS",
        targetName: b?.name ?? "Shop",
        customerName: opts.name,
        customerPhone: opts.phone || undefined,
        scheduledForISO: iso.toISOString(),
        dateLabel: iso.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }),
        timeLabel: walkInModal.timeLabel,
        packageId: opts.packageId,
        packageName: opts.packageName,
        packagePrice: opts.packagePrice,
        partySize: opts.partySize,
        targetPackageKey: bizPackageKey,
      });
      showToast(t("bapt_walkin_added"));
      setWalkInModal(null);
      refetch();
    } catch (e) {
      showToast(errorMessage(e, "Couldn't add walk-in. Try again."));
    } finally {
      setWalkInSubmitting(false);
    }
  }

  function copyDaySummary() {
    const dKey = dateKey(selectedDate);
    const dayApts = appointments
      .filter((a) => { try { return dateKey(new Date(a.scheduledForISO)) === dKey; } catch { return false; } })
      .filter((a) => a.status !== "CANCELLED" && a.status !== "REJECTED")
      .sort((a, b2) => new Date(a.scheduledForISO).getTime() - new Date(b2.scheduledForISO).getTime());
    const revenue = dayApts.filter((a) => a.paymentStatus === "PAID" && a.paymentAmount).reduce((s, a) => s + (a.paymentAmount || 0), 0);
    const lines = dayApts.map((a) => `${a.timeLabel} — ${a.customerName}${a.packageName ? ` (${a.packageName})` : ""}${a.isWalkIn ? " [walk-in]" : ""}`);
    const header = `📅 ${selectedDate.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })} — ${b?.name ?? "Bookings"}`;
    const text = `${header}\n\n${lines.length ? lines.join("\n") : "No bookings"}${canSeeMoney && revenue ? `\n\n💰 Revenue: ₹${revenue}` : ""}`;
    copyText(text).then((ok) => showToast(ok ? "Day summary copied — paste into WhatsApp" : "Couldn't copy"));
  }

  // ── Card renderer, reused inline in the timetable and in the flat list tabs ──
  function renderAppointmentCard(apt: AppointmentRecord) {
    const repeatOffender = rejectedClaimsCount(apt.customerId);
    const repeatNoShow = noShowCount(apt.customerId);
    // When this shop collects payment at booking, Accept is gated on the
    // payment actually clearing — otherwise a customer could get accepted
    // and seen to before ever paying, defeating the point of pay-first.
    const requiresPaymentFirst = b?.paymentTiming === "AT_BOOKING" && apt.paymentStatus !== "PAID";
    // A home-delivery order the customer will pay the rider for: payment is the rider's job, so the shop is not shown a "Payment outstanding"
    // box with Nudge. The shop still has a quiet "Record payment" for the day money changes hands another way.
    const isDeliveryOrder = deliveryOn && apt.fulfillmentType === "DELIVERY";
    const outcome = visitOutcomeActions(apt);
    const cod = isDeliveryOrder && apt.paymentStatus === "UNPAID" && !requiresPaymentFirst && (apt.status === "PENDING" || apt.status === "ACCEPTED");
    const orderDelivery = deliveryMap ? ((deliveryMap as Record<string, import("@/services/engagement/deliveryService").AppointmentDelivery>)[apt.id] ?? null) : undefined;
    const dueNow = isDeliveryOrder ? amountDue(apt) : (apt.packagePrice ?? apt.paymentAmount ?? 0);
    return (
      <div key={apt.id} className="card col gap-10 queue-row-enter" style={{ padding: 14 }}>
        <DayNumberBadge dayNo={apt.dayNo} daySeq={apt.daySeq} orderCode={apt.orderCode} />
        <div className="row between center-v">
          <div className="row gap-10 center-v">
            <SafeImg src={apt.customerAvatar} variant="avatar" style={{ width: 42, height: 42 }} />
            <div>
              <div className="bold small">{ownerVisibleCustomerName(apt)}</div>
              <div className="row wrap gap-6 center-v" style={{ marginTop: 3 }}>
                {apt.isWalkIn && <span className="badge badge-gray" style={{ fontSize: 9, padding: "1px 6px" }}>{t("bapt_walkin_badge")}</span>}
                {apt.isOutOfRange && <span className="badge badge-amber" style={{ fontSize: 9, padding: "1px 6px" }}>{t("bapt_out_of_radius_badge")}</span>}
                {apt.isAsap && <span className="badge badge-purple" style={{ fontSize: 9, padding: "1px 6px" }}>⚡ {t("dlv_asap_tag")}</span>}
                {apt.isAsap && apt.status === "PENDING" && (
                  <span className="badge badge-amber" style={{ fontSize: 9, padding: "1px 6px" }}>
                    {tf("dlv_waiting_min", { n: Math.max(0, Math.round((Date.now() - new Date(apt.createdAtISO).getTime()) / 60000)) })}
                  </span>
                )}
                {apt.readyAt && <span className="badge badge-green" style={{ fontSize: 9, padding: "1px 6px" }}>✓ {t("dlv_packed")}</span>}
              </div>
              <div className="tiny muted row gap-4 center-v" style={{ marginTop: 2 }}>
                <Calendar size={12} color="var(--brand-600)" />{" "}
                {apt.isAsap
                  ? `Today, by ${new Date(apt.scheduledForISO).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}`
                  : `${apt.dateLabel} at ${apt.timeLabel}`}
              </div>
              {apt.fulfillmentType === "DELIVERY" && apt.deliveryAddressLine && (
                <div className="tiny" style={{ marginTop: 3, color: "var(--ink-700)" }}>📍 {apt.deliveryAddressLine}</div>
              )}
            </div>
            {!apt.isWalkIn && apt.customerId && (
              <button
                type="button"
                className="icon-btn"
                aria-label={`Message ${ownerVisibleCustomerName(apt)}`}
                title={t("bapt_message_customer")}
                onClick={() => messageUser(
                  apt.customerId!,
                  b ? { type: "business", id: b.id, name: b.name, avatar: b.coverImage, ownerUserId: b.ownerUserId } : undefined,
                  { fromSeller: true },
                )}
              >
                <MessageCircle size={16} color="var(--brand-600)" />
              </button>
            )}
          </div>
          <div className="col gap-4" style={{ alignItems: "flex-end" }}>
            <span
              className={`badge ${appointmentStatusBadge(apt.status, bizPackageKey, t).cls}`}
              style={{ fontSize: 10, padding: "2px 8px" }}
            >
              {appointmentStatusBadge(apt.status, bizPackageKey, t).label}
            </span>
            {apt.paymentStatus === "PAID" && (
              <span className="badge badge-green" style={{ fontSize: 9, padding: "2px 7px" }}>
                ₹ {apt.paymentMethod === "UPI" ? "UPI paid" : "Cash paid"}
              </span>
            )}
          </div>
        </div>

        {isDeliveryOrder && (apt.status === "PENDING" || apt.status === "ACCEPTED" || apt.status === "COMPLETED") && (
          <OwnerOrderJourney apt={apt} delivery={orderDelivery} />
        )}

        {apt.isOutOfRange && apt.status === "PENDING" && (
          <div className="row gap-8 center-v" style={{ background: "var(--amber-50)", border: "1px solid var(--amber-200)", padding: "8px 10px", borderRadius: 8 }}>
            <MapPin size={15} color="var(--amber-800)" style={{ flexShrink: 0 }} />
            <div>
              <div className="tiny bold" style={{ color: "var(--amber-800)" }}>{t("bapt_out_of_radius_request")}</div>
              <div className="tiny" style={{ color: "var(--amber-900)", marginTop: 1 }}>
                Customer booked from outside your standard radius. The calendar slot is not blocked until you accept.
              </div>
            </div>
          </div>
        )}

        {(repeatOffender > 0 || repeatNoShow > 0) && apt.status === "PENDING" && (
          <div className="row gap-6 center-v" style={{ background: "var(--red-50)", padding: "6px 10px", borderRadius: 8 }}>
            <AlertTriangle size={13} color="var(--red-600)" />
            <span className="tiny" style={{ color: "var(--red-600)" }}>
              {repeatNoShow > 0 ? `${repeatNoShow} past no-show${repeatNoShow > 1 ? "s" : ""}` : ""}
              {repeatNoShow > 0 && repeatOffender > 0 ? " • " : ""}
              {repeatOffender > 0 ? `${repeatOffender} rejected payment claim${repeatOffender > 1 ? "s" : ""}` : ""}
            </span>
          </div>
        )}

        {isOrderActivity(apt) && apt.items && apt.items.length > 0 ? (
          <OrderPackLines
            lines={apt.items}
            catalog={b?.catalog}
            fee={apt.fulfillmentType === "DELIVERY" ? apt.deliveryFee : undefined}
            mode={apt.status === "ACCEPTED" && !apt.readyAt ? "pack" : "review"}
            checkedItemIds={checkedPackingMap[apt.id]}
            onToggleItem={(catalogItemId) => togglePackingItem(apt.id, catalogItemId)}
          />
        ) : (
          apt.packageName && (
            <div className="tiny semi" style={{ color: "var(--brand-700)" }}>
              📦 {apt.packageName}{apt.packagePrice ? ` • ₹${apt.packagePrice}` : ""}
            </div>
          )
        )}

        <AppointmentNote note={isAutoOrderNote(apt.notes, !!apt.items?.length) ? undefined : apt.notes} />

        {apt.photoUrl && (
          <div className="row gap-8 center-v" style={{ marginTop: 2 }}>
            <button
              type="button"
              onClick={() => setPreviewPhoto(apt.photoUrl!)}
              className="row gap-6 center-v"
              style={{ background: "none", border: "none", color: "var(--brand-700)", cursor: "pointer", fontSize: 12, fontWeight: 600, padding: 0 }}
            >
              <ImageIcon size={14} /> View attached photo reference
            </button>
          </div>
        )}

        {apt.responseNote && (
          <div className="tiny" style={{ color: apt.status === "REJECTED" || apt.status === "CANCELLED" ? "var(--amber-700)" : "var(--green-600)", fontStyle: "italic" }}>
            Your reply: "{apt.responseNote}"
          </div>
        )}

        {(apt.status === "CANCELLED" || apt.status === "REJECTED") && (
          <CancelAttributionNote apt={apt} viewpoint="OWNER" />
        )}

        {cod && (
          <div className="row between center-v gap-8" style={{ padding: "8px 10px", background: "var(--amber-50)", borderRadius: 10 }}>
            <span className="tiny semi" style={{ color: "var(--amber-800)" }}>💵 {tf("own_cod", { n: inr(dueNow) })}</span>
            <button type="button" className="tiny semi" style={{ color: "var(--ink-600)", minHeight: 32 }} onClick={() => setPaymentModalApt(apt)}>{t("own_record_payment")}</button>
          </div>
        )}

        {!cod && (apt.paymentStatus === "UNPAID" || apt.paymentStatus === "REJECTED") && (apt.status === "ACCEPTED" || apt.status === "COMPLETED") && (
          <div className="card col gap-10" style={{ padding: "var(--space-sm)", background: "var(--ink-50)", border: "1px solid var(--ink-200)", borderRadius: 12, marginTop: 2 }}>
            <div className="row between center-v">
              <div className="tiny semi muted">Payment outstanding {dueNow ? `(${inr(dueNow)})` : ""}</div>
              <span className="badge badge-amber" style={{ fontSize: 10 }}>{t("bapt_unpaid")}</span>
            </div>
            <div className="row gap-8">
              <button className="btn btn-green grow btn-sm" disabled={processingPayment === apt.id} onClick={() => setPaymentModalApt(apt)}>
                <CheckCircle2 size={14} /> Record payment
              </button>
              {!apt.isWalkIn && (
                <button className="btn btn-outline grow btn-sm" style={{ color: "var(--amber-700)", borderColor: "var(--amber-200)" }} disabled={processingPayment === apt.id} onClick={() => handleNudgePayment(apt)}>
                  🔔 Nudge
                </button>
              )}
            </div>
          </div>
        )}

        {/* Payment: customer claimed — awaiting your confirmation */}
        {apt.paymentStatus === "PENDING_CONFIRM" && (
          <div className="card col gap-10" style={{ padding: "var(--space-sm)", background: "var(--amber-50)", border: "1px solid var(--amber-100)", borderRadius: 12, marginTop: 2 }}>
            <div className="row gap-8 center-v">
              <span style={{ fontSize: 18 }}>⏳</span>
              <div className="grow">
                <div className="tiny semi" style={{ color: "var(--amber-700)" }}>Customer claims payment via {apt.paymentMethod}</div>
                <div className="tiny" style={{ color: "var(--amber-700)", marginTop: 1 }}>
                  {apt.paymentAmount ? `Amount: ₹${apt.paymentAmount}` : "Amount not specified"}
                  {apt.paymentReference ? ` • Ref: ${apt.paymentReference}` : ""}
                </div>
              </div>
            </div>
            {repeatOffender > 0 && (
              <div className="row gap-6 center-v" style={{ background: "var(--red-50)", padding: "6px 10px", borderRadius: 8 }}>
                <AlertTriangle size={13} color="var(--red-600)" />
                <span className="tiny" style={{ color: "var(--red-600)" }}>
                  This customer has {repeatOffender} previously rejected claim{repeatOffender > 1 ? "s" : ""} at this shop.
                </span>
              </div>
            )}
            <div className="row gap-8">
              <button className="btn btn-green grow btn-sm" disabled={processingPayment === apt.id} onClick={() => setPaymentAction({ apt, action: "CONFIRM" })}>
                <CheckCircle2 size={14} /> Confirm received
              </button>
              <button className="btn btn-outline grow btn-sm" style={{ color: "var(--red-600)", borderColor: "var(--red-100)" }} disabled={processingPayment === apt.id} onClick={() => setPaymentAction({ apt, action: "REJECT" })}>
                <XIcon size={14} /> Can't verify
              </button>
            </div>
          </div>
        )}

        {apt.paymentStatus === "PAID" && (
          <div className="row gap-8 center-v" style={{ padding: "8px 0 2px" }}>
            <CheckCircle2 size={15} color="var(--green-500)" />
            <span className="tiny semi" style={{ color: "var(--green-600)" }}>
              Payment confirmed via {apt.paymentMethod ?? "unknown"}
              {apt.paymentAmount ? ` • ₹${apt.paymentAmount}` : ""}
              {apt.paymentReference ? ` (ref: ${apt.paymentReference})` : ""}
            </span>
          </div>
        )}

        {(apt.status === "PENDING" || (apt.status === "ACCEPTED" && !isDeliveryOrder)) && (
          <div className="row gap-8" style={{ marginTop: 6, borderTop: "1px solid var(--line)", paddingTop: 10 }}>
            {apt.status === "PENDING" && (
              <>
                {requiresPaymentFirst ? (
                  <div className="grow tiny muted row" style={{ alignItems: "center" }}>
                    {apt.paymentStatus === "PENDING_CONFIRM" ? "Verify the payment claim above to accept" : "Waiting for customer to pay before you can accept"}
                  </div>
                ) : (
                  <button type="button" className="btn btn-green grow btn-sm row gap-4 center" onClick={() => { setActiveApt(apt); setActionType("ACCEPT"); setResponseNote(""); }}>
                    <Check size={14} /> Accept
                  </button>
                )}
                <button type="button" className="btn btn-outline grow btn-sm row gap-4 center" style={{ color: "var(--red-600)", borderColor: "var(--red-100)" }} onClick={() => { setActiveApt(apt); setActionType("REJECT"); setResponseNote(""); }}>
                  <XIcon size={14} /> Decline
                </button>
              </>
            )}
            {apt.status === "ACCEPTED" && (
              <button type="button" className="btn btn-outline grow btn-sm row gap-4 center" style={{ color: "var(--red-600)", borderColor: "var(--red-100)" }} onClick={() => { setActiveApt(apt); setActionType("CANCEL"); setResponseNote(""); }}>
                <XIcon size={14} /> Cancel {vocab.noun}
              </button>
            )}
          </div>
        )}

        {/* How the visit went. A no-show is a customer who didn't come to the shop; a delivery that didn't land is a
            rider's "can't deliver" (with a reason), so delivery orders get neither button (lib/machines/appointment). */}
        {outcome.done && (
          <button
            type="button"
            className="btn btn-sm btn-green row gap-6 center"
            style={{ alignSelf: "flex-start", marginTop: 2 }}
            disabled={noShowBusy === apt.id}
            onClick={() => markOutcome(apt, "COMPLETED")}
          >
            <CheckCircle2 size={14} /> {noShowBusy === apt.id ? t("bapt_updating") : t("bapt_mark_done")}
          </button>
        )}
        {outcome.noShow && (
          <button
            type="button"
            className="row gap-4 center-v tiny semi"
            style={{ color: "var(--red-600)", alignSelf: "flex-start", marginTop: 2 }}
            disabled={noShowBusy === apt.id}
            onClick={() => markOutcome(apt, "NO_SHOW")}
          >
            <Ban size={12} /> {noShowBusy === apt.id ? t("bapt_updating") : t("bapt_mark_no_show")}
          </button>
        )}

        {apt.status === "ACCEPTED" && !apt.readyAt && (isOrderActivity(apt) || awaitingIds.has(apt.id)) && (
          <button className="btn btn-sm btn-block btn-green row gap-6 center" style={{ minHeight: 46, fontSize: 14 }} disabled={packingId === apt.id} onClick={() => markPacked(apt)}>
            <Package size={16} /> {t("dlv_mark_packed") || "Mark Packed & Ready"}
          </button>
        )}

        {/* For store pickup/takeaway orders that are packed & ready, offer direct handover completion */}
        {apt.status === "ACCEPTED" && apt.readyAt && apt.fulfillmentType !== "DELIVERY" && (
          <button
            type="button"
            className="btn btn-sm btn-block btn-green row gap-6 center"
            style={{ minHeight: 46, fontSize: 14 }}
            disabled={noShowBusy === apt.id}
            onClick={() => markOutcome(apt, "COMPLETED")}
          >
            <CheckCircle2 size={16} /> {t("bapt_handover_complete") || "Hand Over & Complete Order"}
          </button>
        )}

        {/* Delivery dispatch — assign a delivery-scoped team member. Feature-gated, and
            only for bookings the customer actually asked to have delivered. */}
         {deliveryOn && apt.fulfillmentType === "DELIVERY" && (apt.status === "ACCEPTED" || apt.status === "COMPLETED") && (
          <DeliveryAssignControl
            appointmentId={apt.id}
            businessId={id}
            preloaded={deliveryMap ? ((deliveryMap as Record<string, import("@/services/engagement/deliveryService").AppointmentDelivery>)[apt.id] ?? null) : undefined}
            onChanged={() => { refetchDeliveryMap(); refetchAwaiting(); }}
            packed={!!apt.readyAt}
            // A finished order can't be sent out again: show who delivered it, without an "Assign" button that can only fail.
            readOnly={apt.status !== "ACCEPTED"}
          />
        )}

        {/* The way out is always here, but it is the last and the quietest thing on an order that is on its way. */}
        {isDeliveryOrder && apt.status === "ACCEPTED" && (
          <button
            type="button"
            className="tiny semi"
            style={{ alignSelf: "center", minHeight: 40, color: "var(--red-600)" }}
            onClick={() => { setActiveApt(apt); setActionType("CANCEL"); setResponseNote(""); }}
          >
            {t("own_cancel_order")}
          </button>
        )}
      </div>
    );
  }

  const dayKeySelected = dateKey(selectedDate);
  const dayApts = appointments.filter((a) => { try { return dateKey(new Date(a.scheduledForISO)) === dayKeySelected; } catch { return false; } });
  const bookedCount = dayApts.filter((a) => a.status === "ACCEPTED" || a.status === "COMPLETED").length;
  const pendingCount = dayApts.filter((a) => a.status === "PENDING").length;
  const dayBlocksForSelected = blockedSlots.filter((bs) => (bs.recurring ? bs.weekday === selectedDate.getDay() : bs.date === dayKeySelected));
  const blockedCount = dayBlocksForSelected.some((bs) => !bs.timeLabel) ? "day" : dayBlocksForSelected.length;
  const dayRevenue = dayApts.filter((a) => a.paymentStatus === "PAID" && a.paymentAmount).reduce((s, a) => s + (a.paymentAmount || 0), 0);

  const now = Date.now();
  // Newest-created first across every tab — a fresh booking request needs
  // attention regardless of when it's scheduled for, so it shouldn't get
  // buried wherever its scheduled time happens to sort it.
  // Live = a slot booking until its time passes; a home-delivery order until it is delivered or cancelled, however late it runs.
  const upcomingList = appointments
    .filter((a) => isLiveOrder(a, now))
    .sort((a, c) => new Date(c.createdAtISO).getTime() - new Date(a.createdAtISO).getTime());

  const historyList = appointments
    .filter((a) => a.status === "COMPLETED" || a.status === "NO_SHOW")
    .sort((a, c) => new Date(c.createdAtISO).getTime() - new Date(a.createdAtISO).getTime());
  const historyGroups = groupByDay(historyList);

  const cancelledList = appointments
    .filter((a) => a.status === "CANCELLED" || a.status === "REJECTED")
    .sort((a, c) => new Date(c.createdAtISO).getTime() - new Date(a.createdAtISO).getTime());

  // Deliveries tab: split cleanly into active dispatch (ACCEPTED), live fleet, and finished (COMPLETED).
  // Only ACCEPTED orders with no active rider (unassigned or previous rider cancelled) are batch-eligible.
  const deliveryList = appointments
    .filter((a) => a.fulfillmentType === "DELIVERY" && (a.status === "ACCEPTED" || a.status === "COMPLETED"))
    .sort((a, c) => {
      const wa = awaitingIds.has(a.id) ? 0 : 1;
      const wc = awaitingIds.has(c.id) ? 0 : 1;
      if (wa !== wc) return wa - wc;
      return new Date(c.createdAtISO).getTime() - new Date(a.createdAtISO).getTime();
    });

  const dispatchDeliveries = deliveryList.filter((a) => a.status === "ACCEPTED");
  const finishedDeliveries = deliveryList.filter((a) => a.status === "COMPLETED");
  const batchEligibleIds = new Set<string>(
    dispatchDeliveries
      .filter((a) => {
        const d = deliveryMap?.[a.id];
        return !d || d.status === "CANCELLED";
      })
      .map((a) => a.id),
  );

  // Search covers every loaded order, newest first, so "#7" finds today's #7 and an order ID finds any day.
  const orderMatches = orderQuery.trim()
    ? appointments
        .filter((a) => matchesOrderQuery(a, orderQuery))
        .sort((a, c) => new Date(c.createdAtISO).getTime() - new Date(a.createdAtISO).getTime())
    : null;

  const packageOptions = (b?.catalog ?? []).map((item) => ({
    id: item.id, name: item.name, price: item.salePrice ?? item.price,
    slotCapacity: item.slotCapacity, maxPartySize: item.maxPartySize,
  }));

  return (
    <div className="screen with-nav">
      <div style={{ position: "sticky", top: 0, zIndex: 25, background: "var(--surface)", borderBottom: "1px solid var(--line)" }}>
        <AppBar
          title={apptsTitle}
          subtitle={`${apptsTitle} · ${b?.name ?? ""}`}
          right={
            <button type="button" className="icon-btn" onClick={() => nav(`/business/${id}/manage/visits`)} aria-label={t("rv_title")} title={t("rv_title")}>
              <Repeat size={20} />
            </button>
          }
        />

        {/* Tabs */}
        <div className="hscroll chip-fade" style={{ paddingTop: 10, paddingBottom: 8 }}>
          {(
            [
              { key: "UPCOMING" as const, label: `⏭️ Upcoming (${upcomingList.length})` },
              ...(bookingsOn ? [{ key: "TODAY" as const, label: "📅 Day view" }] : []),
              ...(deliveryOn
                ? [{ key: "DELIVERIES" as const, label: `🛵 Deliveries (${dispatchDeliveries.length})` }]
                : []),
              { key: "HISTORY" as const, label: "🕘 History" },
              { key: "CANCELLED" as const, label: `🚫 Cancelled (${cancelledList.length})` },
            ]
          ).map(({ key: tk, label }) => (
            <button key={tk} type="button" className={`chip ${tab === tk ? "active" : ""}`} onClick={() => selectTab(tk)}>{label}</button>
          ))}
        </div>
        <div className="page-pad" style={{ paddingTop: 0, paddingBottom: 8 }}>
          <input
            className="input"
            type="search"
            inputMode="search"
            autoCapitalize="characters"
            placeholder={t("dayno_search_placeholder")}
            aria-label={t("dayno_search_placeholder")}
            value={orderQuery}
            onChange={(e) => setOrderQuery(e.target.value)}
          />
        </div>
      </div>

      <div className="screen-scroll" ref={containerRef}>
        <PullToRefreshIndicator pullDistance={pullDistance} refreshing={refreshing} threshold={threshold} />
        {loading && <ListSkeleton count={3} />}
        {error && <ErrorView error={error} onRetry={refetch} />}

        {!loading && !error && !orderMatches && tab === "TODAY" && (
          <div className="page-pad col gap-12" style={{ paddingTop: 8 }}>
            <DateStrip selectedDate={selectedDate} onSelect={setSelectedDate} appointments={appointments} blockedSlots={blockedSlots} daysBefore={7} daysAfter={30} />

            <div className="card col gap-10" style={{ padding: "var(--space-sm)", background: "var(--brand-50)", border: "1px solid var(--brand-100)" }}>
              <div className="row gap-14">
                <SummaryStat label={t("bapt_booked")} value={bookedCount} />
                <SummaryStat label={t("pending")} value={pendingCount} />
                <SummaryStat label={t("bapt_blocked")} value={blockedCount} />
                {canSeeMoney && dayRevenue > 0 && <SummaryStat label={t("bapt_revenue")} value={`₹${dayRevenue}`} icon={<IndianRupee size={12} />} />}
                <button className="icon-btn" style={{ marginLeft: "auto" }} title={t("bapt_copy_summary")} onClick={copyDaySummary}>
                  <Share2 size={15} />
                </button>
              </div>
              <DayFullnessBar date={selectedDate} availabilityNote={b?.hours || DEFAULT_WORKING_HOURS} appointments={appointments} blockedSlots={blockedSlots} />
            </div>

            <DayTimetable
              date={selectedDate}
              availabilityNote={b?.hours || DEFAULT_WORKING_HOURS}
              appointments={appointments}
              blockedSlots={blockedSlots}
              renderAppointment={renderAppointmentCard}
              onBlockSlot={(d, t) => setBlockModal({ date: d, timeLabel: t })}
              onUnblockSlot={unblock}
              onAddWalkIn={(d, t) => setWalkInModal({ date: d, timeLabel: t })}
              onBlockWholeDay={() => setBlockModal({ date: selectedDate, timeLabel: null })}
              onUnblockWholeDay={unblock}
              resolveCapacity={resolveSlotCapacity}
            />
          </div>
        )}

        {!loading && !error && orderMatches && (
          <div className="page-pad col gap-12" style={{ paddingTop: 12 }}>
            {orderMatches.length === 0 ? (
              <p className="small muted" style={{ textAlign: "center", padding: "24px 0" }}>{t("dayno_search_empty")}</p>
            ) : (
              orderMatches.map(renderAppointmentCard)
            )}
          </div>
        )}

        {!loading && !error && !orderMatches && tab === "UPCOMING" && (
          <div className="page-pad col gap-12" style={{ paddingTop: 12 }}>
            {upcomingList.length === 0 ? (
              <EmptyState emoji="📅" title={`No upcoming ${vocab.nounPlural}`} text={t("bapt_new_bookings_here")} />
            ) : (
              upcomingList.map(renderAppointmentCard)
            )}
          </div>
        )}

        {!loading && !error && !orderMatches && tab === "DELIVERIES" && (
          <div className="col gap-12" style={{ paddingTop: 10, paddingBottom: selectedForBatch.size > 0 ? 90 : 16 }}>
            {/* Unified Deliveries Sub-Switcher: Dispatch | Live board | Finished */}
            <div className="page-pad" style={{ paddingTop: 0, paddingBottom: 0 }}>
              <div className="row gap-6" style={{ background: "var(--ink-100)", padding: 4, borderRadius: 12 }}>
                <button
                  type="button"
                  onClick={() => { setDeliveryView("dispatch"); }}
                  className="tiny semi grow center"
                  style={{
                    padding: "8px 6px",
                    borderRadius: 9,
                    background: deliveryView === "dispatch" ? "var(--surface)" : "transparent",
                    color: deliveryView === "dispatch" ? "var(--ink-900)" : "var(--ink-500)",
                    boxShadow: deliveryView === "dispatch" ? "var(--shadow-sm)" : "none",
                  }}
                >
                  📦 {t("dlv_view_dispatch")} ({dispatchDeliveries.length})
                </button>
                <button
                  type="button"
                  onClick={() => { setDeliveryView("live"); setDeliverySelectMode(false); setSelectedForBatch(new Set()); }}
                  className="tiny semi grow center"
                  style={{
                    padding: "8px 6px",
                    borderRadius: 9,
                    background: deliveryView === "live" ? "var(--surface)" : "transparent",
                    color: deliveryView === "live" ? "var(--delivery-600)" : "var(--ink-500)",
                    boxShadow: deliveryView === "live" ? "var(--shadow-sm)" : "none",
                  }}
                >
                  🛵 {t("dlv_live_board")}{liveCount > 0 ? ` (${liveCount})` : ""}
                </button>
                <button
                  type="button"
                  onClick={() => { setDeliveryView("finished"); setDeliverySelectMode(false); setSelectedForBatch(new Set()); }}
                  className="tiny semi grow center"
                  style={{
                    padding: "8px 6px",
                    borderRadius: 9,
                    background: deliveryView === "finished" ? "var(--surface)" : "transparent",
                    color: deliveryView === "finished" ? "var(--ink-900)" : "var(--ink-500)",
                    boxShadow: deliveryView === "finished" ? "var(--shadow-sm)" : "none",
                  }}
                >
                  ✓ {t("dlv_view_finished")} ({finishedDeliveries.length})
                </button>
              </div>
            </div>

            {deliveryView === "live" ? (
              <LiveBoardContent
                businessId={id}
                onGoDispatch={() => setDeliveryView("dispatch")}
                showFinished={false}
                onActiveCountChange={setLiveCount}
              />
            ) : deliveryView === "finished" ? (
              <div className="page-pad col gap-12" style={{ paddingTop: 0 }}>
                {finishedDeliveries.length === 0 ? (
                  <EmptyState emoji="📦" title={t("explore_empty_title")} text="Completed deliveries will appear here." />
                ) : (
                  finishedDeliveries.map(renderAppointmentCard)
                )}
              </div>
            ) : (
              <div className="page-pad col gap-12" style={{ paddingTop: 0 }}>
                <DeliveryOwnerPanels businessId={id} awaitingCount={awaitingIds.size} />

                {dispatchDeliveries.length > 0 && (
                  <div className="row between center-v gap-8">
                    <span className="tiny muted">
                      {dispatchDeliveries.length} {dispatchDeliveries.length === 1 ? "active order" : "active orders"}
                      {batchEligibleIds.size > 0 ? ` · ${batchEligibleIds.size} awaiting rider` : ""}
                    </span>
                    <div className="row gap-6 center-v">
                      {deliverySelectMode && batchEligibleIds.size > 0 && (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          style={{ fontSize: 11.5, padding: "4px 10px", minHeight: 30 }}
                          onClick={() => {
                            if (selectedForBatch.size === batchEligibleIds.size) {
                              setSelectedForBatch(new Set());
                            } else {
                              setSelectedForBatch(new Set(batchEligibleIds));
                            }
                          }}
                        >
                          {selectedForBatch.size === batchEligibleIds.size
                            ? t("dlv_deselect_all")
                            : tf("dlv_select_all", { n: batchEligibleIds.size })}
                        </button>
                      )}
                      {batchEligibleIds.size >= 2 && (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          style={{
                            fontSize: 11.5,
                            padding: "4px 10px",
                            minHeight: 30,
                            borderColor: deliverySelectMode ? "var(--ink-300)" : "var(--delivery-600)",
                            color: deliverySelectMode ? "var(--ink-700)" : "var(--delivery-600)",
                          }}
                          onClick={() => { setDeliverySelectMode((v) => !v); setSelectedForBatch(new Set()); }}
                        >
                          {deliverySelectMode ? t("cancel") : t("dlv_batch_assign")}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {dispatchDeliveries.length === 0 ? (
                  <EmptyState
                    emoji="🛵"
                    title={t("bapt_no_deliveries")}
                    text={`${apptsTitle} scheduled for home delivery will appear here once accepted.`}
                    action={
                      finishedDeliveries.length > 0 ? (
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => setDeliveryView("finished")}>
                          {t("dlv_view_finished")} ({finishedDeliveries.length})
                        </button>
                      ) : undefined
                    }
                  />
                ) : (
                  dispatchDeliveries.map((apt) => {
                    const eligible = batchEligibleIds.has(apt.id);
                    return (
                      <div key={apt.id} className="row gap-8" style={{ alignItems: "flex-start" }}>
                        {deliverySelectMode && eligible && (
                          <button
                            type="button"
                            onClick={() => toggleSelectedForBatch(apt.id)}
                            aria-label={t("bapt_select_batch")}
                            style={{
                              marginTop: 14, width: 22, height: 22, borderRadius: 6, flexShrink: 0,
                              border: selectedForBatch.has(apt.id) ? "none" : "2px solid var(--ink-300)",
                              background: selectedForBatch.has(apt.id) ? "var(--delivery-600)" : "var(--surface)",
                              display: "flex", alignItems: "center", justifyContent: "center",
                            }}
                          >
                            {selectedForBatch.has(apt.id) && <Check size={13} color="var(--white)" />}
                          </button>
                        )}
                        <div className="grow" style={{ opacity: deliverySelectMode && !eligible ? 0.6 : 1 }}>
                          {renderAppointmentCard(apt)}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}

        {!loading && !error && !orderMatches && tab === "HISTORY" && (
          <div className="page-pad col gap-16" style={{ paddingTop: 12 }}>
            {historyList.length === 0 ? (
              <EmptyState emoji="🕘" title={t("explore_empty_title")} text={`Completed and past ${vocab.nounPlural} will appear here.`} />
            ) : (
              historyGroups.map(([day, list]) => (
                <div key={day} className="col gap-10">
                  <div className="tiny semi muted" style={{ position: "sticky", top: 0, background: "var(--bg)", padding: "4px 0", zIndex: 2 }}>{day}</div>
                  {list.map(renderAppointmentCard)}
                </div>
              ))
            )}
          </div>
        )}

        {!loading && !error && !orderMatches && tab === "CANCELLED" && (
          <div className="page-pad col gap-12" style={{ paddingTop: 12 }}>
            {cancelledList.length === 0 ? (
              <EmptyState emoji="🚫" title={t("bapt_no_cancelled")} text={`Cancelled and declined ${vocab.nounPlural} will appear here.`} />
            ) : (
              cancelledList.map((apt) => (
                <div key={apt.id} className="card col gap-8 queue-row-enter" style={{ padding: 14, opacity: apt.cancelledBy === "CUSTOMER" ? 0.75 : 1 }}>
                  <DayNumberBadge dayNo={apt.dayNo} orderCode={apt.orderCode} size="sm" />
                  <div className="row between center-v">
                    <div className="row gap-10 center-v">
                      <SafeImg src={apt.customerAvatar} variant="avatar" style={{ width: 38, height: 38 }} />
                      <div>
                        <div className="bold small">{ownerVisibleCustomerName(apt)}</div>
                        <div className="tiny muted row gap-4 center-v" style={{ marginTop: 2 }}>
                          <Calendar size={12} /> {apt.dateLabel} at {apt.timeLabel}
                        </div>
                      </div>
                    </div>
                    <span className={`badge ${appointmentStatusBadge(apt.status, bizPackageKey, t).cls}`} style={{ fontSize: 10 }}>{appointmentStatusBadge(apt.status, bizPackageKey, t).label}</span>
                  </div>
                  <CancelAttributionNote apt={apt} viewpoint="OWNER" />
                </div>
              ))
            )}
          </div>
        )}

        <div style={{ height: 16 }} />
      </div>

      {/* Response Note Modal (Accept / Decline / Cancel) */}
      <AccessibleSheet
        isOpen={Boolean(activeApt && actionType)}
        onClose={() => { if (!updatingStatus) { setActiveApt(null); setActionType(null); } }}
        title={actionType === "ACCEPT" ? `Accept ${vocab.nounCap}` : actionType === "REJECT" ? `Decline ${vocab.nounCap}` : `Cancel ${vocab.nounCap}`}
        variant="bottom-sheet"
      >
        {activeApt && actionType && (
          <div className="col gap-14">
            <div className="tiny muted">
              {actionType === "CANCEL"
                ? `Add a reason for cancelling ${activeApt.customerName}'s ${vocab.noun} (the customer will see this).`
                : `Add an optional note to send back to ${activeApt.customerName}.`}
            </div>

            {/* Delivery acceptance — the owner needs to know how far it is
                before committing to a time, so distance and the customer's
                requested window sit directly above the ETA field. */}
            {actionType === "ACCEPT" && activeApt.fulfillmentType === "DELIVERY" && (
              <div className="card col gap-10" style={{ padding: 12, background: "var(--delivery-50)", border: "none" }}>
                <div className="row gap-8 center-v">
                  <MapPin size={15} color="var(--delivery-600)" />
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="tiny semi" style={{ color: "var(--delivery-600)" }}>
                      {(() => {
                        const km = deliveryDistanceKm(activeApt);
                        return km == null
                          ? "Delivery — distance unavailable"
                          : `${km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`} from your shop`;
                      })()}
                    </div>
                    <div className="tiny muted ellipsis">
                      {activeApt.deliveryAddressLine || "No address line given"}
                    </div>
                  </div>
                </div>

                {activeApt.requestedDeliveryWindow && (
                  <div className="tiny muted">
                    Customer asked for: <b style={{ color: "var(--ink-700)" }}>{activeApt.requestedDeliveryWindow}</b>
                  </div>
                )}

                <div>
                  <div className="tiny semi" style={{ marginBottom: 5 }}>{t("bapt_eta_label")}</div>
                  <div className="row wrap gap-6" style={{ marginBottom: 8 }}>
                    {["15 min", "30 min", "45 min", "1 hour"].map((v) => (
                      <button key={v} type="button" className={`chip ${deliveryEta === v ? "active" : ""}`} onClick={() => { haptics.selection(); setDeliveryEta(v); }}>{v}</button>
                    ))}
                  </div>
                  <input
                    className="input"
                    placeholder={b?.deliveryTime || "e.g. 30–45 min"}
                    value={deliveryEta}
                    maxLength={40}
                    onChange={(e) => setDeliveryEta(e.target.value)}
                    style={{ fontSize: 13 }}
                  />
                  <div className="tiny muted" style={{ marginTop: 5 }}>
                    Sent to the customer with your acceptance.
                    {b?.deliveryTime && !deliveryEta.trim() && (
                      <>
                        {" "}
                        <button
                          type="button"
                          className="tiny semi"
                          style={{ color: "var(--delivery-600)" }}
                          onClick={() => setDeliveryEta(b.deliveryTime ?? "")}
                        >
                          Use "{b.deliveryTime}"
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}
            <textarea
              className="input"
              rows={3}
              placeholder={
                actionType === "ACCEPT" ? "e.g. See you then! Please arrive 5 min early."
                : actionType === "REJECT" ? "e.g. Sorry, we're fully booked that day."
                : "e.g. Sorry, we need to close for a family emergency."
              }
              value={responseNote}
              onChange={(e) => setResponseNote(e.target.value)}
              style={{ fontSize: 13, padding: 10 }}
            />
            <div className="row gap-8 end">
              <button className="btn btn-ghost btn-sm" disabled={updatingStatus} onClick={() => { setActiveApt(null); setActionType(null); }}>{t("back_word")}</button>
              <button
                className={`btn btn-sm ${actionType === "ACCEPT" ? "btn-green" : actionType === "CANCEL" ? "btn-red" : "btn-primary"}`}
                disabled={updatingStatus}
                onClick={handleUpdateStatus}
              >
                {updatingStatus ? "Working…" : actionType === "ACCEPT" ? "Confirm" : actionType === "REJECT" ? "Decline" : `Cancel ${vocab.noun}`}
              </button>
            </div>
          </div>
        )}
      </AccessibleSheet>

      {/* Payment confirm/reject modal */}
      <AccessibleSheet
        isOpen={Boolean(paymentAction)}
        onClose={() => { if (!processingPayment) setPaymentAction(null); }}
        title={paymentAction?.action === "CONFIRM" ? "Confirm payment received?" : "Reject this payment claim?"}
        variant="bottom-sheet"
      >
        {paymentAction && (
          <div className="col gap-14">
            <div className="tiny muted" style={{ lineHeight: 1.6 }}>
              {paymentAction.action === "CONFIRM"
                ? `This will mark ${paymentAction.apt.customerName}'s ${vocab.noun} as fully paid. Make sure you've checked your bank app or UPI history before confirming.`
                : `The customer will be notified that you couldn't verify their payment. They can retry. Repeated false claims are tracked.`}
            </div>
            {paymentAction.action === "CONFIRM" && paymentAction.apt.paymentAmount && (
              <div className="bold" style={{ fontSize: 22, color: "var(--green-500)" }}>{inr(paymentAction.apt.paymentAmount)}</div>
            )}
            <div className="row gap-8 end">
              <button className="btn btn-ghost btn-sm" disabled={!!processingPayment} onClick={() => setPaymentAction(null)}>{t("back_word")}</button>
              <button
                className={`btn btn-sm ${paymentAction.action === "CONFIRM" ? "btn-green" : "btn-red"}`}
                disabled={!!processingPayment}
                onClick={() => handlePaymentAction(paymentAction.apt, paymentAction.action)}
              >
                {processingPayment ? "Processing…" : paymentAction.action === "CONFIRM" ? "Yes, confirm received" : "Reject claim"}
              </button>
            </div>
          </div>
        )}
      </AccessibleSheet>

      {/* Block slot / whole day modal */}
      {bookingsOn && blockModal && (
        <BlockSlotModal
          date={blockModal.date}
          timeLabel={blockModal.timeLabel}
          affected={dayApts
            .filter((a) => a.status !== "CANCELLED" && a.status !== "REJECTED")
            .filter((a) => !blockModal.timeLabel || a.timeLabel === blockModal.timeLabel)
            .map((a) => ({ id: a.id, timeLabel: a.timeLabel, who: ownerVisibleCustomerName(a) }))}
          submitting={blockSubmitting}
          onConfirm={confirmBlock}
          onClose={() => setBlockModal(null)}
        />
      )}

      {/* Walk-in booking modal */}
      {bookingsOn && walkInModal && (
        <WalkInModal
          date={walkInModal.date}
          timeLabel={walkInModal.timeLabel}
          packages={packageOptions}
          defaultCapacity={b?.defaultSlotCapacity ?? 1}
          submitting={walkInSubmitting}
          onConfirm={confirmWalkIn}
          onClose={() => setWalkInModal(null)}
        />
      )}

      {/* Photo Fullscreen Preview */}
      {previewPhoto && <PhotoPreviewModal src={previewPhoto} onClose={() => setPreviewPhoto(null)} />}

      {/* Delivery batch-select bar — slides up over the nav, iOS Mail-style */}
      {selectedForBatch.size > 0 && (
        <div
          className="row between center-v gap-8"
          style={{
            position: "fixed", left: "50%", transform: "translateX(-50%)", width: "100%", maxWidth: "var(--maxw)",
            bottom: "calc(var(--nav-h) + var(--safe-area-bottom))",
            padding: "10px 16px", background: "var(--delivery-600)", color: "var(--white)",
            boxShadow: "var(--shadow-lg)", zIndex: 60, animation: "slideUp .2s ease-out",
          }}
        >
          <span className="semi small">{selectedForBatch.size} selected</span>
          <div className="row gap-8 center-v">
            <button
              type="button"
              className="tiny semi"
              style={{ color: "var(--white)", opacity: 0.9, padding: "4px 8px" }}
              onClick={() => setSelectedForBatch(new Set())}
            >
              Clear
            </button>
            <button
              type="button"
              className="btn btn-sm"
              style={{ background: "var(--surface)", color: "var(--delivery-600)" }}
              onClick={() => setBatchAgentPicking(true)}
            >
              Assign to…
            </button>
          </div>
        </div>
      )}

      {/* Agent picker for the selected batch */}
      <AccessibleSheet
        isOpen={batchAgentPicking}
        onClose={() => { if (!batchAssigning) setBatchAgentPicking(false); }}
        title={`Assign ${selectedForBatch.size} ${selectedForBatch.size === 1 ? "delivery" : "deliveries"} to…`}
        variant="bottom-sheet"
      >
        <div className="col gap-12">
          <div className="tiny muted">{t("bapt_whole_run")}</div>
          <div className="col gap-8">
            {deliveryTeam?.some((member) => member.isSelf) && <button
              type="button"
              className="row gap-10 center-v"
              disabled={batchAssigning}
              onClick={() => {
                const self = deliveryTeam?.find((member) => member.isSelf);
                if (self) void assignBatchToAgent(self.userId);
              }}
              style={{
                padding: "10px 12px",
                borderRadius: 12,
                border: "1.5px solid var(--delivery-300)",
                background: "var(--delivery-50)",
                textAlign: "left",
              }}
            >
              <span>🛵</span>
              <span className="semi small grow" style={{ color: "var(--delivery-800)" }}>
                {t("dlv_deliver_myself") || "Deliver Myself"}
              </span>
              {batchAssigning && <span className="tiny muted">…</span>}
            </button>}
            {(deliveryTeam ?? []).filter((m) => !m.isSelf).map((m) => (
              <button
                key={m.userId}
                type="button"
                className="row gap-10 center-v"
                disabled={batchAssigning}
                onClick={() => assignBatchToAgent(m.userId)}
                style={{ padding: "10px 12px", borderRadius: 12, border: "1px solid var(--ink-200)", textAlign: "left" }}
              >
                <Package size={16} color="var(--delivery-600)" />
                <span className="semi small grow">{m.name}</span>
                {!m.onDuty && <span className="tiny muted">Off duty</span>}
                {batchAssigning && <span className="tiny muted">…</span>}
              </button>
            ))}
          </div>
          <button className="tiny muted" style={{ alignSelf: "flex-start" }} disabled={batchAssigning} onClick={() => setBatchAgentPicking(false)}>{t("cancel")}</button>
        </div>
      </AccessibleSheet>

      {paymentModalApt && (
        <RecordPaymentModal
          apt={paymentModalApt}
          onClose={() => setPaymentModalApt(null)}
          onRecordPaid={handleRecordPaymentSubmit}
          onSaveUnpaidTab={handleSaveUnpaidTab}
          submitting={processingPayment === paymentModalApt.id}
        />
      )}

      <ManageNav bizId={id} />
    </div>
  );
}

function SummaryStat({ label, value, icon }: { label: string; value: string | number; icon?: React.ReactNode }) {
  return (
    <div className="col" style={{ gap: 1 }}>
      <div className="row gap-3 center-v bold" style={{ fontSize: 15, color: "var(--brand-800)" }}>{icon}{value}</div>
      <div className="tiny muted" style={{ fontSize: 10 }}>{label}</div>
    </div>
  );
}

function groupByDay(list: AppointmentRecord[]): [string, AppointmentRecord[]][] {
  const map = new Map<string, AppointmentRecord[]>();
  for (const apt of list) {
    const label = new Date(apt.scheduledForISO).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    if (!map.has(label)) map.set(label, []);
    map.get(label)!.push(apt);
  }
  return Array.from(map.entries());
}

