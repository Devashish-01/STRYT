import { useCallback, useEffect, useRef, useState } from "react";
import {
  createPaymentClaimEngine,
  type ClaimEnginePhase,
  type ClaimEngineReconcileResult,
  type ClaimEngineSaveResult,
  type ClaimEngineSnapshot,
  type PaymentClaimDraft,
  type PaymentClaimOperation,
} from "@/lib/paymentClaims";
import type { PaymentMethod } from "@/types";

export type ClaimControllerPhase = ClaimEnginePhase;
export type ClaimSaveResult = ClaimEngineSaveResult;
export type ReconcileResult = ClaimEngineReconcileResult;

interface UsePaymentClaimControllerOptions {
  userId?: string;
  draftKey: string;
  targetId: string;
  targetType: "BUSINESS" | "PROVIDER";
  operation: PaymentClaimOperation;
  appointmentId?: string | null;
  submitFn: (params: {
    clientClaimId: string;
    method: PaymentMethod;
    reference: string | null;
  }) => Promise<ClaimSaveResult>;
  reconcileFn?: (clientClaimId: string) => Promise<ReconcileResult>;
  onSaved?: (record: ClaimSaveResult) => void;
}

export function usePaymentClaimController({
  userId,
  draftKey,
  targetId,
  targetType,
  operation,
  appointmentId,
  submitFn,
  reconcileFn,
  onSaved,
}: UsePaymentClaimControllerOptions) {
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;
  const reconcileRef = useRef(reconcileFn);
  reconcileRef.current = reconcileFn;
  const submitFnRef = useRef(submitFn);
  submitFnRef.current = submitFn;

  const engineRef = useRef<ReturnType<typeof createPaymentClaimEngine> | null>(null);
  if (!engineRef.current) {
    engineRef.current = createPaymentClaimEngine({
      userId,
      draftKey,
      targetId,
      targetType,
      operation,
      appointmentId,
      submitFn: (params) => submitFnRef.current(params),
      reconcileFn: reconcileRef.current ? (cid) => reconcileRef.current!(cid) : undefined,
      onSaved: (rec) => onSavedRef.current?.(rec),
    });
  }

  const [snap, setSnap] = useState<ClaimEngineSnapshot>(() => engineRef.current!.getSnapshot());

  // Re-bind live onChange listener cleanly.
  const engine = createPaymentClaimEngine;
  void engine;
  useEffect(() => {
    const inst = createPaymentClaimEngine({
      userId,
      draftKey,
      targetId,
      targetType,
      operation,
      appointmentId,
      submitFn: (params) => submitFnRef.current(params),
      reconcileFn: reconcileRef.current ? (cid) => reconcileRef.current!(cid) : undefined,
      onSaved: (rec) => onSavedRef.current?.(rec),
      onChange: (next) => setSnap(next),
    });
    engineRef.current = inst;
    setSnap(inst.getSnapshot());
    if (inst.hasRestoredDraft() && reconcileRef.current) {
      void inst.checkStatus();
    }
  }, [appointmentId, draftKey, operation, targetId, targetType, userId]);

  const checkStatus = useCallback(() => engineRef.current!.checkStatus(), []);

  useEffect(() => {
    if (snap.phase !== "UNKNOWN") return;
    const handleReconnect = () => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      void checkStatus();
    };
    window.addEventListener("online", handleReconnect);
    return () => window.removeEventListener("online", handleReconnect);
  }, [checkStatus, snap.phase]);

  const submitClaim = useCallback(
    (
      method: PaymentMethod,
      reference: string | null,
      meta?: {
        amount: number | null;
        packageName?: string;
        note?: string | null;
        items?: PaymentClaimDraft["items"];
      },
    ) => engineRef.current!.submitClaim(method, reference, meta),
    [],
  );

  const setRetainedReference = useCallback((ref: string) => engineRef.current!.setRetainedReference(ref), []);
  const resetForRetry = useCallback(() => engineRef.current!.resetForRetry(), []);

  return {
    phase: snap.phase,
    errorKey: snap.errorKey,
    retainedReference: snap.retainedReference,
    setRetainedReference,
    lastMethod: snap.lastMethod,
    savedRecord: snap.savedRecord,
    clientClaimId: snap.clientClaimId,
    isBusy: snap.phase === "SUBMITTING" || snap.phase === "CHECKING",
    isLocked: snap.phase === "UNKNOWN" || snap.phase === "SAVED_PENDING",
    submitClaim,
    checkStatus,
    resetForRetry,
  };
}
