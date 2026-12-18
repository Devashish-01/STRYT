import { hasSellerFeature } from "@/lib/sellerFeatures";
import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AppBar, EmptyState, SafeImg, PullToRefreshIndicator } from "@/components/common";
import { inr } from "@/lib/format";
import { ListSkeleton, ErrorView } from "@/components/states";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useMessageUser } from "@/hooks/useMessageUser";
import { appointmentService, providerService, slotBlockService } from "@/services";
import { ownerVisibleCustomerName } from "@/services/engagement/appointmentService";
import { useQuery } from "@/hooks/useApi";
import { useProviderAppointments } from "@/features/provider-console/providerAppointments";
import type { AppointmentRecord, BlockedSlot, CancelledBy, PaymentMethod } from "@/types";
import ProviderManageNav from "./ProviderManageNav";
import { Calendar, Check, X as XIcon, Image as ImageIcon, Ban, Share2, CheckCircle2, AlertTriangle, IndianRupee, Package, MessageCircle, MapPin, Repeat } from "@/components/Icons";
import { visitOutcomeActions } from "@/lib/machines/appointment";
import { useApp } from "@/store";
import { dateKey, DEFAULT_WORKING_HOURS, parseTimeToMinutes } from "@/utils/availability";
import { copyText } from "@/lib/clipboard";
import DateStrip from "@/components/appointments/DateStrip";
import DayTimetable from "@/components/appointments/DayTimetable";
import DayFullnessBar from "@/components/appointments/DayFullnessBar";
import BlockSlotModal from "@/components/appointments/BlockSlotModal";
import WalkInModal from "@/components/appointments/WalkInModal";
import { PhotoPreviewModal } from "@/components/appointments/PhotoPreviewModal";
import { CancelAttributionNote } from "@/components/appointments/CancelAttributionNote";
import { AppointmentNote } from "@/components/appointments/AppointmentNote";
import { RecordPaymentModal } from "@/components/appointments/RecordPaymentModal";
import { PaymentStatusCard } from "@/components/PaymentStatusCard";
import { APPOINTMENT_STATUS_BADGE } from "@/lib/statusBadges";
import { haptics } from "@/lib/haptics";
import { resolvePackage, BUSINESS_PACKAGES } from "@/lib/businessPackages";
import { useI18n } from "@/lib/i18n";
import { errorMessage } from "@/lib/errorMessage";
import { AccessibleSheet } from "@/components/ui/AccessibleSheet";

type ConsoleTab = "TODAY" | "UPCOMING" | "HISTORY" | "CANCELLED";

// The provider's booking calendar — Day view (timetable + walk-in + block),
// Upcoming, History and Cancelled. Extracted from the old combined "Leads"
// screen so the daily driver is a top-level nav destination (see PROVIDER_DESIGN.md).
export default function ProviderJobs() {
  const { id = "" } = useParams();
  const { showToast } = useApp();
  const { t, tf } = useI18n();
  const nav = useNavigate();
  const messageUser = useMessageUser();
  const { data: p } = useQuery(() => providerService.get(id), [id], `provider:${id}`);

  const { data: aptsData, loading: aptsLoading, error: aptsError, refetch: refetchApts } = useProviderAppointments();
  const { data: blockedData, refetch: refetchBlocked } = useQuery<BlockedSlot[]>(
    () => slotBlockService.list(id),
    [id]
  );
  const { containerRef, pullDistance, refreshing, threshold } = usePullToRefresh<HTMLDivElement>(async () => {
    refetchApts();
    refetchBlocked();
  });

  // Tally once per data change instead of re-filtering the whole history for
  // every card. Must sit above the `!id` early return below — hooks can't run
  // conditionally.
  const rejectedClaimsByCustomer = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of aptsData ?? []) {
      if (a.paymentStatus === "REJECTED") m.set(a.customerId, (m.get(a.customerId) ?? 0) + 1);
    }
    return m;
  }, [aptsData]);
  const noShowsByCustomer = useMemo(() => {
    const m = new Map<string, number>();
    for (const a of aptsData ?? []) {
      if (a.status === "NO_SHOW") m.set(a.customerId, (m.get(a.customerId) ?? 0) + 1);
    }
    return m;
  }, [aptsData]);

  const [consoleTab, setConsoleTab] = useState<ConsoleTab>("UPCOMING");
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [activeApt, setActiveApt] = useState<AppointmentRecord | null>(null);
  const [actionType, setActionType] = useState<"ACCEPT" | "REJECT" | "CANCEL" | null>(null);
  const [responseNote, setResponseNote] = useState("");
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);
  const [noShowBusy, setNoShowBusy] = useState<string | null>(null);
  const [paymentAction, setPaymentAction] = useState<{ apt: AppointmentRecord; action: "CONFIRM" | "REJECT" } | null>(null);
  const [processingPayment, setProcessingPayment] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [blockModal, setBlockModal] = useState<{ date: Date; timeLabel: string | null } | null>(null);
  const [blockSubmitting, setBlockSubmitting] = useState(false);
  const [walkInModal, setWalkInModal] = useState<{ date: Date; timeLabel: string } | null>(null);
  const [walkInSubmitting, setWalkInSubmitting] = useState(false);
  const [paymentModalApt, setPaymentModalApt] = useState<AppointmentRecord | null>(null);

  if (!id) {
    return (
      <div className="screen">
        <AppBar title={t("pjob_title")} />
        <EmptyState emoji="⚠️" title={t("pjob_missing_provider")} text={t("pjob_missing_provider_text")} />
      </div>
    );
  }

  const appointments = aptsData ?? [];
  const blockedSlots = blockedData ?? [];
  // Same resolution the storefront and CatalogManager use, so the provider's
  // console calls a booking whatever the customer-facing page called it.
  const bizPackageKey = resolvePackage(p ?? {});
  const vocab = BUSINESS_PACKAGES[bizPackageKey].vocabulary;
  const nounPluralCap = vocab.nounPlural.charAt(0).toUpperCase() + vocab.nounPlural.slice(1);

  async function handleUpdateStatus() {
    if (!activeApt || !actionType) return;
    setUpdatingStatus(true);
    try {
      const newStatus = actionType === "ACCEPT" ? "ACCEPTED" : actionType === "REJECT" ? "REJECTED" : "CANCELLED";
      const cancelledBy: CancelledBy | undefined = actionType === "CANCEL" ? "OWNER" : undefined;
      await appointmentService.updateStatus(activeApt.id, newStatus, responseNote.trim() || undefined, cancelledBy);
      if (actionType === "ACCEPT") haptics.success(); else haptics.warning();
      showToast(
        actionType === "ACCEPT" ? `${vocab.nounCap} accepted! 📅`
        : actionType === "REJECT" ? `${vocab.nounCap} declined.`
        : `${vocab.nounCap} cancelled — customer has been notified.`
      );
      setActiveApt(null);
      setActionType(null);
      setResponseNote("");
      refetchApts();
    } catch (e) {
      const msg = errorMessage(e, "");
      if (/SLOT_FULL/i.test(msg) || /fully booked/i.test(msg)) {
        showToast(t("pjob_slot_taken"));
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
        showToast(t("pmon_payment_rejected"));
      }
      setPaymentAction(null);
      refetchApts();
    } catch (e: any){
      console.error("Payment action failed:", e);
      const errorMsg = e?.message || "Couldn't update payment status. Try again.";
      showToast(errorMsg);
    } finally {
      setProcessingPayment(null);
    }
  }

  // Count how many previous rejected UPI claims this customer has with this
  // provider — read off the tally built above, not a fresh scan per card.
  const rejectedClaimsCount = (customerId: string): number => rejectedClaimsByCustomer.get(customerId) ?? 0;
  const noShowCount = (customerId: string): number => noShowsByCustomer.get(customerId) ?? 0;

  async function handleRecordPaymentSubmit(apt: AppointmentRecord, method: PaymentMethod, amount: number) {
    setProcessingPayment(apt.id);
    try {
      await appointmentService.recordWalkInPayment(apt.id, method, amount);
      haptics.success();
      showToast(tf("bapt_payment_recorded", { amount: inr(amount), method }));
      refetchApts();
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
      refetchApts();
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

  /** The provider records how a job went: "Done" or "Didn't show up" (appointment_transition, 20261015). */
  async function markOutcome(apt: AppointmentRecord, outcome: "COMPLETED" | "NO_SHOW") {
    setNoShowBusy(apt.id);
    try {
      await appointmentService.updateStatus(apt.id, outcome);
      showToast(t(outcome === "NO_SHOW" ? "bapt_no_show" : "bapt_marked_done"));
      refetchApts();
    } catch {
      showToast(t("bapt_update_failed"));
    } finally {
      setNoShowBusy(null);
    }
  }

  async function confirmBlock(opts: { recurring: boolean; reason: string }) {
    if (!blockModal) return;
    setBlockSubmitting(true);
    try {
      if (opts.recurring) {
        await slotBlockService.blockRecurring(id, "PROVIDER", blockModal.date.getDay(), blockModal.timeLabel, opts.reason || undefined);
      } else {
        await slotBlockService.blockDate(id, "PROVIDER", dateKey(blockModal.date), blockModal.timeLabel, opts.reason || undefined);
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

  async function confirmWalkIn(opts: { name: string; phone: string; packageId?: string; packageName?: string; packagePrice?: number }) {
    if (!walkInModal) return;
    setWalkInSubmitting(true);
    try {
      const iso = new Date(walkInModal.date);
      const mins = parseTimeToMinutes(walkInModal.timeLabel);
      iso.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
      await appointmentService.createWalkIn({
        targetId: id,
        targetType: "PROVIDER",
        targetName: p?.displayName ?? "Provider",
        customerName: opts.name,
        customerPhone: opts.phone || undefined,
        scheduledForISO: iso.toISOString(),
        dateLabel: iso.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }),
        timeLabel: walkInModal.timeLabel,
        packageId: opts.packageId,
        packageName: opts.packageName,
        packagePrice: opts.packagePrice,
        targetPackageKey: bizPackageKey,
      });
      showToast(t("bapt_walkin_added"));
      setWalkInModal(null);
      refetchApts();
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
    const header = `📅 ${selectedDate.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })} — ${p?.displayName ?? "Bookings"}`;
    const text = `${header}\n\n${lines.length ? lines.join("\n") : "No bookings"}${revenue ? `\n\n💰 Revenue: ₹${revenue}` : ""}`;
    copyText(text).then((ok) => showToast(ok ? "Day summary copied — paste into WhatsApp" : "Couldn't copy"));
  }

  function renderAppointmentCard(apt: AppointmentRecord) {
    const repeatOffender = rejectedClaimsCount(apt.customerId);
    const repeatNoShow = noShowCount(apt.customerId);
    // When this provider collects payment at booking, Accept is gated on the
    // payment actually clearing.
    const requiresPaymentFirst = p?.paymentTiming === "AT_BOOKING" && apt.paymentStatus !== "PAID";
    const outcome = visitOutcomeActions(apt);
    return (
      <div key={apt.id} className="card col gap-10 queue-row-enter" style={{ padding: 14 }}>
        <div className="row between center-v">
          <div className="row gap-10 center-v">
            <SafeImg src={apt.customerAvatar} variant="avatar" style={{ width: 42, height: 42 }} />
            <div>
              <div className="row gap-6 center-v">
                <div className="bold small">{ownerVisibleCustomerName(apt)}</div>
                {apt.isWalkIn && <span className="badge badge-gray" style={{ fontSize: 9, padding: "1px 6px" }}>{t("bapt_walkin_badge")}</span>}
                {apt.isOutOfRange && <span className="badge badge-amber" style={{ fontSize: 9, padding: "1px 6px" }}>{t("bapt_out_of_radius_badge")}</span>}
              </div>
              <div className="tiny muted row gap-4 center-v" style={{ marginTop: 2 }}>
                <Calendar size={12} color="var(--brand-600)" /> {apt.dateLabel} at {apt.timeLabel}
              </div>
            </div>
            {!apt.isWalkIn && apt.customerId && (
              <button
                type="button"
                className="icon-btn"
                aria-label={`Message ${ownerVisibleCustomerName(apt)}`}
                title={t("pjob_message_client")}
                onClick={() => messageUser(
                  apt.customerId!,
                  p ? { type: "provider", id: p.id, name: p.displayName, avatar: p.avatar, ownerUserId: p.userId } : undefined,
                  { fromSeller: true },
                )}
              >
                <MessageCircle size={16} color="var(--brand-600)" />
              </button>
            )}
          </div>
          <div className="col gap-4" style={{ alignItems: "flex-end" }}>
            <span
              className={`badge ${APPOINTMENT_STATUS_BADGE[apt.status].cls}`}
              style={{ fontSize: 10, padding: "2px 8px" }}
            >
              {APPOINTMENT_STATUS_BADGE[apt.status].label}
            </span>
            {apt.paymentStatus === "PAID" && (
              <span className="badge badge-green" style={{ fontSize: 9, padding: "2px 7px" }}>{t("pjob_paid_badge")}</span>
            )}
          </div>
        </div>

        {(apt.packageName || apt.packagePrice) && (
          <div className="row gap-6 center-v" style={{ background: "var(--ink-50)", padding: "var(--space-xs)", borderRadius: 8 }}>
            <Package size={13} color="var(--brand-600)" />
            <span className="tiny semi" style={{ color: "var(--brand-700)" }}>
              {apt.packageName || "Booked service"}
              {apt.packagePrice ? ` • ₹${apt.packagePrice}` : ""}
              {(apt.partySize ?? 1) > 1 ? ` • 👥 ${apt.partySize} spots` : ""}
            </span>
          </div>
        )}

        {apt.isOutOfRange && apt.status === "PENDING" && (
          <div className="row gap-8 center-v" style={{ background: "var(--amber-50)", border: "1px solid var(--amber-200)", padding: "8px 10px", borderRadius: 8 }}>
            <MapPin size={15} color="var(--amber-800)" style={{ flexShrink: 0 }} />
            <div>
              <div className="tiny bold" style={{ color: "var(--amber-800)" }}>{t("bapt_out_of_radius_request")}</div>
              <div className="tiny" style={{ color: "var(--amber-900)", marginTop: 1 }}>
                Client booked from outside your standard radius. The calendar slot is not blocked until you accept.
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

        <AppointmentNote note={apt.notes} />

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
            Response: "{apt.responseNote}"
          </div>
        )}

        {(apt.status === "CANCELLED" || apt.status === "REJECTED") && (
          <CancelAttributionNote apt={apt} viewpoint="OWNER" />
        )}

        {(apt.paymentStatus === "UNPAID" || apt.paymentStatus === "REJECTED") && (apt.status === "ACCEPTED" || apt.status === "COMPLETED") && (
          <div className="card col gap-10" style={{ padding: "var(--space-sm)", background: "var(--ink-50)", border: "1px solid var(--ink-200)", borderRadius: 12, marginTop: 2 }}>
            <div className="row between center-v">
              <div className="tiny semi muted">Payment outstanding {apt.packagePrice || apt.paymentAmount ? `(${inr(apt.packagePrice ?? apt.paymentAmount ?? 0)})` : ""}</div>
              <span className="badge badge-amber" style={{ fontSize: 10 }}>{t("bapt_unpaid")}</span>
            </div>
            <div className="row gap-8">
              <button className="btn btn-green grow btn-sm" disabled={!!processingPayment} onClick={() => setPaymentModalApt(apt)}>
                <CheckCircle2 size={14} /> Record payment
              </button>
              {!apt.isWalkIn && (
                <button className="btn btn-outline grow btn-sm" style={{ color: "var(--amber-700)", borderColor: "var(--amber-200)" }} disabled={!!processingPayment} onClick={() => handleNudgePayment(apt)}>
                  🔔 Nudge
                </button>
              )}
            </div>
          </div>
        )}

        {apt.paymentStatus === "PENDING_CONFIRM" && repeatOffender > 0 && (
          <div className="row gap-6 center-v" style={{ background: "var(--red-50)", padding: "6px 10px", borderRadius: 8 }}>
            <AlertTriangle size={13} color="var(--red-600)" />
            <span className="tiny" style={{ color: "var(--red-600)" }}>
              This customer has {repeatOffender} previously rejected claim{repeatOffender > 1 ? "s" : ""} with you.
            </span>
          </div>
        )}

        <PaymentStatusCard
          paymentStatus={apt.paymentStatus}
          paymentMethod={apt.paymentMethod}
          paymentAmount={apt.paymentAmount}
          paymentReference={apt.paymentReference}
          claimantName={apt.customerName}
          viewerIsPayer={false}
          busy={processingPayment === apt.id}
          onConfirm={() => setPaymentAction({ apt, action: "CONFIRM" })}
          onReject={() => setPaymentAction({ apt, action: "REJECT" })}
        />

        {(apt.status === "PENDING" || apt.status === "ACCEPTED") && (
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

        {/* How the job went (lib/machines/appointment mirrors the server's rule). */}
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

  // Newest-created first across every tab — a fresh booking request needs
  // attention regardless of when it's scheduled for, so it shouldn't get
  // buried wherever its scheduled time happens to sort it.
  const upcomingList = appointments
    .filter((a) => a.status === "PENDING" || a.status === "ACCEPTED")
    .sort((a, c) => new Date(c.createdAtISO).getTime() - new Date(a.createdAtISO).getTime());

  const historyList = appointments
    .filter((a) => a.status === "COMPLETED" || a.status === "NO_SHOW")
    .sort((a, c) => new Date(c.createdAtISO).getTime() - new Date(a.createdAtISO).getTime());
  const historyGroups = groupByDay(historyList);

  const cancelledList = appointments
    .filter((a) => a.status === "CANCELLED" || a.status === "REJECTED")
    .sort((a, c) => new Date(c.createdAtISO).getTime() - new Date(a.createdAtISO).getTime());

  const packageOptions = (p?.catalog ?? []).map((item) => ({ id: item.id, name: item.name, price: item.salePrice ?? item.price }));

  return (
    <div className="screen with-nav">
      <AppBar
        title={nounPluralCap}
        subtitle={`Bookings for ${p?.displayName ?? "you"}`}
        right={
          <button type="button" className="icon-btn" onClick={() => nav(`/provider/${id}/manage/visits`)} aria-label={t("rv_title")} title={t("rv_title")}>
            <Repeat size={20} />
          </button>
        }
      />

      {/* Console tabs */}
      <div className="hscroll" style={{ paddingTop: 12, paddingBottom: 4 }}>
        {([["UPCOMING", `⏭️ Upcoming (${upcomingList.length})`], ["TODAY", "📅 Day view"], ["HISTORY", "🕘 History"], ["CANCELLED", `🚫 Cancelled (${cancelledList.length})`]] as const).map(([t, label]) => (
          <button key={t} className={`chip ${consoleTab === t ? "active" : ""}`} style={{ fontSize: 12 }} onClick={() => setConsoleTab(t)}>{label}</button>
        ))}
      </div>

      <div className="screen-scroll" ref={containerRef}>
        <PullToRefreshIndicator pullDistance={pullDistance} refreshing={refreshing} threshold={threshold} />
        {aptsLoading && <ListSkeleton count={3} />}
        {aptsError && <ErrorView error={aptsError} onRetry={refetchApts} />}

        {!aptsLoading && !aptsError && consoleTab === "TODAY" && (
          <div className="page-pad col gap-12" style={{ paddingTop: 8 }}>
            <DateStrip selectedDate={selectedDate} onSelect={setSelectedDate} appointments={appointments} blockedSlots={blockedSlots} daysBefore={7} daysAfter={30} />

            <div className="card col gap-10" style={{ padding: "var(--space-sm)", background: "var(--brand-50)", border: "1px solid var(--brand-100)" }}>
              <div className="row gap-14">
                <StatBlock label={t("bapt_booked")} value={bookedCount} />
                <StatBlock label={t("pending")} value={pendingCount} />
                <StatBlock label={t("bapt_blocked")} value={blockedCount} />
                {dayRevenue > 0 && <StatBlock label={t("bapt_revenue")} value={`₹${dayRevenue}`} icon={<IndianRupee size={12} />} />}
                <button className="icon-btn" style={{ marginLeft: "auto" }} title={t("bapt_copy_summary")} onClick={copyDaySummary}>
                  <Share2 size={15} />
                </button>
              </div>
              <DayFullnessBar date={selectedDate} availabilityNote={p?.availabilityNote || DEFAULT_WORKING_HOURS} appointments={appointments} blockedSlots={blockedSlots} />
            </div>

            <DayTimetable
              date={selectedDate}
              availabilityNote={p?.availabilityNote || DEFAULT_WORKING_HOURS}
              appointments={appointments}
              blockedSlots={blockedSlots}
              renderAppointment={renderAppointmentCard}
              onBlockSlot={(d, t) => setBlockModal({ date: d, timeLabel: t })}
              onUnblockSlot={unblock}
              onAddWalkIn={p && hasSellerFeature(p, "bookings") ? (d, t) => setWalkInModal({ date: d, timeLabel: t }) : undefined}
              onBlockWholeDay={() => setBlockModal({ date: selectedDate, timeLabel: null })}
              onUnblockWholeDay={unblock}
            />
          </div>
        )}

        {!aptsLoading && !aptsError && consoleTab === "UPCOMING" && (
          <div className="page-pad col gap-12" style={{ paddingTop: 12 }}>
            {upcomingList.length === 0 ? (
              <EmptyState emoji="📅" title={`No upcoming ${vocab.nounPlural}`} text={t("bapt_new_bookings_here")} />
            ) : (
              upcomingList.map(renderAppointmentCard)
            )}
          </div>
        )}

        {!aptsLoading && !aptsError && consoleTab === "HISTORY" && (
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

        {!aptsLoading && !aptsError && consoleTab === "CANCELLED" && (
          <div className="page-pad col gap-12" style={{ paddingTop: 12 }}>
            {cancelledList.length === 0 ? (
              <EmptyState emoji="🚫" title={t("bapt_no_cancelled")} text={`Cancelled and declined ${vocab.nounPlural} will appear here.`} />
            ) : (
              cancelledList.map((apt) => (
                <div key={apt.id} className="card col gap-8 queue-row-enter" style={{ padding: 14, opacity: apt.cancelledBy === "CUSTOMER" ? 0.75 : 1 }}>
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
                    <span className={`badge ${APPOINTMENT_STATUS_BADGE[apt.status].cls}`} style={{ fontSize: 10 }}>{APPOINTMENT_STATUS_BADGE[apt.status].label}</span>
                  </div>
                  <CancelAttributionNote apt={apt} viewpoint="OWNER" />
                </div>
              ))
            )}
          </div>
        )}

        <div style={{ height: 16 }} />
      </div>

      {/* Response Note Modal */}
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
                ? `Add a reason for cancelling ${activeApt.customerName}'s appointment (the customer will see this).`
                : `Add an optional note to send back to ${activeApt.customerName}.`}
            </div>
            <textarea
              className="input"
              rows={3}
              placeholder={
                actionType === "ACCEPT" ? "e.g. See you then! Please keep your gate open."
                : actionType === "REJECT" ? "e.g. Sorry, booked for emergency repairs."
                : "e.g. Sorry, I need to reschedule — please rebook at your convenience."
              }
              value={responseNote}
              onChange={(e) => setResponseNote(e.target.value)}
              style={{ fontSize: 13, padding: 10 }}
            />
            <div className="row gap-8 end">
              <button className="btn btn-ghost btn-sm" disabled={updatingStatus} onClick={() => { setActiveApt(null); setActionType(null); }}>{t("back_word")}</button>
              <button
                className={`btn btn-sm ${actionType === "ACCEPT" ? "btn-green" : "btn-primary"}`}
                style={actionType === "CANCEL" ? { background: "var(--red-600)", color: "var(--white)" } : undefined}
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
                className={`btn btn-sm ${paymentAction.action === "CONFIRM" ? "btn-green" : ""}`}
                style={paymentAction.action === "REJECT" ? { background: "var(--red-600)", color: "var(--white)" } : undefined}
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
      {blockModal && (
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
      {walkInModal && (
        <WalkInModal
          date={walkInModal.date}
          timeLabel={walkInModal.timeLabel}
          packages={packageOptions}
          submitting={walkInSubmitting}
          onConfirm={confirmWalkIn}
          onClose={() => setWalkInModal(null)}
        />
      )}

      {/* Photo Fullscreen Preview Modal */}
      {previewPhoto && <PhotoPreviewModal src={previewPhoto} onClose={() => setPreviewPhoto(null)} />}

      {paymentModalApt && (
        <RecordPaymentModal
          apt={paymentModalApt}
          onClose={() => setPaymentModalApt(null)}
          onRecordPaid={handleRecordPaymentSubmit}
          onSaveUnpaidTab={handleSaveUnpaidTab}
          submitting={processingPayment === paymentModalApt.id}
        />
      )}

      <ProviderManageNav pid={id} />
    </div>
  );
}

function StatBlock({ label, value, icon }: { label: string; value: string | number; icon?: React.ReactNode }) {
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
