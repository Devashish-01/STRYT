import { useEffect, useState } from "react";
import { X } from "@/components/Icons";
import { appointmentService } from "@/services/engagement/appointmentService";
import { useApp } from "@/store";
import { PaymentMethodPanel } from "@/components/PaymentMethodPanel";
import { PaymentClaimStatusBanner } from "@/components/PaymentClaimStatusBanner";
import { usePaymentClaimController } from "@/hooks/usePaymentClaimController";
import { useResolvedPaymentUpi } from "@/hooks/useResolvedPaymentUpi";
import { upiOrderNote } from "@/lib/dayNumber";
import type { AppointmentRecord, PaymentMethod } from "@/types";
import { BUSINESS_PACKAGES, type BizVocabulary } from "@/lib/businessPackages";

interface PaymentSheetProps {
  appointment: AppointmentRecord;
  businessUpiId?: string | null;
  businessName: string;
  /** Upfront deposit percentage (1-99). */
  depositPercent?: number;
  vocabulary?: BizVocabulary;
  onPaid: () => void;
  onViewStatus?: () => void;
  onOpenSupport?: () => void;
  onClose: () => void;
}

export function PaymentSheet(props: PaymentSheetProps) {
  return <PaymentSheetContent key={props.appointment.id} {...props} />;
}

function PaymentSheetContent({
  appointment,
  businessUpiId,
  businessName,
  vocabulary = BUSINESS_PACKAGES.generic.vocabulary,
  onPaid,
  onViewStatus,
  onOpenSupport,
  onClose,
}: PaymentSheetProps) {
  const { user } = useApp();

  const fullPrice = appointment.packagePrice != null ? appointment.packagePrice + (appointment.deliveryFee ?? 0) : null;
  const [quote, setQuote] = useState<number | null | undefined>(undefined);
  const [quoteError, setQuoteError] = useState(false);
  const [quoteAttempt, setQuoteAttempt] = useState(0);
  const [amount, setAmount] = useState("");
  const [inlineAmountErr, setInlineAmountErr] = useState<string | null>(null);
  const appointmentId = appointment.id;
  const resolvedUpiId = useResolvedPaymentUpi({
    initialUpiId: businessUpiId,
    targetType: appointment.targetType,
    targetId: appointment.targetId,
    contextType: "APPOINTMENT",
    contextId: appointment.id,
  });

  useEffect(() => {
    let active = true;
    setQuoteError(false);
    setQuote(undefined);
    void appointmentService.quotePayment(appointmentId).then((value) => {
      if (active) setQuote(value);
    }).catch(() => {
      if (active) setQuoteError(true);
    });
    return () => { active = false; };
  }, [appointmentId, quoteAttempt]);

  const enteredAmount = Number(amount);
  const freeformAmount = Number.isFinite(enteredAmount) && enteredAmount > 0
    ? Number(enteredAmount.toFixed(2)) || null
    : null;
  const numAmount = quote ?? freeformAmount;
  const isDeposit = quote != null && fullPrice != null && quote < fullPrice;
  const balanceAmount = isDeposit ? fullPrice - quote : null;

  const claimCtrl = usePaymentClaimController({
    userId: user?.id,
    draftKey: `apt:${appointment.id}`,
    targetId: appointment.targetId,
    targetType: appointment.targetType,
    operation: "BOOKING_PAYMENT",
    appointmentId: appointment.id,
    submitFn: async ({ clientClaimId, method, reference }) => {
      const saved = await appointmentService.claimPayment(
        appointment.id,
        method,
        numAmount,
        reference,
        clientClaimId,
      );
      return {
        id: saved?.id ?? appointment.id,
        paymentStatus: saved?.paymentStatus ?? "PENDING_CONFIRM",
        paymentMethod: saved?.paymentMethod ?? method,
        paymentAmount: saved?.paymentAmount ?? numAmount,
      };
    },
    reconcileFn: async () => {
      try {
        const current = await appointmentService.getById(appointment.id);
        if (!current) return { outcome: "UNREACHABLE" };
        if (current.paymentStatus === "PENDING_CONFIRM" || current.paymentStatus === "PAID") {
          return {
            outcome: "FOUND",
            record: {
              id: current.id,
              paymentStatus: current.paymentStatus,
              paymentMethod: current.paymentMethod,
              paymentAmount: current.paymentAmount,
            },
          };
        }
        return { outcome: "NOT_FOUND" };
      } catch {
        return { outcome: "UNREACHABLE" };
      }
    },
    onSaved: () => {
      onPaid();
    },
  });

  async function claim(method: PaymentMethod, reference: string | null) {
    if (quote === undefined || numAmount === null || numAmount <= 0) {
      setInlineAmountErr("Enter a valid payment amount before reporting payment.");
      return;
    }
    setInlineAmountErr(null);
    await claimCtrl.submitClaim(method, reference, {
      amount: numAmount,
      packageName: appointment.packageName,
    });
  }

  function handleRetrySavedDraft() {
    if (!claimCtrl.lastMethod || numAmount === null || numAmount <= 0) return;
    void claim(claimCtrl.lastMethod, claimCtrl.retainedReference || null);
  }

  return (
    <div
      className="overlay"
      style={{ position: "fixed", inset: 0, zIndex: 1200, background: "rgba(0,0,0,0.55)", display: "flex", alignItems: "flex-end", animation: "fadeIn .2s" }}
      onClick={() => { if (!claimCtrl.isBusy) onClose(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Pay for ${vocabulary.noun}`}
        style={{ width: "100%", maxWidth: 480, margin: "0 auto", background: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: "20px 20px calc(20px + var(--safe-area-bottom))", maxHeight: "92vh", overflowY: "auto", animation: "slideUp .25s ease-out" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row between center-v" style={{ marginBottom: 16 }}>
          <div>
            <div className="bold" style={{ fontSize: 18 }}>Pay for {vocabulary.noun}</div>
            <div className="tiny muted" style={{ marginTop: 2 }}>{appointment.targetName}</div>
          </div>
          <button type="button" className="icon-btn" aria-label="Close" disabled={claimCtrl.isBusy} onClick={onClose}><X size={20} /></button>
        </div>

        <PaymentClaimStatusBanner
          phase={claimCtrl.phase}
          errorKey={claimCtrl.errorKey}
          savedRecord={claimCtrl.savedRecord}
          amount={numAmount}
          method={claimCtrl.lastMethod}
          retainedReference={claimCtrl.retainedReference}
          onCheckStatus={() => { void claimCtrl.checkStatus(); }}
          onRetrySavedDraft={numAmount ? handleRetrySavedDraft : undefined}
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

        {inlineAmountErr && (
          <div role="alert" className="card tiny semi" style={{ padding: 10, marginBottom: 12, background: "var(--red-50)", color: "var(--red-700)", border: "1px solid var(--red-200)" }}>
            {inlineAmountErr}
          </div>
        )}

        <div style={{ marginBottom: 16 }}>
          <label className="tiny semi muted" style={{ display: "block", marginBottom: 6 }}>Amount (₹)</label>
          {quote === undefined ? (
            quoteError ? <button type="button" className="btn" onClick={() => setQuoteAttempt((n) => n + 1)}>Retry loading payment amount</button>
              : <p role="status">Loading payment amount…</p>
          ) : isDeposit ? (
            <>
              <div className="bold" style={{ fontSize: 26, color: "var(--brand-700)" }}>
                Deposit now ₹{quote}
              </div>
              <div className="tiny muted" style={{ marginTop: 3 }}>
                Balance ₹{balanceAmount} at {vocabulary.noun}{appointment.packageName ? ` · for: ${appointment.packageName}` : ""}
              </div>
            </>
          ) : quote !== null ? (
            <>
              <div className="bold" style={{ fontSize: 26, color: "var(--brand-700)" }}>₹{quote}</div>
              {appointment.packageName && <div className="tiny muted" style={{ marginTop: 2 }}>for: {appointment.packageName}</div>}
            </>
          ) : (
            <input
              className="input"
              inputMode="decimal"
              placeholder="Enter amount"
              value={amount}
              disabled={claimCtrl.isBusy || claimCtrl.isLocked}
              onChange={(e) => {
                setInlineAmountErr(null);
                setAmount(e.target.value.replace(/[^0-9.]/g, ""));
              }}
            />
          )}
        </div>

        {quote !== undefined && claimCtrl.phase !== "SAVED_PENDING" && (
          <PaymentMethodPanel
            businessUpiId={resolvedUpiId}
            businessName={businessName}
            amount={numAmount}
            txnNote={upiOrderNote({ dayNo: appointment.dayNo, orderCode: appointment.orderCode, fallback: vocabulary.nounCap })}
            cashTitle="Pay in cash at the venue"
            claiming={claimCtrl.isBusy}
            initialMethod={claimCtrl.lastMethod ?? undefined}
            initialReference={claimCtrl.retainedReference}
            onReferenceChange={claimCtrl.setRetainedReference}
            disabled={claimCtrl.isLocked}
            hideSubmitButton={claimCtrl.phase === "UNKNOWN" || claimCtrl.phase === "NOT_RECORDED"}
            onSubmit={claim}
          />
        )}

        <div style={{ height: 8 }} />
      </div>
    </div>
  );
}
