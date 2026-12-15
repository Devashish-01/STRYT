import { beforeEach, describe, expect, it } from "vitest";
import {
  canOfferWalkInCatalogPay,
  classifyPaymentClaimError,
  clearPaymentClaimDraft,
  listPendingPaymentClaimDrafts,
  loadPaymentClaimDraft,
  resolveWalkInPaymentOperation,
  sanitizePaymentDiagnostic,
  savePaymentClaimDraft,
} from "./paymentClaims";
import type { Business } from "@/types";

const store = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => { store.set(k, String(v)); },
  removeItem: (k: string) => { store.delete(k); },
  clear: () => { store.clear(); },
  key: (i: number) => Array.from(store.keys())[i] ?? null,
  get length() { return store.size; },
} as Storage;

function baseBiz(over: Partial<Business> = {}): Business {
  return {
    id: "b_1",
    name: "Test Venue",
    categoryId: "c-other",
    categoryName: "Other",
    subCategory: "Pool & Snooker",
    city: "Pune",
    lat: 18.52,
    lng: 73.85,
    status: "ACTIVE",
    ownerEnabled: true,
    operatingModel: "SERVICE_APPOINTMENT",
    packageKey: "generic",
    enabledFeatures: ["bookings", "catalog", "payments", "queue"],
    featuresConfigured: true,
    catalog: [
      { id: "ci_1", name: "8-Ball Pool Table (1 Hour)", price: 200, salePrice: 175, stockStatus: "IN_STOCK" },
    ],
    ...over,
  } as Business;
}

describe("ISSUE-042 paymentClaims helpers", () => {
  beforeEach(() => {
    store.clear();
  });

  it("allows walk-in catalog payments for active service venues and blocks PG stays, inactive listings, and disabled payments", () => {
    const pocketKings = baseBiz();
    expect(canOfferWalkInCatalogPay(pocketKings)).toBe(true);
    expect(resolveWalkInPaymentOperation(pocketKings)).toBe("SERVICE_PAYMENT");

    const kirana = baseBiz({ operatingModel: "RETAIL_COMMERCE", packageKey: "shop" });
    expect(canOfferWalkInCatalogPay(kirana)).toBe(true);
    expect(resolveWalkInPaymentOperation(kirana)).toBe("RETAIL_PICKUP");

    const pg = baseBiz({ operatingModel: "SERVICE_APPOINTMENT", packageKey: "stay" });
    expect(canOfferWalkInCatalogPay(pg)).toBe(false);

    const noPayments = baseBiz({ enabledFeatures: ["bookings", "catalog"] });
    expect(canOfferWalkInCatalogPay(noPayments)).toBe(false);

    const suspended = baseBiz({ status: "SUSPENDED" });
    expect(canOfferWalkInCatalogPay(suspended)).toBe(false);

    const ownerPaused = baseBiz({ ownerEnabled: false });
    expect(canOfferWalkInCatalogPay(ownerPaused)).toBe(false);

    const allOut = baseBiz({ catalog: [{ id: "ci_1", name: "Slot", price: 100, description: "", image: "", stockStatus: "OUT_OF_STOCK" }] });
    expect(canOfferWalkInCatalogPay(allOut)).toBe(false);
  });

  it("scrubs UPI URIs, UPI IDs, UTR references, and JWTs from diagnostics", () => {
    const raw =
      "Failed calling upi://pay?pa=merchant@okhdfcbank&am=175.00 for merchant@okhdfcbank ref 423187654321 token eyJhbGciOiJIUzI1NiJ9.payload123.sig456";
    const cleaned = sanitizePaymentDiagnostic(raw);
    expect(cleaned).not.toContain("merchant@okhdfcbank");
    expect(cleaned).not.toContain("423187654321");
    expect(cleaned).not.toContain("eyJhbGci");
    expect(cleaned).not.toContain("upi://pay");
  });

  it("classifies deterministic rejections separately from unknown network/5xx outcomes", () => {
    expect(classifyPaymentClaimError({ message: "PICKUP_NOT_OFFERED", rpcCode: "PICKUP_NOT_OFFERED" })).toEqual({
      outcome: "REJECTED",
      translationKey: "pay_err_pickup_not_offered",
      retryAllowedAfterReconcile: false,
    });
    expect(classifyPaymentClaimError({ message: "PRICE_CHANGED" })).toEqual({
      outcome: "REJECTED",
      translationKey: "pay_err_price_changed",
      retryAllowedAfterReconcile: false,
    });
    expect(classifyPaymentClaimError(new TypeError("Failed to fetch"))).toEqual({
      outcome: "UNKNOWN",
      translationKey: "pay_err_unknown_outcome",
      retryAllowedAfterReconcile: true,
    });
    expect(classifyPaymentClaimError({ message: "Gateway timeout", status: 504 })).toEqual({
      outcome: "UNKNOWN",
      translationKey: "pay_err_unknown_outcome",
      retryAllowedAfterReconcile: true,
    });
  });

  it("persists and recovers pending drafts per user and business without mixing accounts", () => {
    savePaymentClaimDraft({
      draftKey: "walkin:b_1:SERVICE_PAYMENT",
      userId: "u_cust_1",
      targetId: "b_1",
      targetType: "BUSINESS",
      clientClaimId: "11111111-1111-4111-8111-111111111111",
      operation: "SERVICE_PAYMENT",
      method: "UPI",
      amount: 175,
      reference: "423187654321",
      status: "UNKNOWN",
      createdAtISO: new Date().toISOString(),
      updatedAtISO: new Date().toISOString(),
    });

    expect(loadPaymentClaimDraft("u_cust_1", "walkin:b_1:SERVICE_PAYMENT")?.reference).toBe("423187654321");
    expect(loadPaymentClaimDraft("u_other", "walkin:b_1:SERVICE_PAYMENT")).toBeNull();
    expect(listPendingPaymentClaimDrafts("u_cust_1", "b_1")).toHaveLength(1);
    clearPaymentClaimDraft("u_cust_1", "walkin:b_1:SERVICE_PAYMENT");
    expect(listPendingPaymentClaimDrafts("u_cust_1", "b_1")).toHaveLength(0);
  });
});
