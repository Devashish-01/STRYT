import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPaymentClaimEngine, type ClaimEngineSaveResult } from "@/lib/paymentClaims";

const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, String(v)); },
  removeItem: (k: string) => { store.delete(k); },
  clear: () => { store.clear(); },
  key: (i: number) => Array.from(store.keys())[i] ?? null,
  get length() { return store.size; },
} as Storage;

describe("ISSUE-042 payment claim engine concurrency, reload, and reconciliation", () => {
  beforeEach(() => {
    store.clear();
  });

  it("ignores rapid double taps and 10 simultaneous submissions while in flight", async () => {
    let resolveSubmit!: (v: ClaimEngineSaveResult) => void;
    const submitFn = vi.fn(
      () => new Promise<ClaimEngineSaveResult>((resolve) => { resolveSubmit = resolve; }),
    );
    const onSaved = vi.fn();

    const engine = createPaymentClaimEngine({
      userId: "u_1",
      draftKey: "walkin:b_svc:SERVICE_PAYMENT",
      targetId: "b_svc",
      targetType: "BUSINESS",
      operation: "SERVICE_PAYMENT",
      submitFn,
      onSaved,
    });

    const attempts = Array.from({ length: 10 }, () =>
      engine.submitClaim("UPI", "423187654321", { amount: 175 }),
    );

    expect(submitFn).toHaveBeenCalledTimes(1);
    expect(engine.getSnapshot().phase).toBe("SUBMITTING");

    resolveSubmit({ id: "apt_1", paymentStatus: "PENDING_CONFIRM", paymentMethod: "UPI", paymentAmount: 175 });
    await Promise.all(attempts);

    expect(engine.getSnapshot().phase).toBe("SAVED_PENDING");
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it("recovers automatically after a lost HTTP response when server already persisted the claim", async () => {
    const submitFn = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    const reconcileFn = vi.fn().mockResolvedValue({
      outcome: "FOUND" as const,
      record: { id: "apt_saved", paymentStatus: "PENDING_CONFIRM", paymentMethod: "UPI", paymentAmount: 175 },
    });

    const engine = createPaymentClaimEngine({
      userId: "u_1",
      draftKey: "walkin:b_svc:SERVICE_PAYMENT",
      targetId: "b_svc",
      targetType: "BUSINESS",
      operation: "SERVICE_PAYMENT",
      submitFn,
      reconcileFn,
    });

    await engine.submitClaim("UPI", "999988887777", { amount: 175 });
    expect(reconcileFn).toHaveBeenCalledTimes(1);
    expect(engine.getSnapshot().phase).toBe("SAVED_PENDING");
    expect(store.size).toBe(0);
  });

  it("retains UPI reference across offline UNKNOWN state + app restart, then reconciles before retrying with same clientClaimId", async () => {
    const submitFn = vi.fn().mockRejectedValue({ message: "Gateway timeout", status: 504 });
    const reconcileFn = vi.fn().mockResolvedValue({ outcome: "UNREACHABLE" as const });

    const engine1 = createPaymentClaimEngine({
      userId: "u_1",
      draftKey: "walkin:b_svc:SERVICE_PAYMENT",
      targetId: "b_svc",
      targetType: "BUSINESS",
      operation: "SERVICE_PAYMENT",
      submitFn,
      reconcileFn,
    });
    const originalClaimId = engine1.getSnapshot().clientClaimId;

    await engine1.submitClaim("UPI", "555544443333", { amount: 175 });
    expect(engine1.getSnapshot().phase).toBe("UNKNOWN");
    expect(engine1.getSnapshot().retainedReference).toBe("555544443333");

    // Attempting a blind re-submit while UNKNOWN reconciles FIRST instead of hitting write RPC again
    const reconcileFn2 = vi.fn().mockResolvedValue({ outcome: "NOT_FOUND" as const });
    const submitFn2 = vi.fn().mockResolvedValue({
      id: "apt_reconciled",
      paymentStatus: "PENDING_CONFIRM",
      paymentMethod: "UPI",
      paymentAmount: 175,
    });

    // Simulate fresh instance after reload/restart reading from persisted localStorage draft
    const engine2 = createPaymentClaimEngine({
      userId: "u_1",
      draftKey: "walkin:b_svc:SERVICE_PAYMENT",
      targetId: "b_svc",
      targetType: "BUSINESS",
      operation: "SERVICE_PAYMENT",
      submitFn: submitFn2,
      reconcileFn: reconcileFn2,
    });

    expect(engine2.hasRestoredDraft()).toBe(true);
    expect(engine2.getSnapshot().phase).toBe("UNKNOWN");
    expect(engine2.getSnapshot().retainedReference).toBe("555544443333");
    expect(engine2.getSnapshot().clientClaimId).toBe(originalClaimId);

    // Clicking Check status reconciles with the server WITHOUT sending a duplicate write request
    const recon1 = await engine2.checkStatus();
    expect(recon1.outcome).toBe("NOT_FOUND");
    expect(reconcileFn2).toHaveBeenCalledWith(originalClaimId);
    expect(submitFn2).not.toHaveBeenCalled();
    expect(engine2.getSnapshot().phase).toBe("NOT_RECORDED");

    // Explicit user retry after confirmed NOT_FOUND sends report with the EXACT same clientClaimId and reference
    await engine2.submitClaim("UPI", engine2.getSnapshot().retainedReference, { amount: 175 });
    expect(submitFn2).toHaveBeenCalledWith({
      clientClaimId: originalClaimId,
      method: "UPI",
      reference: "555544443333",
    });
    expect(engine2.getSnapshot().phase).toBe("SAVED_PENDING");
    expect(store.size).toBe(0);
  });

  it("reconciles UNKNOWN state automatically before any submitAttempt and stops at SAVED_PENDING if server already recorded it", async () => {
    const submitFail = vi.fn().mockRejectedValue({ message: "timeout", status: 504 });
    const reconcileOffline = vi.fn().mockResolvedValue({ outcome: "UNREACHABLE" as const });
    const engine1 = createPaymentClaimEngine({
      userId: "u_1",
      draftKey: "walkin:b_svc2:SERVICE_PAYMENT",
      targetId: "b_svc2",
      targetType: "BUSINESS",
      operation: "SERVICE_PAYMENT",
      submitFn: submitFail,
      reconcileFn: reconcileOffline,
    });
    await engine1.submitClaim("UPI", "777766665555", { amount: 250 });

    const submitRetry = vi.fn();
    const reconcileFound = vi.fn().mockResolvedValue({
      outcome: "FOUND" as const,
      record: { id: "apt_lost_resp", paymentStatus: "PENDING_CONFIRM", paymentMethod: "UPI", paymentAmount: 250 },
    });
    const engine2 = createPaymentClaimEngine({
      userId: "u_1",
      draftKey: "walkin:b_svc2:SERVICE_PAYMENT",
      targetId: "b_svc2",
      targetType: "BUSINESS",
      operation: "SERVICE_PAYMENT",
      submitFn: submitRetry,
      reconcileFn: reconcileFound,
    });
    await engine2.submitClaim("UPI", engine2.getSnapshot().retainedReference, { amount: 250 });
    expect(reconcileFound).toHaveBeenCalledTimes(1);
    expect(submitRetry).not.toHaveBeenCalled();
    expect(engine2.getSnapshot().phase).toBe("SAVED_PENDING");
  });

  it("sets ERROR without keeping a blocking draft on deterministic server rejection", async () => {
    const submitFn = vi.fn().mockRejectedValue({
      message: "Counter pickup disabled",
      rpcCode: "PICKUP_NOT_OFFERED",
      status: 400,
    });

    const engine = createPaymentClaimEngine({
      userId: "u_1",
      draftKey: "cart:b_pg",
      targetId: "b_pg",
      targetType: "BUSINESS",
      operation: "RETAIL_PICKUP",
      submitFn,
    });

    await engine.submitClaim("UPI", "111122223333", { amount: 500 });
    expect(engine.getSnapshot().phase).toBe("ERROR");
    expect(engine.getSnapshot().errorKey).toBe("pay_err_pickup_not_offered");
    expect(store.size).toBe(0);
  });
});
