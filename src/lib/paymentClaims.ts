import { resolvePackage } from "@/lib/businessPackages";
import { canStartSellerWork } from "@/lib/sellerFeatures";
import { isCommerceBusiness } from "@/lib/storefrontActions";
import type { AppointmentRecord, Business, PaymentMethod } from "@/types";

export type WalkInPaymentOperation = "RETAIL_PICKUP" | "SERVICE_PAYMENT";

export type PaymentClaimOperation =
  | WalkInPaymentOperation
  | "BOOKING_PAYMENT"
  | "QUEUE_PAYMENT"
  | "CUSTOM_PAYMENT";

export type PaymentClaimDraftStatus = "SUBMITTING" | "UNKNOWN";

export interface PaymentClaimDraft {
  draftKey: string;
  userId: string;
  targetId: string;
  targetType: "BUSINESS" | "PROVIDER";
  appointmentId?: string | null;
  clientClaimId: string;
  operation: PaymentClaimOperation;
  method: PaymentMethod;
  amount: number | null;
  reference: string | null;
  note?: string | null;
  packageName?: string;
  items?: AppointmentRecord["items"];
  status: PaymentClaimDraftStatus;
  createdAtISO: string;
  updatedAtISO: string;
}

const DRAFT_PREFIX = "stryt_payment_claim_draft:";
const MAX_DRAFT_AGE_MS = 24 * 60 * 60 * 1000;

function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export function createClientClaimId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function storageKey(userId: string, draftKey: string): string {
  return `${DRAFT_PREFIX}${userId}:${draftKey}`;
}

export function savePaymentClaimDraft(draft: PaymentClaimDraft): void {
  const ls = safeStorage();
  if (!ls || !draft.userId || !draft.draftKey) return;
  try {
    ls.setItem(storageKey(draft.userId, draft.draftKey), JSON.stringify(draft));
  } catch {
    /* ignore storage quota failures */
  }
}

export function loadPaymentClaimDraft(userId: string | undefined, draftKey: string): PaymentClaimDraft | null {
  const ls = safeStorage();
  if (!ls || !userId || !draftKey) return null;
  try {
    const raw = ls.getItem(storageKey(userId, draftKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PaymentClaimDraft;
    if (!parsed || typeof parsed.clientClaimId !== "string") return null;
    const updated = Date.parse(parsed.updatedAtISO || parsed.createdAtISO || "");
    if (Number.isFinite(updated) && Date.now() - updated > MAX_DRAFT_AGE_MS) {
      ls.removeItem(storageKey(userId, draftKey));
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearPaymentClaimDraft(userId: string | undefined, draftKey: string): void {
  const ls = safeStorage();
  if (!ls || !userId || !draftKey) return;
  try {
    ls.removeItem(storageKey(userId, draftKey));
  } catch {
    /* ignore */
  }
}

export function listPendingPaymentClaimDrafts(userId: string | undefined, targetId?: string): PaymentClaimDraft[] {
  const ls = safeStorage();
  if (!ls || !userId) return [];
  const prefix = `${DRAFT_PREFIX}${userId}:`;
  const drafts: PaymentClaimDraft[] = [];
  try {
    for (let i = 0; i < ls.length; i++) {
      const key = ls.key(i);
      if (!key || !key.startsWith(prefix)) continue;
      const draftKey = key.slice(prefix.length);
      const draft = loadPaymentClaimDraft(userId, draftKey);
      if (draft && (!targetId || draft.targetId === targetId)) {
        drafts.push(draft);
      }
    }
  } catch {
    return [];
  }
  return drafts.sort((a, b) => Date.parse(b.updatedAtISO) - Date.parse(a.updatedAtISO));
}

/**
 * Strips sensitive payment artifacts (UPI URIs, UPI IDs, long UTR/transaction references,
 * bearer tokens) before logging or classifying errors.
 */
export function sanitizePaymentDiagnostic(input: unknown): string {
  const raw =
    typeof input === "string"
      ? input
      : input && typeof input === "object" && "message" in input && typeof (input as { message: unknown }).message === "string"
        ? (input as { message: string }).message
        : "";
  if (!raw) return "";
  return raw
    .replace(/(upi|tez|phonepe|paytmmp|bhim):\/\/[^\s"'<>]+/gi, "[upi-intent]")
    .replace(/\b[a-z0-9._-]{2,}@[a-z0-9.-]{2,}\b/gi, "[upi-id]")
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9._-]+\.[A-Za-z0-9._-]+\b/g, "[token]")
    .replace(/\b\d{8,24}\b/g, "[ref]")
    .trim();
}

export interface PaymentClaimErrorClassification {
  outcome: "REJECTED" | "UNKNOWN";
  translationKey: string;
  retryAllowedAfterReconcile: boolean;
}

const DETERMINISTIC_RULES: Array<{ test: RegExp; translationKey: string }> = [
  { test: /PICKUP_NOT_OFFERED/i, translationKey: "pay_err_pickup_not_offered" },
  { test: /SERVICE_PAYMENT_NOT_OFFERED/i, translationKey: "pay_err_service_pay_unavailable" },
  { test: /PAYMENTS_NOT_ENABLED|Seller feature payments is turned off/i, translationKey: "pay_err_payments_disabled" },
  { test: /CATALOG_NOT_ENABLED|Seller feature catalog is turned off/i, translationKey: "pay_err_catalog_disabled" },
  { test: /OWNER_CANNOT_SELF_PAY/i, translationKey: "pay_err_owner_self_pay" },
  { test: /PAYMENT_ALREADY_CLAIMED/i, translationKey: "pay_err_already_claimed" },
  { test: /PAYMENT_QUOTE_MISMATCH/i, translationKey: "pay_err_price_changed" },
  { test: /PRICE_CHANGED/i, translationKey: "pay_err_price_changed" },
  { test: /INSUFFICIENT_STOCK|ITEM_UNAVAILABLE|sold out|no longer available/i, translationKey: "pay_err_item_unavailable" },
  { test: /ITEM_NOT_FOUND/i, translationKey: "pay_err_item_missing" },
  { test: /INVALID_QUANTITY/i, translationKey: "pay_err_invalid_quantity" },
  { test: /INVALID_AMOUNT|MINIMUM_PAYMENT|POSITIVE_AMOUNT/i, translationKey: "pay_err_invalid_amount" },
  { test: /INVALID_TRANSITION/i, translationKey: "pay_err_invalid_state" },
  { test: /TARGET_UNAVAILABLE|TARGET_NOT_FOUND|APPOINTMENT_NOT_FOUND/i, translationKey: "pay_err_target_unavailable" },
  { test: /NOT_CUSTOMER|UNAUTHENTICATED|Sign in required/i, translationKey: "pay_err_signin_required" },
  { test: /CLAIM_CONFLICT/i, translationKey: "pay_err_claim_conflict" },
  { test: /BLOCKED|not accepting/i, translationKey: "pay_err_target_unavailable" },
];

export function classifyPaymentClaimError(err: unknown): PaymentClaimErrorClassification {
  const rpcCode =
    err && typeof err === "object" && "rpcCode" in err && typeof (err as { rpcCode: unknown }).rpcCode === "string"
      ? (err as { rpcCode: string }).rpcCode
      : "";
  const sanitized = rpcCode ? `${rpcCode} ${sanitizePaymentDiagnostic(err)}`.trim() : sanitizePaymentDiagnostic(err);
  const status =
    err && typeof err === "object" && "status" in err && typeof (err as { status: unknown }).status === "number"
      ? (err as { status: number }).status
      : undefined;

  for (const rule of DETERMINISTIC_RULES) {
    if (rule.test.test(sanitized)) {
      return {
        outcome: "REJECTED",
        translationKey: rule.translationKey,
        retryAllowedAfterReconcile: false,
      };
    }
  }

  // Network/timeout/5xx/abort or unrecognized server interruption -> outcome unknown.
  // Never advise the customer to pay again blindly.
  if (
    status == null ||
    status >= 500 ||
    status === 408 ||
    status === 429 ||
    /network|fetch|timeout|timed out|abort|offline|connection|reset|ECONN|ENOTFOUND|PGRST/i.test(sanitized)
  ) {
    return {
      outcome: "UNKNOWN",
      translationKey: "pay_err_unknown_outcome",
      retryAllowedAfterReconcile: true,
    };
  }

  // Remaining deterministic 4xx business validation rejection
  return {
    outcome: "REJECTED",
    translationKey: "pay_err_generic_rejected",
    retryAllowedAfterReconcile: false,
  };
}

/**
 * Determines whether itemized WalkInPaySheet can be exposed for a business BEFORE showing UPI QR/claim actions.
 * Keeps `stay` (PG) blocked from walk-in room item cart claims and blocks disabled/inactive listings.
 */
export function canOfferWalkInCatalogPay(
  b: Pick<
    Business,
    | "status"
    | "ownerEnabled"
    | "catalog"
    | "operatingModel"
    | "packageKey"
    | "categoryName"
    | "subCategory"
    | "categoryId"
    | "bookingsEnabled"
    | "fulfillmentCapabilities"
    | "enabledFeatures"
    | "featuresConfigured"
    | "planTools"
  > | null | undefined,
): boolean {
  if (!b) return false;
  if (b.status && b.status !== "ACTIVE") return false;
  if (b.ownerEnabled === false) return false;
  if (!canStartSellerWork(b, "payments") || !canStartSellerWork(b, "catalog")) return false;
  if (!Array.isArray(b.catalog) || b.catalog.length === 0) return false;
  if (resolvePackage(b) === "stay") return false;
  return b.catalog.some((item) => item.stockStatus !== "OUT_OF_STOCK");
}

export function resolveWalkInPaymentOperation(
  b: Pick<Business, "operatingModel" | "packageKey" | "categoryName" | "subCategory" | "categoryId" | "catalog">,
): WalkInPaymentOperation {
  return isCommerceBusiness(b) ? "RETAIL_PICKUP" : "SERVICE_PAYMENT";
}

export type ClaimEnginePhase =
  | "IDLE"
  | "SUBMITTING"
  | "CHECKING"
  | "UNKNOWN"
  | "NOT_RECORDED"
  | "ERROR"
  | "SAVED_PENDING";

export interface ClaimEngineSaveResult {
  id?: string | null;
  paymentStatus?: string | null;
  paymentMethod?: string | null;
  paymentAmount?: number | null;
}

export interface ClaimEngineReconcileResult {
  outcome: "FOUND" | "NOT_FOUND" | "UNREACHABLE";
  record?: ClaimEngineSaveResult | null;
}

export interface ClaimEngineSnapshot {
  phase: ClaimEnginePhase;
  errorKey: string | null;
  retainedReference: string;
  lastMethod: PaymentMethod | null;
  savedRecord: ClaimEngineSaveResult | null;
  clientClaimId: string;
}

export function createPaymentClaimEngine(opts: {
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
  }) => Promise<ClaimEngineSaveResult>;
  reconcileFn?: (clientClaimId: string) => Promise<ClaimEngineReconcileResult>;
  onSaved?: (record: ClaimEngineSaveResult) => void;
  onChange?: (snap: ClaimEngineSnapshot) => void;
}) {
  const initialDraft = loadPaymentClaimDraft(opts.userId, opts.draftKey);
  let inFlight = false;
  let snap: ClaimEngineSnapshot = {
    phase: initialDraft
      ? initialDraft.status === "UNKNOWN" || initialDraft.status === "SUBMITTING"
        ? "UNKNOWN"
        : "IDLE"
      : "IDLE",
    errorKey: initialDraft ? "pay_err_unknown_outcome" : null,
    retainedReference: initialDraft?.reference ?? "",
    lastMethod: initialDraft?.method ?? null,
    savedRecord: null,
    clientClaimId: initialDraft?.clientClaimId || createClientClaimId(),
  };

  function emit(patch: Partial<ClaimEngineSnapshot>) {
    snap = { ...snap, ...patch };
    opts.onChange?.(snap);
  }

  function markSaved(record: ClaimEngineSaveResult) {
    clearPaymentClaimDraft(opts.userId, opts.draftKey);
    emit({
      phase: "SAVED_PENDING",
      errorKey: null,
      savedRecord: record,
    });
    opts.onSaved?.(record);
  }

  async function checkStatus(): Promise<ClaimEngineReconcileResult> {
    if (inFlight) return { outcome: "UNREACHABLE" };
    if (!opts.reconcileFn) {
      emit({ phase: "UNKNOWN", errorKey: "pay_err_unknown_outcome" });
      return { outcome: "UNREACHABLE" };
    }
    inFlight = true;
    emit({ phase: "CHECKING" });
    try {
      const res = await opts.reconcileFn(snap.clientClaimId);
      if (res.outcome === "FOUND" && res.record) {
        markSaved(res.record);
      } else if (res.outcome === "NOT_FOUND") {
        emit({ phase: "NOT_RECORDED", errorKey: "pay_status_not_recorded" });
      } else {
        emit({ phase: "UNKNOWN", errorKey: "pay_err_unknown_outcome" });
      }
      return res;
    } catch {
      emit({ phase: "UNKNOWN", errorKey: "pay_err_unknown_outcome" });
      return { outcome: "UNREACHABLE" };
    } finally {
      inFlight = false;
    }
  }

  async function submitClaim(
    method: PaymentMethod,
    reference: string | null,
    meta?: {
      amount: number | null;
      packageName?: string;
      note?: string | null;
      items?: PaymentClaimDraft["items"];
    },
  ) {
    if (inFlight || snap.phase === "SAVED_PENDING") return;

    const cleanRef = reference?.trim() || null;
    emit({
      retainedReference: cleanRef !== null ? cleanRef : snap.retainedReference,
      lastMethod: method,
    });

    if (snap.phase === "UNKNOWN" && opts.reconcileFn) {
      const recon = await checkStatus();
      if (recon.outcome !== "NOT_FOUND") return;
    }

    const claimId = snap.clientClaimId || createClientClaimId();
    if (!snap.clientClaimId) emit({ clientClaimId: claimId });

    inFlight = true;
    emit({ phase: "SUBMITTING", errorKey: null });

    const nowISO = new Date().toISOString();
    const draft: PaymentClaimDraft = {
      draftKey: opts.draftKey,
      userId: opts.userId ?? "",
      targetId: opts.targetId,
      targetType: opts.targetType,
      appointmentId: opts.appointmentId,
      clientClaimId: claimId,
      operation: opts.operation,
      method,
      amount: meta?.amount ?? null,
      reference: cleanRef,
      note: meta?.note ?? null,
      packageName: meta?.packageName,
      items: meta?.items,
      status: "SUBMITTING",
      createdAtISO: initialDraft?.createdAtISO ?? nowISO,
      updatedAtISO: nowISO,
    };
    if (opts.userId) savePaymentClaimDraft(draft);

    try {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        throw new Error("network offline");
      }
      const saved = await opts.submitFn({
        clientClaimId: claimId,
        method,
        reference: cleanRef,
      });
      markSaved(saved);
    } catch (err) {
      const classified = classifyPaymentClaimError(err);
      if (classified.outcome === "UNKNOWN") {
        if (opts.reconcileFn) {
          try {
            const recon = await opts.reconcileFn(claimId);
            if (recon.outcome === "FOUND" && recon.record) {
              markSaved(recon.record);
              return;
            }
            if (recon.outcome === "NOT_FOUND") {
              emit({ phase: "NOT_RECORDED", errorKey: "pay_status_not_recorded" });
              return;
            }
          } catch {
            /* keep UNKNOWN */
          }
        }
        if (opts.userId) {
          savePaymentClaimDraft({
            ...draft,
            status: "UNKNOWN",
            updatedAtISO: new Date().toISOString(),
          });
        }
        emit({ phase: "UNKNOWN", errorKey: classified.translationKey });
      } else {
        clearPaymentClaimDraft(opts.userId, opts.draftKey);
        emit({
          phase: "ERROR",
          errorKey: classified.translationKey,
          clientClaimId: createClientClaimId(),
        });
      }
    } finally {
      inFlight = false;
    }
  }

  return {
    getSnapshot: () => snap,
    hasRestoredDraft: () => Boolean(initialDraft),
    setRetainedReference: (ref: string) => emit({ retainedReference: ref }),
    submitClaim,
    checkStatus,
    resetForRetry: () => {
      clearPaymentClaimDraft(opts.userId, opts.draftKey);
      emit({ phase: "IDLE", errorKey: null, clientClaimId: createClientClaimId() });
    },
  };
}
