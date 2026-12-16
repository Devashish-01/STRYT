import { useState } from "react";
import { PaymentMethodPanel } from "@/components/PaymentMethodPanel";
import { PaymentClaimStatusBanner } from "@/components/PaymentClaimStatusBanner";
import { usePaymentClaimController } from "@/hooks/usePaymentClaimController";
import { useResolvedPaymentUpi } from "@/hooks/useResolvedPaymentUpi";
import { inr } from "@/lib/format";
import { summarizeLines } from "@/lib/orderLines";
import { CalendarClock, IndianRupee, ChevronRight, Package } from "@/components/Icons";
import { useI18n } from "@/lib/i18n";
import { appointmentService } from "@/services";
import { DELIVERY_AGENT_ENABLED } from "@/lib/features";
import { useApp } from "@/store";
import { useMyDayNo } from "@/hooks/useMyDayNo";
import { upiOrderNote } from "@/lib/dayNumber";
import { haptics } from "@/lib/haptics";
import type { AppointmentRecord, PaymentMethod } from "@/types";

interface CartCheckoutSheetProps {
  businessId: string;
  businessName: string;
  businessUpiId?: string | null;
  itemCount: number;
  total: number;
  /** Human-readable order summary, e.g. "Chai x2, Samosa x1". */
  summary: string;
  items: AppointmentRecord["items"];
  /** Gate "Buy in place" when commerce pickup or digital payments are unavailable. */
  canBuyInPlace?: boolean;
  /** Gate scheduled pickup booking when store pickup is unavailable. */
  canPickupLater?: boolean;
  /** Switch to the scheduled-booking flow (the existing AppointmentSheet). */
  onSchedule: () => void;
  /** Only passed when this shop offers home delivery (and delivery is switched on): opens the order sheet with delivery already chosen. */
  onDelivery?: () => void;
  /** Fired after a successful direct purchase. */
  onPaid: () => void;
  onViewStatus?: () => void;
  onOpenSupport?: () => void;
  onClose: () => void;
}

/**
 * The fork after tapping the cart: buy it now (commerce listings only),
 * deliver, or book a pickup/visit slot.
 */
export default function CartCheckoutSheet({
  businessId, businessName, businessUpiId,
  itemCount, total, summary, items,
  canBuyInPlace = true,
  canPickupLater = true,
  onSchedule, onDelivery, onPaid, onViewStatus, onOpenSupport, onClose,
}: CartCheckoutSheetProps) {
  const { user } = useApp();
  const { t } = useI18n();
  const [mode, setMode] = useState<"choose" | "pay">("choose");
  const dayNo = useMyDayNo(businessId, mode === "pay");
  const resolvedUpiId = useResolvedPaymentUpi({
    initialUpiId: businessUpiId,
    targetType: "BUSINESS",
    targetId: businessId,
    contextType: "WALK_IN",
    enabled: mode === "pay",
  });

  const packageName = items && items.length > 0 ? summarizeLines(items) : summary;

  const claimCtrl = usePaymentClaimController({
    userId: user?.id,
    draftKey: `cart:${businessId}`,
    targetId: businessId,
    targetType: "BUSINESS",
    operation: "RETAIL_PICKUP",
    submitFn: async ({ clientClaimId, method, reference }) => {
      const row = await appointmentService.createWalkInPayment({
        targetId: businessId,
        packageName,
        packagePrice: total,
        method,
        reference,
        items,
        operation: "RETAIL_PICKUP",
        clientClaimId,
      });
      return {
        id: row.id,
        paymentStatus: row.paymentStatus,
        paymentMethod: row.paymentMethod,
        paymentAmount: row.paymentAmount,
      };
    },
    reconcileFn: async (clientClaimId) => {
      try {
        const found = await appointmentService.findByClientClaimId(clientClaimId);
        if (found) {
          return {
            outcome: "FOUND",
            record: {
              id: found.id,
              paymentStatus: found.paymentStatus,
              paymentMethod: found.paymentMethod,
              paymentAmount: found.paymentAmount,
            },
          };
        }
        return { outcome: "NOT_FOUND" };
      } catch {
        return { outcome: "UNREACHABLE" };
      }
    },
    onSaved: () => {
      haptics.success();
      onPaid();
    },
  });

  async function submitPayment(method: PaymentMethod, reference: string | null) {
    await claimCtrl.submitClaim(method, reference, {
      amount: total,
      packageName,
      items,
    });
  }

  function handleRetrySavedDraft() {
    if (!claimCtrl.lastMethod) return;
    void submitPayment(claimCtrl.lastMethod, claimCtrl.retainedReference || null);
  }

  return (
    <div className="overlay" onClick={() => { if (!claimCtrl.isBusy) onClose(); }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={mode === "choose" ? "How would you like this?" : "Pay now"}
        className="sheet col gap-14"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-grab" />

        <div>
          <h3 className="bold h2">{mode === "choose" ? "How would you like this?" : "Pay now"}</h3>
          <p className="small muted" style={{ marginTop: 3 }}>
            {itemCount} item{itemCount > 1 ? "s" : ""} · {inr(total)}
          </p>
        </div>

        {mode === "choose" ? (
          <div className="col gap-10">
            {canBuyInPlace && (
              <button
                type="button"
                className="card row gap-12 center-v"
                style={{ padding: 14, textAlign: "left", border: "1.5px solid var(--green-500)" }}
                onClick={() => { haptics.selection(); setMode("pay"); }}
              >
                <span style={{ width: 38, height: 38, borderRadius: 10, background: "var(--green-100)", display: "grid", placeItems: "center", flexShrink: 0 }}>
                  <IndianRupee size={19} color="var(--green-600)" />
                </span>
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="semi small">Buy in place</div>
                  <div className="tiny muted">Pay now by UPI or cash — the business confirms and it's done</div>
                </div>
                <ChevronRight size={17} color="var(--ink-300)" />
              </button>
            )}

            {onDelivery && (
              <button
                type="button"
                className="card row gap-12 center-v"
                style={{ padding: 14, textAlign: "left", border: "1.5px solid var(--delivery-500)" }}
                onClick={() => { haptics.selection(); onDelivery(); }}
              >
                <span style={{ width: 38, height: 38, borderRadius: 10, background: "var(--delivery-50)", display: "grid", placeItems: "center", flexShrink: 0 }}>
                  <Package size={19} color="var(--delivery-600)" />
                </span>
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="semi small">{t("cart_home_delivery")}</div>
                  <div className="tiny muted">{t("cart_home_delivery_sub")}</div>
                </div>
                <ChevronRight size={17} color="var(--ink-300)" />
              </button>
            )}

            {canPickupLater && (
              <button
                type="button"
                className="card row gap-12 center-v"
                style={{ padding: 14, textAlign: "left" }}
                onClick={() => { haptics.selection(); onSchedule(); }}
              >
                <span style={{ width: 38, height: 38, borderRadius: 10, background: "var(--brand-50)", display: "grid", placeItems: "center", flexShrink: 0 }}>
                  <CalendarClock size={19} color="var(--brand-600)" />
                </span>
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="semi small">Book for another time</div>
                  <div className="tiny muted">
                    {onDelivery
                      ? t("cart_book_later_sub")
                      : DELIVERY_AGENT_ENABLED
                        ? "Pick a slot — or have it delivered, if the shop offers it"
                        : "Pick a slot for store pickup or your visit"}
                  </div>
                </div>
                <ChevronRight size={17} color="var(--ink-300)" />
              </button>
            )}

            <button type="button" className="btn btn-ghost btn-block" onClick={onClose}>Cancel</button>
          </div>
        ) : (
          <>
            <PaymentClaimStatusBanner
              phase={claimCtrl.phase}
              errorKey={claimCtrl.errorKey}
              savedRecord={claimCtrl.savedRecord}
              amount={total}
              method={claimCtrl.lastMethod}
              retainedReference={claimCtrl.retainedReference}
              onCheckStatus={() => { void claimCtrl.checkStatus(); }}
              onRetrySavedDraft={handleRetrySavedDraft}
              onContactSupport={() => {
                onClose();
                if (onOpenSupport) onOpenSupport();
                else window.location.assign("/support?tab=contact");
              }}
              onViewAppointments={() => {
                onClose();
                if (onViewStatus) onViewStatus();
                else window.location.assign("/appointments");
              }}
              onDone={onClose}
            />
            {claimCtrl.phase !== "SAVED_PENDING" && (
              <PaymentMethodPanel
                businessUpiId={resolvedUpiId}
                businessName={businessName}
                amount={total}
                txnNote={upiOrderNote({ dayNo, fallback: "STRYT order" })}
                claiming={claimCtrl.isBusy}
                initialMethod={claimCtrl.lastMethod ?? undefined}
                initialReference={claimCtrl.retainedReference}
                onReferenceChange={claimCtrl.setRetainedReference}
                disabled={claimCtrl.isLocked}
                hideSubmitButton={claimCtrl.phase === "UNKNOWN" || claimCtrl.phase === "NOT_RECORDED"}
                onSubmit={submitPayment}
              />
            )}
            <button
              type="button"
              className="btn btn-ghost btn-block"
              disabled={claimCtrl.isBusy}
              onClick={() => (claimCtrl.phase === "SAVED_PENDING" ? onClose() : setMode("choose"))}
            >
              {claimCtrl.phase === "SAVED_PENDING" ? "Close" : "Back"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
