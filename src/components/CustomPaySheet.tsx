import { useState } from "react";
import { X } from "@/components/Icons";
import { customPaymentService } from "@/services";
import { useApp } from "@/store";
import { PaymentMethodPanel } from "@/components/PaymentMethodPanel";
import { PaymentClaimStatusBanner } from "@/components/PaymentClaimStatusBanner";
import { usePaymentClaimController } from "@/hooks/usePaymentClaimController";
import { useResolvedPaymentUpi } from "@/hooks/useResolvedPaymentUpi";
import type { PaymentMethod } from "@/types";

interface CustomPaySheetProps {
  targetType: "BUSINESS" | "PROVIDER";
  targetId: string;
  targetName: string;
  targetUpiId?: string | null;
  onPaid: () => void;
  onViewStatus?: () => void;
  onOpenSupport?: () => void;
  onClose: () => void;
}

export function CustomPaySheet({
  targetType,
  targetId,
  targetName,
  targetUpiId,
  onPaid,
  onViewStatus,
  onOpenSupport,
  onClose,
}: CustomPaySheetProps) {
  const { user } = useApp();
  const [amount, setAmount] = useState<string>("");
  const [note, setNote] = useState("");
  const [inlineAmountErr, setInlineAmountErr] = useState<string | null>(null);

  const numAmount = parseFloat(amount) || null;
  const resolvedUpiId = useResolvedPaymentUpi({
    initialUpiId: targetUpiId,
    targetType,
    targetId,
    contextType: "CUSTOM",
  });

  const claimCtrl = usePaymentClaimController({
    userId: user?.id,
    draftKey: `custom:${targetType}:${targetId}`,
    targetId,
    targetType,
    operation: "CUSTOM_PAYMENT",
    submitFn: async ({ method, reference }) => {
      const saved = await customPaymentService.create(
        targetType,
        targetId,
        numAmount ?? 0,
        method,
        note.trim() || null,
        reference,
      );
      return {
        id: saved.id,
        paymentStatus: saved.status,
        paymentMethod: saved.method,
        paymentAmount: saved.amount,
      };
    },
    onSaved: () => {
      onPaid();
    },
  });

  async function claim(method: PaymentMethod, reference: string | null) {
    if (!numAmount || numAmount <= 0) {
      setInlineAmountErr("Enter an amount before reporting payment.");
      return;
    }
    setInlineAmountErr(null);
    await claimCtrl.submitClaim(method, reference, {
      amount: numAmount,
      note: note.trim() || null,
    });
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
        aria-label={`Pay ${targetName}`}
        style={{ width: "100%", maxWidth: 480, margin: "0 auto", background: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: "20px 20px calc(20px + var(--safe-area-bottom))", maxHeight: "92vh", overflowY: "auto", animation: "slideUp .25s ease-out" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row between center-v" style={{ marginBottom: "var(--space-md)" }}>
          <div>
            <div className="bold" style={{ fontSize: 18 }}>Pay {targetName}</div>
            <div className="tiny muted" style={{ marginTop: 2 }}>Any amount, no booking needed</div>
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

        <div style={{ marginBottom: "var(--space-sm)" }}>
          <label htmlFor="custompaysheet-amount" className="tiny semi muted" style={{ display: "block", marginBottom: 6 }}>Amount (₹)</label>
          <input id="custompaysheet-amount"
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

        <div style={{ marginBottom: "var(--space-md)" }}>
          <label htmlFor="custompaysheet-what-s-this-for-optional" className="tiny semi muted" style={{ display: "block", marginBottom: 6 }}>What's this for? (optional)</label>
          <input id="custompaysheet-what-s-this-for-optional"
            className="input"
            placeholder="e.g. Extra service, tip, deposit"
            value={note}
            disabled={claimCtrl.isBusy || claimCtrl.isLocked}
            onChange={(e) => setNote(e.target.value)}
            maxLength={300}
          />
        </div>

        {claimCtrl.phase !== "SAVED_PENDING" && (
          <PaymentMethodPanel
            businessUpiId={resolvedUpiId}
            businessName={targetName}
            amount={numAmount}
            txnNote={note.trim() || "STRYT payment"}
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
