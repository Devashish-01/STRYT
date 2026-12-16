import { useEffect, useState } from "react";
import { resolvePaymentUpiId, type PaymentUpiContextType } from "@/services/engagement/upiDestination";

export function useResolvedPaymentUpi(params: {
  initialUpiId?: string | null;
  targetType?: "BUSINESS" | "PROVIDER" | null;
  targetId?: string | null;
  contextType: PaymentUpiContextType;
  contextId?: string | null;
  enabled?: boolean;
}): string | null {
  const { initialUpiId, targetType, targetId, contextType, contextId, enabled = true } = params;
  const [fetched, setFetched] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || initialUpiId || !targetType || !targetId) return;
    let active = true;
    resolvePaymentUpiId({ targetType, targetId, contextType, contextId })
      .then((upi) => {
        if (active) setFetched(upi);
      })
      .catch(() => {
        if (active) setFetched(null);
      });
    return () => {
      active = false;
    };
  }, [enabled, initialUpiId, targetType, targetId, contextType, contextId]);

  return initialUpiId || fetched || null;
}
