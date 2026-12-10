import { useEffect, useState } from "react";
import { X } from "@/components/Icons";
import { appointmentService } from "@/services/engagement/appointmentService";
import { useApp } from "@/store";
import { PaymentMethodPanel } from "@/components/PaymentMethodPanel";
import { upiOrderNote } from "@/lib/dayNumber";
import type { AppointmentRecord, PaymentMethod } from "@/types";
import { BUSINESS_PACKAGES, type BizVocabulary } from "@/lib/businessPackages";

interface PaymentSheetProps {
  appointment: AppointmentRecord;
  businessUpiId?: string | null;
  businessName: string;
  /** Upfront deposit percentage (1–99). When set with a known package price, only
   *  this fraction is collected now; the rest is due at the appointment. 0 / undefined
   *  / 100 collect the full amount, exactly as before. */
  depositPercent?: number;
  /** The target's package wording ("reservation", "class"…) in place of "appointment". Defaults to the generic package's (today's exact wording). */
  vocabulary?: BizVocabulary;
  onPaid: () => void;
  onClose: () => void;
}

export function PaymentSheet(props: PaymentSheetProps) {
  return <PaymentSheetContent key={props.appointment.id} {...props} />;
}

function PaymentSheetContent({ appointment, businessUpiId, businessName, vocabulary = BUSINESS_PACKAGES.generic.vocabulary, onPaid, onClose }: PaymentSheetProps) {
  const { showToast } = useApp();

  // Goods plus the delivery fee snapshotted on the order — that is what the customer owes.
  const fullPrice = appointment.packagePrice != null ? appointment.packagePrice + (appointment.deliveryFee ?? 0) : null;
  const [quote, setQuote] = useState<number | null | undefined>(undefined);
  const [quoteError, setQuoteError] = useState(false);
  const [quoteAttempt, setQuoteAttempt] = useState(0);
  const [amount, setAmount] = useState("");
  const [claiming, setClaiming] = useState(false);
  const appointmentId = appointment.id;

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

  async function claim(method: PaymentMethod, reference: string | null) {
    if (quote === undefined || numAmount === null) {
      showToast("Enter the amount before sending the claim.");
      return;
    }
    setClaiming(true);
    try {
      await appointmentService.claimPayment(appointment.id, method, numAmount, reference);
      showToast("Payment claim sent — waiting for business to confirm");
      onPaid();
      onClose();
    } catch {
      showToast("Couldn't record payment. Try again.");
    } finally {
      setClaiming(false);
    }
  }

  return (
    <div
      className="overlay"
      style={{ position: "fixed", inset: 0, zIndex: 1200, background: "rgba(0,0,0,0.55)", display: "flex", alignItems: "flex-end", animation: "fadeIn .2s" }}
      onClick={onClose}
    >
      <div
        style={{ width: "100%", maxWidth: 480, margin: "0 auto", background: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: "20px 20px calc(20px + var(--safe-area-bottom))", maxHeight: "92vh", overflowY: "auto", animation: "slideUp .25s ease-out" }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="row between center-v" style={{ marginBottom: 16 }}>
          <div>
            <div className="bold" style={{ fontSize: 18 }}>Pay for {vocabulary.noun}</div>
            <div className="tiny muted" style={{ marginTop: 2 }}>{appointment.targetName}</div>
          </div>
          <button className="icon-btn" onClick={onClose}><X size={20} /></button>
        </div>

        {/* Amount */}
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
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
            />
          )}
        </div>

        {quote !== undefined && <PaymentMethodPanel
          businessUpiId={businessUpiId}
          businessName={businessName}
          amount={numAmount}
          txnNote={upiOrderNote({ dayNo: appointment.dayNo, orderCode: appointment.orderCode, fallback: vocabulary.nounCap })}
          cashTitle="Pay in cash at the venue"
          claiming={claiming}
          onSubmit={claim}
        />}

        <div style={{ height: 8 }} />
      </div>
    </div>
  );
}
