import { useState } from "react";
import { X } from "@/components/Icons";
import { businessService } from "@/services";
import { useApp } from "@/store";
import { PaymentMethodPanel } from "@/components/PaymentMethodPanel";
import { PaymentClaimStatusBanner } from "@/components/PaymentClaimStatusBanner";
import { usePaymentClaimController } from "@/hooks/usePaymentClaimController";
import { useResolvedPaymentUpi } from "@/hooks/useResolvedPaymentUpi";
import { upiOrderNote } from "@/lib/dayNumber";
import type { PaymentMethod } from "@/types";

interface QueuePaymentSheetProps {
  tokenId: string;
  businessId?: string;
  businessName: string;
  businessUpiId?: string | null;
  dayNo?: number;
  onPaid: () => void;
  onViewStatus?: () => void;
  onOpenSupport?: () => void;
  onClose: () => void;
}

export function QueuePaymentSheet({
  tokenId,
  businessId = "",
  businessName,
  businessUpiId,
  dayNo,
  onPaid,
  onViewStatus,
  onOpenSupport,
  onClose,
}: QueuePaymentSheetProps) {
  const { user } = useApp();
  const [amount, setAmount] = useState<string>("");
  const [inlineAmountErr, setInlineAmountErr] = useState<string | null>(null);

  const numAmount = parseFloat(amount) || null;
  const resolvedUpiId = useResolvedPaymentUpi({
    initialUpiId: businessUpiId,
    targetType: businessId ? "BUSINESS" : null,
    targetId: businessId,
    contextType: "QUEUE_TOKEN",
    contextId: tokenId,
  });

  const claimCtrl = usePaymentClaimController({
    userId: user?.id,
    draftKey: `queue:${tokenId}`,
    targetId: businessId || tokenId,
    targetType: "BUSINESS",
    operation: "QUEUE_PAYMENT",
    submitFn: async ({ method, reference }) => {
      await businessService.claimQueuePayment(tokenId, method, numAmount, reference);
      return {
        id: tokenId,
        paymentStatus: "PENDING_CONFIRM",
        paymentMethod: method,
        paymentAmount: numAmount,
      };
    },
    reconcileFn: async () => {
      try {
        const list = await businessService.myQueues();
        const found = list.find((q) => q.tokenId === tokenId);
        if (found && (found.paymentStatus === "PENDING_CONFIRM" || found.paymentStatus === "PAID")) {
          return {
            outcome: "FOUND",
            record: {
              id: found.tokenId,
              paymentStatus: found.paymentStatus,
              paymentMethod: found.paymentMethod ?? undefined,
              paymentAmount: found.paymentAmount ?? undefined,
            },
          };
        }
        return found ? { outcome: "NOT_FOUND" } : { outcome: "UNREACHABLE" };
      } catch {
        return { outcome: "UNREACHABLE" };
      }
    },
    onSaved: () => {
      onPaid();
    },
  });

  async function claim(method: PaymentMethod, reference: string | null) {
    if (!numAmount || numAmount <= 0) {
      setInlineAmountErr("Enter the amount you paid before submitting.");
      return;
    }
    setInlineAmountErr(null);
    await claimCtrl.submitClaim(method, reference, { amount: numAmount });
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
        aria-label="Pay for your visit"
        style={{ width: "100%", maxWidth: 480, margin: "0 auto", background: "var(--surface)", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: "20px 20px calc(20px + var(--safe-area-bottom))", maxHeight: "92vh", overflowY: "auto", animation: "slideUp .25s ease-out" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row between center-v" style={{ marginBottom: "var(--space-md)" }}>
          <div>
            <div className="bold" style={{ fontSize: 18 }}>Pay for your visit</div>
            <div className="tiny muted" style={{ marginTop: 2 }}>{businessName}</div>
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
          onRetrySavedDraft={numAmount && claimCtrl.lastMethod ? () => { void claim(claimCtrl.lastMethod!, claimCtrl.retainedReference || null); } : undefined}
          onContactSupport={() => {
            onClose();
            if (onOpenSupport) onOpenSupport();
            else window.location.assign("/support?tab=contact");
          }}
          onViewAppointments={() => {
            onClose();
            if (onViewStatus) onViewStatus();
            else window.location.assign("/queues");
          }}
          onDone={onClose}
        />

        {inlineAmountErr && (
          <div role="alert" className="card tiny semi" style={{ padding: 10, marginBottom: 12, background: "var(--red-50)", color: "var(--red-700)", border: "1px solid var(--red-200)" }}>
            {inlineAmountErr}
          </div>
        )}

        <div style={{ marginBottom: "var(--space-md)" }}>
          <label htmlFor="queuepaymentsheet-amount" className="tiny semi muted" style={{ display: "block", marginBottom: 6 }}>Amount (₹)</label>
          <input id="queuepaymentsheet-amount"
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
        </div>

        {claimCtrl.phase !== "SAVED_PENDING" && (
          <PaymentMethodPanel
            businessUpiId={resolvedUpiId}
            businessName={businessName}
            amount={numAmount}
            txnNote={upiOrderNote({ dayNo, fallback: "Queue service" })}
            cashTitle="Pay in cash"
            claiming={claimCtrl.isBusy}
            initialMethod={claimCtrl.lastMethod ?? undefined}
            initialReference={claimCtrl.retainedReference}
            onReferenceChange={claimCtrl.setRetainedReference}
            disabled={claimCtrl.isLocked}
            hideSubmitButton={claimCtrl.phase === "UNKNOWN" || claimCtrl.phase === "NOT_RECORDED"}
            onSubmit={claim}
          />
        )}

        <div style={{ height: "var(--space-xs)" }} />
      </div>
    </div>
  );
}
