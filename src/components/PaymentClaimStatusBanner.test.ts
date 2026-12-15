import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import en from "@/lib/i18n/en";

vi.mock("@/lib/i18n", () => ({
  useI18n: () => ({
    t: (k: string) => en[k as keyof typeof en] ?? k,
    tf: (k: string, vars: Record<string, string>) => {
      let s = en[k as keyof typeof en] ?? k;
      for (const [vk, vv] of Object.entries(vars)) s = s.replace(`{${vk}}`, vv);
      return s;
    },
  }),
}));

import { PaymentClaimStatusBanner } from "./PaymentClaimStatusBanner";

function renderBanner(phase: Parameters<typeof PaymentClaimStatusBanner>[0]["phase"], errorKey: string | null = null) {
  return renderToStaticMarkup(
    createElement(PaymentClaimStatusBanner, {
      phase,
      errorKey,
      savedRecord: phase === "SAVED_PENDING" ? { id: "a_1", paymentStatus: "PENDING_CONFIRM", paymentMethod: "UPI", paymentAmount: 175 } : null,
      amount: 175,
      method: "UPI",
      retainedReference: "423187654321",
      onCheckStatus: vi.fn(),
      onContactSupport: vi.fn(),
      onRetrySavedDraft: vi.fn(),
      onViewAppointments: vi.fn(),
      onDone: vi.fn(),
    }),
  );
}

describe("PaymentClaimStatusBanner", () => {
  it("renders Awaiting business verification only after the claim is saved", () => {
    const saved = renderBanner("SAVED_PENDING");
    expect(saved).toContain("Awaiting business verification");
    expect(saved).toContain("View status");
    expect(saved).toContain("Done");

    expect(renderBanner("IDLE")).toBe("");
    expect(renderBanner("SUBMITTING")).toBe("");
  });

  it("renders exact safe unknown-outcome guidance without advising re-payment or leaking reference numbers", () => {
    const unknown = renderBanner("UNKNOWN", "pay_err_unknown_outcome");
    expect(unknown).toContain("We couldn’t confirm your payment report. If money was debited, don’t pay again. Check status or contact support.");
    expect(unknown).toContain("Check status");
    expect(unknown).toContain("Contact support");
    expect(unknown).not.toContain("423187654321");
  });

  it("renders friendly rejection copy and never exposes PICKUP_NOT_OFFERED", () => {
    const rejected = renderBanner("ERROR", "pay_err_pickup_not_offered");
    expect(rejected).toContain("doesn&#x27;t accept counter pickup orders");
    expect(rejected).not.toContain("PICKUP_NOT_OFFERED");
    expect(rejected).not.toContain("Awaiting business verification");
  });
});
