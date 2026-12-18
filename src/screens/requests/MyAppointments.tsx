import { termsFromBusiness, type DeliveryTerms } from "@/lib/deliveryTerms";
import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { AppBar, EmptyState, PullToRefreshIndicator } from "@/components/common";
import { BookingAppointmentCard } from "@/components/appointments/BookingAppointmentCard";
import { NoAppointmentsIllustration } from "@/components/illustrations";
import { appointmentService, businessService, providerService } from "@/services";
import { resolvePaymentUpiId } from "@/services/engagement/upiDestination";
import { useQueryWithRealtime } from "@/hooks/useApi";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { ListSkeleton, ErrorView } from "@/components/states";
import { useApp } from "@/store";
import type { AppointmentRecord, CatalogItem } from "@/types";
import { AppointmentSheet, type BookingPackage } from "@/components/AppointmentSheet";
import { evaluateProviderAvailability, DEFAULT_WORKING_HOURS } from "@/utils/availability";
import { Plus, Store, ChevronRight, Repeat } from "@/components/Icons";
import { PaymentSheet } from "@/components/PaymentSheet";
import TargetReviewSheet from "@/components/TargetReviewSheet";
import { PhotoPreviewModal } from "@/components/appointments/PhotoPreviewModal";
import { CompactOrderCard } from "@/components/appointments/CompactOrderCard";
import { isLiveOrder, isOrderActivity } from "@/lib/orderLists";
import { summarizeLines } from "@/lib/orderLines";
import { loadDismissedCards, persistDismissedCards } from "@/lib/dismissedCards";
import { haptics } from "@/lib/haptics";
import { resolvePackage, BUSINESS_PACKAGES, PACKAGE_KEYS, type BusinessPackageKey } from "@/lib/businessPackages";
import { useI18n } from "@/lib/i18n";
import { formatDate } from "@/lib/format";
import { errorMessage } from "@/lib/errorMessage";
import { indiaBusinessDate } from "@/lib/dayNumber";

// A booking counts as "upcoming" while it is still live (in progress). Once completed, delivered, or cancelled, it moves to Past.
function isUpcoming(a: AppointmentRecord): boolean {
  return isLiveOrder(a);
}

// Formats an appointment date relative to today (Today, Tomorrow, Yesterday, or short localized date).
function formatAppointmentDate(
  apt: AppointmentRecord,
  lang: string,
  t: (k: string) => string
): string {
  if (!apt.scheduledForISO) return apt.dateLabel || "";
  const d = new Date(apt.scheduledForISO);
  if (isNaN(d.getTime())) return apt.dateLabel || "";

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const targetDate = new Date(d);
  targetDate.setHours(0, 0, 0, 0);

  const diffDays = Math.round((targetDate.getTime() - startOfToday.getTime()) / 86400000);
  if (diffDays === 0) return t("today_word");
  if (diffDays === 1) return t("tomorrow_word");
  if (diffDays === -1) return t("yesterday_word");

  return formatDate(apt.scheduledForISO, lang, { weekday: "short", month: "short", day: "numeric" });
}

// Payment can be claimed/tracked at any of these stages: PENDING (seller may
// require payment before accepting), ACCEPTED (the normal pay-around-service
// case), or COMPLETED (an accepted appointment auto-completes once its slot
// passes — the payment step must not vanish just because that ran).
function isPayable(status: AppointmentRecord["status"]): boolean {
  return status === "PENDING" || status === "ACCEPTED" || status === "COMPLETED";
}

// Mirrors the server's own rule: appointment_transition allows a CUSTOMER
// cancel only from PENDING/ACCEPTED, and for delivery orders, once ACCEPTED
// and in fulfillment, the database strictly blocks cancellation with
// DELIVERY_IN_PROGRESS.
function canCustomerModify(a: AppointmentRecord): boolean {
  if (a.fulfillmentType === "DELIVERY" && a.status === "ACCEPTED") {
    return false;
  }
  return a.status === "PENDING" || a.status === "ACCEPTED";
}

// A booking that can still be paid: payable (PENDING/ACCEPTED/COMPLETED),
// not yet PAID, and not in a dead-end state (cancelled/declined/no-show).
function isUnpaidActionable(a: AppointmentRecord): boolean {
  if (!isPayable(a.status)) return false;
  if (a.status === "CANCELLED" || a.status === "REJECTED" || a.status === "NO_SHOW") return false;
  return (a.paymentStatus ?? "UNPAID") !== "PAID";
}

// The Dismiss affordance lets customers dismiss old unpaid cards from their Past tab.
function isDismissible(a: AppointmentRecord): boolean {
  return isUnpaidActionable(a) && !isUpcoming(a);
}

// Each row snapshots the target's package at booking time (see the
// target_package_key migration) — so a row keeps whatever wording it was
// booked with even if the business later changes package. No stored key
// (legacy rows, or the QR self-pay walk-in path) reads as "generic", i.e.
// today's exact "appointment" wording.
function vocabForRow(apt: AppointmentRecord) {
  const key = apt.targetPackageKey;
  const resolved = key && (PACKAGE_KEYS as string[]).includes(key) ? (key as BusinessPackageKey) : "generic";
  return BUSINESS_PACKAGES[resolved].vocabulary;
}

function refreshOrderItems(appointment: AppointmentRecord, catalog: readonly CatalogItem[]): AppointmentRecord {
  if (!appointment.items?.length) {
    if (appointment.packageId === "cart") throw new Error("Open the shop to choose the items again.");
    return appointment;
  }
  const lines = appointment.items.map((line) => {
    const item = catalog.find((entry) => entry.id === line.catalogItemId);
    if (!item || item.stockStatus === "OUT_OF_STOCK" ||
        (item.inventoryType === "FINITE" && item.quantity != null && item.quantity < line.quantity)) {
      throw new Error(`${line.name} is no longer available in that quantity. Open the shop to choose another item.`);
    }
    return { ...line, name: item.name, price: item.salePrice ?? item.price };
  });
  return { ...appointment, items: lines, packageName: summarizeLines(lines) };
}

interface RebookTarget {
  apt: AppointmentRecord;
  mode: "RESCHEDULE" | "AGAIN";
  availabilityNote?: string;
  packages: BookingPackage[];
  availableNow: boolean;
  // Carried from the target so an AT_BOOKING seller can still collect (incl. a
  // deposit) on a reschedule / book-again — the sheet got none of these before.
  paymentTiming?: "AT_BOOKING" | "AT_APPOINTMENT";
  payeeUpiId?: string | null;
  depositPercent?: number;
  // Delivery opt-in carried from the target so a re-booked delivery order can
  // still be a delivery order. Always false/null for providers.
  deliveryEnabled?: boolean;
  deliveryTime?: string | null;
  deliveryTerms?: DeliveryTerms;
  shopLat?: number | null;
  shopLng?: number | null;
  shopReachKm?: number | null;
  // The target's CURRENT resolved package (freshest info — may differ from
  // apt.targetPackageKey if the owner has changed it since the original
  // booking). Drives the sheet's own wording; a plain re-create (Book again)
  // stamps the new row with this, while a reschedule's row keeps the
  // ORIGINAL snapshot server-side regardless (same purchase, just retimed).
  targetPackageKey: BusinessPackageKey;
}

export default function MyAppointments() {
  const nav = useNavigate();
  const { user, showToast } = useApp();
  const { t, tf, lang } = useI18n();
  const [tab, setTab] = useState<"UPCOMING" | "PAST">("UPCOMING");
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [rebook, setRebook] = useState<RebookTarget | null>(null);
  const [loadingTarget, setLoadingTarget] = useState<string | null>(null);
  const [payingApt, setPayingApt] = useState<AppointmentRecord | null>(null);
  const [payBizUpiId, setPayBizUpiId] = useState<string | null>(null);
  const [payDepositPercent, setPayDepositPercent] = useState<number | undefined>(undefined);
  const [cancelReason, setCancelReason] = useState("");
  const [loadingPay, setLoadingPay] = useState<string | null>(null);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(loadDismissedCards);
  const [cancelConfirm, setCancelConfirm] = useState<AppointmentRecord | null>(null);
  const [reviewingApt, setReviewingApt] = useState<AppointmentRecord | null>(null);

  const { data, loading, error, refetch } = useQueryWithRealtime<AppointmentRecord[]>(
    () => appointmentService.listForCustomer(user.id),
    "appointments",
    [user.id],
    user.id ? `customer_user_id=eq.${user.id}` : undefined
  );

  const { upcomingList, pastList, ordersUpcomingCount, ordersTotalCount } = useMemo(() => {
    const all = data ?? [];
    const bookings = all.filter((a) => !isOrderActivity(a));
    const storeOrders = all.filter(isOrderActivity);

    // Upcoming = still-live scheduled bookings/services (slot is ahead of now, status PENDING or ACCEPTED).
    // Store orders live in My Deals → Store Orders.
    const upcoming = bookings
      .filter((a) => isUpcoming(a))
      .sort((a, b) => new Date(a.scheduledForISO).getTime() - new Date(b.scheduledForISO).getTime());

    // Past = all bookings whose slot time has passed or that are COMPLETED/CANCELLED/REJECTED/NO_SHOW.
    const past = bookings
      .filter((a) => !isUpcoming(a) && !dismissedIds.has(a.id))
      .sort((a, b) => new Date(b.scheduledForISO).getTime() - new Date(a.scheduledForISO).getTime());

    return {
      upcomingList: upcoming,
      pastList: past,
      ordersUpcomingCount: storeOrders.filter(isLiveOrder).length,
      ordersTotalCount: storeOrders.length,
    };
  }, [data, dismissedIds]);
  const list = tab === "UPCOMING" ? upcomingList : pastList;
  const upcomingCount = upcomingList.length;

  const { containerRef, pullDistance, refreshing, threshold } = usePullToRefresh<HTMLDivElement>(refetch);

  async function cancel(apt: AppointmentRecord) {
    const reason = cancelReason.trim();
    setCancelConfirm(null);
    setCancelReason("");
    setCancelling(apt.id);
    try {
      await appointmentService.updateStatus(apt.id, "CANCELLED", reason || undefined, "CUSTOMER");
      haptics.warning();
      showToast(`${vocabForRow(apt).nounCap} cancelled`);
      refetch();
    } catch (e) {
      // Once the rider has the order the server refuses a cancel; say so instead of "try again", which can never work.
      showToast(/DELIVERY_IN_PROGRESS/i.test(errorMessage(e, "")) ? t("apt_err_with_rider") : "Couldn't cancel. Try again.");
      refetch();
    } finally {
      setCancelling(null);
    }
  }

  // Local-only hide for a stuck unpaid card. Makes NO server change — the
  // booking is untouched; it just disappears from this device's lists
  // (persisted, so it stays gone across reloads).
  function dismissCard(apt: AppointmentRecord) {
    setDismissedIds((prev) => {
      const next = new Set(prev).add(apt.id);
      persistDismissedCards(next);
      return next;
    });
    showToast(`${vocabForRow(apt).nounCap} dismissed`);
  }

  // Load the target's live hours + packages, then open the booking sheet.
  async function openRebook(apt: AppointmentRecord, mode: "RESCHEDULE" | "AGAIN") {
    setLoadingTarget(apt.id);
    try {
      if (apt.targetType === "BUSINESS") {
        const b = await businessService.get(apt.targetId);
        if (!b) throw new Error("Shop unavailable");
        const availableNow = evaluateProviderAvailability(b.hours, b.isAvailableNow, b.availableUntil).isOpenNow;
        setRebook({
          apt: mode === "AGAIN" ? refreshOrderItems(apt, b.catalog ?? []) : apt,
          mode,
          availabilityNote: b.hours || DEFAULT_WORKING_HOURS,
          packages: (b.catalog ?? []).map((it) => ({ id: it.id, name: it.name, price: it.salePrice ?? it.price })),
          availableNow,
          paymentTiming: b.paymentTiming,
          payeeUpiId: b.upiId ?? null,
          depositPercent: (b as any).depositPercent,
          deliveryEnabled: b.deliveryEnabled ?? false,
          deliveryTime: b.deliveryTime ?? null,
          deliveryTerms: termsFromBusiness(b),
          shopLat: b.lat,
          shopLng: b.lng,
          shopReachKm: b.broadcastRadius,
          targetPackageKey: resolvePackage(b),
        });
      } else {
        const p = await providerService.get(apt.targetId);
        if (!p) throw new Error("Provider unavailable");
        const availableNow = evaluateProviderAvailability(p.availabilityNote, p.isAvailableNow, p.availableUntil).isOpenNow;
        setRebook({
          apt: mode === "AGAIN" ? refreshOrderItems(apt, p.catalog ?? []) : apt,
          mode,
          availabilityNote: p.availabilityNote,
          packages: (p.catalog ?? []).map((it) => ({ id: it.id, name: it.name, price: it.salePrice ?? it.price })),
          availableNow,
          paymentTiming: p.paymentTiming,
          payeeUpiId: p.upiId ?? null,
          depositPercent: (p as any).depositPercent,
          deliveryEnabled: false,
          deliveryTime: null,
          targetPackageKey: resolvePackage(p),
        });
      }
    } catch (e) {
      showToast(errorMessage(e, "Couldn't open booking. Try again."));
    } finally {
      setLoadingTarget(null);
    }
  }

  async function openPay(apt: AppointmentRecord) {
    setLoadingPay(apt.id);
    try {
      const [resolvedUpi, listing] = await Promise.all([
        resolvePaymentUpiId({
          targetType: apt.targetType,
          targetId: apt.targetId,
          contextType: "APPOINTMENT",
          contextId: apt.id,
        }),
        apt.targetType === "BUSINESS" ? businessService.get(apt.targetId) : providerService.get(apt.targetId),
      ]);
      const upiId = resolvedUpi ?? listing?.upiId ?? null;
      const deposit = (listing as any)?.depositPercent;
      setPayBizUpiId(upiId);
      setPayDepositPercent(deposit);
      setPayingApt(apt);
    } catch {
      showToast("Couldn't load payment info. Try again.");
    } finally {
      setLoadingPay(null);
    }
  }

  // Reschedule is now atomic on the server (reschedule_appointment cancels the
  // original and creates the new booking in a single transaction), so there's
  // no separate client-side cancel to run — which is what used to strand two
  // live bookings when that best-effort cancel silently failed.
  function handleBooked() {
    // Reschedule is atomic server-side, so there's nothing to reconcile — but
    // Book Again is launched from Past, and its result lands in Upcoming. Move
    // the customer to where their new booking actually is.
    if (rebook?.mode === "AGAIN") {
      setTab("UPCOMING");
      showToast("Booked — find it under Upcoming");
    }
  }

  return (
    <div className="screen screen-boxed">
      {/* Feedback #14 — there was no way to START a booking from this page,
          only to review existing ones. A customer can't create an appointment
          out of thin air (slots belong to a shop or provider), so "book" means
          "go find who you want to book with" — Explore is the honest target,
          not a form. */}
      <AppBar
        title={t("bookings_and_services")}
        subtitle={t("my_appointments_subtitle")}
        right={
          <div className="row gap-4">
            <button type="button" className="icon-btn" onClick={() => nav("/visits")} aria-label={t("rv_title")} title={t("rv_title")}>
              <Repeat size={20} />
            </button>
            <button className="icon-btn" onClick={() => nav("/explore")} aria-label={t("book_new_appointment")} title={t("book_an_appointment")}>
              <Plus size={20} />
            </button>
          </div>
        }
      />

      {ordersUpcomingCount > 0 && (
        <div className="page-pad" style={{ paddingTop: 8, paddingBottom: 0 }}>
          <button
            type="button"
            className="card row between center-v"
            style={{
              padding: "10px 14px",
              background: "var(--brand-50)",
              border: "1px solid var(--brand-200)",
              borderRadius: 12,
              width: "100%",
              textAlign: "left",
              cursor: "pointer",
            }}
            onClick={() => nav("/agreements?section=orders&tab=active")}
          >
            <div className="row gap-8 center-v">
              <span>🛍️</span>
              <span className="tiny semi" style={{ color: "var(--brand-900)" }}>
                You have {ordersUpcomingCount} active store {ordersUpcomingCount === 1 ? "order" : "orders"} · {t("track_in_my_deals")}
              </span>
            </div>
            <ChevronRight size={16} color="var(--brand-600)" />
          </button>
        </div>
      )}

      {/* Upcoming / Past tabs */}
      <div className="hscroll" style={{ paddingTop: 10, paddingBottom: 6 }}>
        <button className={`chip ${tab === "UPCOMING" ? "active" : ""}`} onClick={() => setTab("UPCOMING")}>
          {t("upcoming_tab")}{upcomingCount > 0 ? ` (${upcomingCount})` : ""}
        </button>
        <button className={`chip ${tab === "PAST" ? "active" : ""}`} onClick={() => setTab("PAST")}>
          {t("past_cancelled_tab")}
        </button>
      </div>

      <div ref={containerRef} className="screen-scroll">
        <PullToRefreshIndicator pullDistance={pullDistance} refreshing={refreshing} threshold={threshold} />
        {loading && <ListSkeleton count={3} type="appointment" />}
        {error && <ErrorView error={error} onRetry={refetch} />}
        {data && (
          <div className="page-pad col gap-12" style={{ paddingTop: 8 }}>
            {list.length === 0 ? (
              <EmptyState
                illustration={<NoAppointmentsIllustration />}
                emoji="📅"
                title={tab === "UPCOMING" ? t("no_upcoming_appointments") : t("nothing_here_yet")}
                text={tab === "UPCOMING" ? t("book_slot_shows_here") : t("past_bookings_appear_here")}
                action={
                  <div className="col gap-8 center" style={{ width: "100%" }}>
                    {tab === "UPCOMING" && (
                      <button className="btn btn-primary row gap-6 center" onClick={() => nav("/explore")}>
                        <Store size={16} /> {t("find_place_to_book")}
                      </button>
                    )}
                    {ordersTotalCount > 0 && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm row gap-6 center"
                        style={{ color: "var(--brand-700)" }}
                        onClick={() => nav(`/agreements?section=orders&tab=${ordersUpcomingCount > 0 ? "active" : "completed"}`)}
                      >
                        <span>🛍️ {t("orders_and_deliveries")} ({ordersTotalCount}) · {t("view_in_my_deals")}</span>
                        <ChevronRight size={14} />
                      </button>
                    )}
                  </div>
                }
              />
            ) : (
              list.map((apt) => {
                if (tab === "PAST") {
                  return (
                    <CompactOrderCard
                      key={apt.id}
                      apt={apt}
                      onRebook={(a) => openRebook(a, "AGAIN")}
                      onReview={(a) => setReviewingApt(a)}
                      onPay={(a) => openPay(a)}
                      onDismiss={isDismissible(apt) ? (a) => dismissCard(a) : undefined}
                      onPreviewPhoto={(url) => setPreviewPhoto(url)}
                    />
                  );
                }

                const busy = cancelling === apt.id || loadingTarget === apt.id;
                const payable = isPayable(apt.status);
                return (
                  <BookingAppointmentCard
                    key={apt.id}
                    apt={apt}
                    dateDisplay={formatAppointmentDate(apt, lang, t)}
                    todayBusinessDate={indiaBusinessDate()}
                    tab={tab}
                    payable={payable}
                    canModify={canCustomerModify(apt)}
                    isDismissible={isDismissible(apt)}
                    busy={busy}
                    cancelling={cancelling === apt.id}
                    openingTarget={loadingTarget === apt.id}
                    loadingPay={loadingPay === apt.id}
                    onPay={(a) => openPay(a)}
                    onCancel={(a) => setCancelConfirm(a)}
                    onReschedule={(a) => openRebook(a, "RESCHEDULE")}
                    onBookAgain={(a) => openRebook(a, "AGAIN")}
                    onReview={(a) => setReviewingApt(a)}
                    onDismiss={(a) => dismissCard(a)}
                    onPreviewPhoto={(url) => setPreviewPhoto(url)}
                    onNavigateProfile={(route) => nav(route)}
                  />
                );
              })
            )}
          </div>
        )}

        <div style={{ height: 20 }} />
      </div>

      {/* Reschedule / Book-again sheet */}
      {rebook && (
        <AppointmentSheet
          targetId={rebook.apt.targetId}
          targetName={rebook.apt.targetName}
          targetType={rebook.apt.targetType}
          availabilityNote={rebook.availabilityNote}
          packages={rebook.packages}
          items={rebook.apt.items}
          availableNow={rebook.availableNow}
          initialPackage={
            rebook.apt.packageId || rebook.apt.packageName
              ? (rebook.mode === "AGAIN" && rebook.packages.find((p) => p.id === rebook.apt.packageId || p.name === rebook.apt.packageName)) || {
                  id: rebook.apt.packageId || "pkg_custom",
                  name: rebook.apt.packageName || "",
                  price: rebook.apt.packagePrice ?? 0,
                }
              : undefined
          }
          initialNotes={rebook.apt.notes ?? undefined}
          originalPhotoUrl={rebook.mode === "RESCHEDULE" ? rebook.apt.photoUrl : undefined}
          paymentTiming={rebook.paymentTiming}
          payeeUpiId={rebook.payeeUpiId}
          depositPercent={rebook.depositPercent}
          deliveryEnabled={rebook.deliveryEnabled}
          deliveryTime={rebook.deliveryTime}
          deliveryTerms={rebook.deliveryTerms}
          shopLat={rebook.shopLat}
          shopLng={rebook.shopLng}
          shopReachKm={rebook.shopReachKm}
          initialFulfillmentType={rebook.apt.fulfillmentType === "DELIVERY" ? "DELIVERY" : "IN_STORE"}
          initialPartySize={rebook.apt.partySize ?? 1}
          rescheduledFromId={rebook.mode === "RESCHEDULE" ? rebook.apt.id : undefined}
          rescheduledFromLabel={rebook.mode === "RESCHEDULE" ? { dateLabel: formatAppointmentDate(rebook.apt, lang, t), timeLabel: rebook.apt.timeLabel } : undefined}
          vocabulary={BUSINESS_PACKAGES[rebook.targetPackageKey].vocabulary}
          targetPackageKey={rebook.targetPackageKey}
          onBooked={handleBooked}
          onClose={() => { setRebook(null); refetch(); }}
        />
      )}

      {/* Payment sheet */}
      {payingApt && (
        <PaymentSheet
          appointment={payingApt}
          businessUpiId={payBizUpiId}
          businessName={payingApt.targetName}
          depositPercent={payDepositPercent}
          vocabulary={vocabForRow(payingApt)}
          onPaid={refetch}
          onViewStatus={() => { setPayingApt(null); setPayBizUpiId(null); }}
          onOpenSupport={() => { setPayingApt(null); setPayBizUpiId(null); nav("/support?tab=contact"); }}
          onClose={() => { setPayingApt(null); setPayBizUpiId(null); }}
        />
      )}

      {/* Cancel confirmation */}
      {cancelConfirm && (
        <div className="overlay" onClick={() => { setCancelConfirm(null); setCancelReason(""); }}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-grab" />
            <h2 className="h2" style={{ marginBottom: 6 }}>{tf("cancel_this_noun", { noun: vocabForRow(cancelConfirm).noun })}</h2>
            <p className="small muted" style={{ marginBottom: "var(--space-md)", lineHeight: 1.5 }}>
              {tf("will_be_notified", { name: cancelConfirm.targetName })}
              {cancelConfirm.paymentStatus === "PAID" && t("already_paid_refund_notice")}
            </p>
            {cancelConfirm.paymentStatus === "PENDING_CONFIRM" && (
              <div
                className="tiny"
                style={{ background: "var(--amber-50)", border: "1px solid var(--amber-200)", color: "var(--amber-800)", padding: "8px 10px", borderRadius: 10, marginBottom: "var(--space-sm)", lineHeight: 1.5 }}
              >
                ⚠️ Your payment is still waiting to be confirmed. Cancelling now won't withdraw it — settle the refund directly with {cancelConfirm.targetName}.
              </div>
            )}
            <label htmlFor="myappointments-cancel-reason" className="tiny semi muted" style={{ display: "block", marginBottom: 4 }}>
              Reason (optional — they'll see this)
            </label>
            <textarea id="myappointments-cancel-reason"
              className="input"
              rows={2}
              maxLength={300}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Something came up…"
              style={{ width: "100%", marginBottom: "var(--space-md)", resize: "vertical" }}
            />
            <div className="col gap-8">
              <button className="btn btn-block" style={{ background: "var(--red-500)", color: "var(--white)" }} onClick={() => cancel(cancelConfirm)}>
                {t("yes_cancel")}
              </button>
              <button className="btn btn-ghost btn-block" onClick={() => { setCancelConfirm(null); setCancelReason(""); }}>{tf("keep_noun", { noun: vocabForRow(cancelConfirm).noun })}</button>
            </div>
          </div>
        </div>
      )}

      {/* Photo Preview Modal */}
      {previewPhoto && <PhotoPreviewModal src={previewPhoto} onClose={() => setPreviewPhoto(null)} />}

      {/* Rate & Review Sheet */}
      {reviewingApt && (
        <TargetReviewSheet
          targetType={reviewingApt.targetType === "PROVIDER" ? "PROVIDER" : "BUSINESS"}
          targetId={reviewingApt.targetId}
          targetName={reviewingApt.targetName}
          onSubmit={async (rating, comment) => {
            if (reviewingApt.targetType === "PROVIDER") {
              await providerService.addReview(reviewingApt.targetId, rating, comment);
            } else {
              await businessService.addReview(reviewingApt.targetId, rating, comment);
            }
            refetch();
          }}
          onClose={() => setReviewingApt(null)}
        />
      )}
    </div>
  );
}
