import { Clock, CheckCircle2, XCircle } from "@/components/Icons";
import { inr } from "@/lib/format";

export interface PaymentStatusCardProps {
  paymentStatus?: "UNPAID" | "PENDING_CONFIRM" | "PAID" | "REJECTED" | string | null;
  paymentMethod?: string | null;
  paymentAmount?: number | null;
  paymentReference?: string | null;
  /** Name of the party who claimed the payment (shown in the receiver's confirm/reject view). */
  claimantName: string;
  /** True when the viewer is the one who paid (sees a "waiting for confirmation" state, not confirm/reject buttons). */
  viewerIsPayer: boolean;
  /** `"card"` renders a standalone bordered card; `"inline"` blends seamlessly inside an order receipt. */
  variant?: "card" | "inline";
  /** Suppresses the payment amount when it is already shown on the parent receipt's Total row. */
  hideAmount?: boolean;
  onConfirm?: () => void;
  onReject?: () => void;
  busy?: boolean;
}

/** Read-only (plus confirm/reject) payment status, shared across agreement, appointment,
 *  and queue completion screens so a customer/business/provider can track a payment claim
 *  in one consistent place, regardless of which flow it came from. */
export function PaymentStatusCard({
  paymentStatus,
  paymentMethod,
  paymentAmount,
  paymentReference,
  claimantName,
  viewerIsPayer,
  variant = "card",
  hideAmount = false,
  onConfirm,
  onReject,
  busy,
}: PaymentStatusCardProps) {
  if (!paymentStatus || paymentStatus === "UNPAID") return null;

  if (paymentStatus === "PENDING_CONFIRM") {
    if (variant === "inline" && viewerIsPayer) {
      return (
        <div
          className="row gap-8 center-v"
          style={{
            padding: "8px 10px",
            borderRadius: 8,
            background: "var(--amber-50)",
            border: "1px solid var(--amber-100)",
          }}
        >
          <Clock size={15} color="var(--amber-700)" style={{ flexShrink: 0 }} />
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="tiny semi" style={{ color: "var(--amber-700)" }}>Waiting for confirmation</div>
            <div className="tiny muted">
              Awaiting business verification{paymentMethod ? ` · Claimed via ${paymentMethod}` : ""}{!hideAmount && paymentAmount ? ` · ${inr(paymentAmount)}` : ""}
            </div>
          </div>
        </div>
      );
    }

    return viewerIsPayer ? (
      <div className="card row gap-10" style={{ padding: 12, background: "var(--amber-50)", border: "1px solid var(--amber-100)" }}>
        <Clock size={18} color="var(--amber-700)" style={{ flexShrink: 0 }} />
        <div className="grow">
          <div className="tiny semi" style={{ color: "var(--amber-700)" }}>Waiting for confirmation</div>
          <div className="tiny muted">
            Awaiting business verification{paymentMethod ? ` · Claimed via ${paymentMethod}` : ""}{paymentAmount ? ` · ${inr(paymentAmount)}` : ""}
          </div>
        </div>
      </div>
    ) : (
      <div className="card col gap-10" style={{ padding: 12, background: "var(--amber-50)", border: "1px solid var(--amber-100)" }}>
        <div className="row gap-8" style={{ alignItems: "center" }}>
          <span style={{ fontSize: 18 }}>⏳</span>
          <div className="grow">
            <div className="tiny semi" style={{ color: "var(--amber-700)" }}>{claimantName} claims payment via {paymentMethod}</div>
            <div className="tiny" style={{ color: "var(--amber-700)", marginTop: 1 }}>
              {paymentAmount ? `Amount: ${inr(paymentAmount)}` : "Amount not specified"}
              {paymentReference ? ` • Ref: ${paymentReference}` : ""}
            </div>
          </div>
        </div>
        <div className="row gap-8">
          <button className="btn btn-green grow btn-sm" disabled={busy} onClick={onConfirm}>
            <CheckCircle2 size={14} /> Confirm received
          </button>
          <button
            className="btn btn-outline grow btn-sm"
            style={{ color: "var(--red-600)", borderColor: "var(--red-100)" }}
            disabled={busy}
            onClick={onReject}
          >
            Reject
          </button>
        </div>
      </div>
    );
  }

  if (paymentStatus === "PAID") {
    if (variant === "inline") {
      return (
        <div className="row between center-v gap-8" style={{ flexWrap: "wrap" }}>
          <div className="row gap-6 center-v" style={{ minWidth: 0 }}>
            <CheckCircle2 size={14} color="var(--green-600)" style={{ flexShrink: 0 }} />
            <span className="tiny semi" style={{ color: "var(--green-700)", overflowWrap: "anywhere" }}>
              {paymentMethod ? `Paid via ${paymentMethod}` : "Payment confirmed"}
              {paymentReference ? ` · Ref: ${paymentReference}` : ""}
            </span>
          </div>
          <span className="tiny semi tabular-nums" style={{ color: "var(--green-600)", flexShrink: 0 }}>
            {!hideAmount && paymentAmount ? inr(paymentAmount) : "Confirmed"}
          </span>
        </div>
      );
    }

    // A confirmed payment is the only proof a customer has at the counter, so
    // the method and reference stay on screen instead of collapsing into a
    // bare "confirmed" tick — that's what staff ask to see.
    return (
      <div className="card col gap-4" style={{ padding: 12 }}>
        <div className="row gap-8" style={{ alignItems: "center" }}>
          <CheckCircle2 size={16} color="var(--green-500)" />
          <span className="tiny semi" style={{ color: "var(--green-600)" }}>
            Payment confirmed{paymentAmount ? ` · ${inr(paymentAmount)}` : ""}
          </span>
        </div>
        {(paymentMethod || paymentReference) && (
          <div className="tiny muted" style={{ paddingLeft: 24, wordBreak: "break-all" }}>
            {paymentMethod ? `Paid via ${paymentMethod}` : ""}
            {paymentMethod && paymentReference ? " • " : ""}
            {paymentReference ? `Ref: ${paymentReference}` : ""}
          </div>
        )}
      </div>
    );
  }

  if (paymentStatus === "REJECTED") {
    if (variant === "inline") {
      return (
        <div
          className="row gap-8 center-v"
          style={{
            padding: "8px 10px",
            borderRadius: 8,
            background: "var(--red-50)",
            border: "1px solid var(--red-100)",
          }}
        >
          <XCircle size={15} color="var(--red-600)" style={{ flexShrink: 0 }} />
          <span className="tiny semi" style={{ color: "var(--red-600)" }}>
            Payment claim rejected — {viewerIsPayer ? "please re-submit" : "waiting for a new claim"}
          </span>
        </div>
      );
    }

    return (
      <div className="card row gap-8" style={{ padding: 12, alignItems: "center" }}>
        <XCircle size={16} color="var(--red-600)" />
        <span className="tiny semi" style={{ color: "var(--red-600)" }}>
          Payment claim rejected — {viewerIsPayer ? "please re-submit" : "waiting for a new claim"}
        </span>
      </div>
    );
  }

  return null;
}
