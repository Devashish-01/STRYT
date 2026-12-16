import { useState } from "react";
import { X, Plus, Minus } from "@/components/Icons";
import { SafeImg } from "@/components/common";
import { inr } from "@/lib/format";
import { summarizeLines } from "@/lib/orderLines";
import { appointmentService } from "@/services";
import { useApp } from "@/store";
import { useMyDayNo } from "@/hooks/useMyDayNo";
import { upiOrderNote } from "@/lib/dayNumber";
import { PaymentMethodPanel } from "@/components/PaymentMethodPanel";
import { PaymentClaimStatusBanner } from "@/components/PaymentClaimStatusBanner";
import { usePaymentClaimController } from "@/hooks/usePaymentClaimController";
import { useResolvedPaymentUpi } from "@/hooks/useResolvedPaymentUpi";
import type { WalkInPaymentOperation } from "@/lib/paymentClaims";
import type { CatalogItem, PaymentMethod } from "@/types";

interface WalkInPaySheetProps {
  targetId: string;
  businessName: string;
  businessUpiId?: string | null;
  catalog: CatalogItem[];
  operation?: WalkInPaymentOperation;
  /** Seeded from BusinessDetail's own cart state when the customer already
   *  had items picked (e.g. from the catalog tab) before tapping "Pay now". */
  initialCart: Record<string, number>;
  onPaid: () => void;
  onViewStatus?: () => void;
  onOpenSupport?: () => void;
  onClose: () => void;
}

/** In-person payment sheet: pick service/product catalog item(s) + quantity,
 *  compute total from price x quantity, pay via UPI/Cash, then reconcile or
 *  await business verification safely without duplicate claims. */
export function WalkInPaySheet({
  targetId,
  businessName,
  businessUpiId,
  catalog,
  operation = "SERVICE_PAYMENT",
  initialCart,
  onPaid,
  onViewStatus,
  onOpenSupport,
  onClose,
}: WalkInPaySheetProps) {
  const { user } = useApp();
  const [cart, setCart] = useState<Record<string, number>>(initialCart);
  const [inlineAmountErr, setInlineAmountErr] = useState<string | null>(null);
  const dayNo = useMyDayNo(targetId, true);
  const resolvedUpiId = useResolvedPaymentUpi({
    initialUpiId: businessUpiId,
    targetType: "BUSINESS",
    targetId,
    contextType: "WALK_IN",
  });

  function add(itemId: string, delta: number) {
    if (claimCtrl.isBusy || claimCtrl.isLocked) return;
    setInlineAmountErr(null);
    const item = catalog.find((c) => c.id === itemId);
    const maxQty =
      item?.inventoryType === "FINITE" && typeof item.quantity === "number"
        ? Math.max(0, item.quantity)
        : Infinity;
    setCart((c) => {
      const next = Math.min(maxQty, Math.max(0, (c[itemId] ?? 0) + delta));
      const copy = { ...c };
      if (next === 0) delete copy[itemId];
      else copy[itemId] = next;
      return copy;
    });
  }

  const lines = Object.entries(cart)
    .map(([itemId, qty]) => {
      const item = catalog.find((c) => c.id === itemId);
      return item ? { item, qty } : null;
    })
    .filter((l): l is { item: CatalogItem; qty: number } => !!l);
  const total = lines.reduce((sum, l) => sum + (l.item.salePrice ?? l.item.price) * l.qty, 0);
  const rpcItems = lines.map((l) => ({
    catalogItemId: l.item.id,
    name: l.item.name,
    price: l.item.salePrice ?? l.item.price,
    quantity: l.qty,
  }));
  const packageName = summarizeLines(rpcItems);

  const claimCtrl = usePaymentClaimController({
    userId: user?.id,
    draftKey: `walkin:${targetId}:${operation}`,
    targetId,
    targetType: "BUSINESS",
    operation,
    submitFn: async ({ clientClaimId, method, reference }) => {
      const row = await appointmentService.createWalkInPayment({
        targetId,
        packageName,
        packagePrice: total,
        method,
        reference,
        items: rpcItems,
        operation,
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
      onPaid();
    },
  });

  async function handleSubmit(method: PaymentMethod, reference: string | null) {
    if (total <= 0 || lines.length === 0) {
      setInlineAmountErr("Select at least one item before reporting payment.");
      return;
    }
    setInlineAmountErr(null);
    await claimCtrl.submitClaim(method, reference, {
      amount: total,
      packageName,
      items: rpcItems,
    });
  }

  function handleRetrySavedDraft() {
    if (!claimCtrl.lastMethod || total <= 0 || lines.length === 0) return;
    void handleSubmit(claimCtrl.lastMethod, claimCtrl.retainedReference || null);
  }

  const availableItems = catalog.filter((c) => c.stockStatus !== "OUT_OF_STOCK");

  return (
    <div
      className="overlay"
      style={{ position: "fixed", inset: 0, zIndex: 1200, background: "rgba(0,0,0,0.55)", display: "flex", alignItems: "flex-end", animation: "fadeIn .2s" }}
      onClick={() => { if (!claimCtrl.isBusy) onClose(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pay now"
        style={{ width: "100%", maxWidth: 480, margin: "0 auto", background: "#fff", borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: "20px 20px calc(20px + var(--safe-area-bottom))", maxHeight: "92vh", overflowY: "auto", animation: "slideUp .25s ease-out" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="row between center-v" style={{ marginBottom: 16 }}>
          <div>
            <div className="bold" style={{ fontSize: 18 }}>Pay now</div>
            <div className="tiny muted" style={{ marginTop: 2 }}>{businessName}</div>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close"
            disabled={claimCtrl.isBusy}
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </div>

        <PaymentClaimStatusBanner
          phase={claimCtrl.phase}
          errorKey={claimCtrl.errorKey}
          savedRecord={claimCtrl.savedRecord}
          amount={total > 0 ? total : null}
          method={claimCtrl.lastMethod}
          retainedReference={claimCtrl.retainedReference}
          onCheckStatus={() => { void claimCtrl.checkStatus(); }}
          onRetrySavedDraft={lines.length > 0 && total > 0 ? handleRetrySavedDraft : undefined}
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

        <div className="col gap-8" style={{ marginBottom: 16 }}>
          <label className="tiny semi muted">What are you paying for?</label>
          {availableItems.map((item) => {
            const qty = cart[item.id] ?? 0;
            const atMax =
              item.inventoryType === "FINITE" &&
              typeof item.quantity === "number" &&
              qty >= item.quantity;
            const locked = claimCtrl.isBusy || claimCtrl.isLocked;
            return (
              <div key={item.id} className="card row gap-10 center-v" style={{ padding: 10 }}>
                <SafeImg src={item.image} variant="photo" style={{ width: 36, height: 36, borderRadius: 8 }} />
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="semi small ellipsis">{item.name}</div>
                  <div className="tiny muted">{inr(item.salePrice ?? item.price)}</div>
                </div>
                <div className="row center-v" style={{ background: "var(--ink-50)", borderRadius: 10 }}>
                  <button
                    type="button"
                    style={{ padding: "6px 10px", color: qty === 0 || locked ? "var(--ink-300)" : "var(--brand-700)" }}
                    disabled={qty === 0 || locked}
                    onClick={() => add(item.id, -1)}
                    aria-label={`Fewer ${item.name}`}
                  >
                    <Minus size={13} />
                  </button>
                  <span className="bold small" style={{ minWidth: 18, textAlign: "center" }}>{qty}</span>
                  <button
                    type="button"
                    style={{ padding: "6px 10px", color: atMax || locked ? "var(--ink-300)" : "var(--brand-700)" }}
                    disabled={atMax || locked}
                    onClick={() => add(item.id, 1)}
                    aria-label={`More ${item.name}`}
                  >
                    <Plus size={13} />
                  </button>
                </div>
              </div>
            );
          })}
          {availableItems.length === 0 && (
            <div className="tiny muted">No items available to select right now.</div>
          )}
        </div>

        {lines.length > 0 && claimCtrl.phase !== "SAVED_PENDING" && (
          <>
            <div className="row between center-v" style={{ marginBottom: 16, padding: "10px 14px", background: "var(--brand-50)", borderRadius: 12 }}>
              <span className="semi small">Total</span>
              <span className="bold" style={{ fontSize: 20, color: "var(--brand-700)" }}>{inr(total)}</span>
            </div>

            <PaymentMethodPanel
              businessUpiId={resolvedUpiId}
              businessName={businessName}
              amount={total}
              txnNote={upiOrderNote({ dayNo, fallback: operation === "SERVICE_PAYMENT" ? "Service" : "Purchase" })}
              cashTitle="Pay in cash at the counter"
              cashBody="Hand over the cash, then tap below. The business confirms they received it before it counts as paid."
              claiming={claimCtrl.isBusy}
              initialMethod={claimCtrl.lastMethod ?? undefined}
              initialReference={claimCtrl.retainedReference}
              onReferenceChange={claimCtrl.setRetainedReference}
              disabled={claimCtrl.isLocked}
              hideSubmitButton={claimCtrl.phase === "UNKNOWN" || claimCtrl.phase === "NOT_RECORDED"}
              onSubmit={handleSubmit}
            />
          </>
        )}

        <div style={{ height: 8 }} />
      </div>
    </div>
  );
}
