import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// Server-rendered with the hooks stubbed: checks what a customer and a seller see for a regular-visit plan (ISSUE-050).
vi.mock("@/store", () => ({ useApp: () => ({ showToast: vi.fn() }) }));
vi.mock("@/lib/i18n", () => ({
  useI18n: () => ({
    t: (k: string) => k,
    tf: (k: string, p: Record<string, string | number>) => `${k}:${Object.values(p).join("|")}`,
  }),
}));
vi.mock("@/lib/supabaseClient", () => ({ getSupabase: () => ({}), currentUserId: async () => null }));

import VisitPlanCard from "./VisitPlanCard";
import RegularVisitSheet from "./RegularVisitSheet";
import type { VisitPlan } from "@/services/engagement/visitPlanService";

const plan: VisitPlan = {
  id: "vp_1",
  targetType: "PROVIDER",
  targetId: "p_1",
  targetOwnerUserId: "owner",
  targetName: "Meena (Cook)",
  customerUserId: "c_1",
  customerName: "Asha",
  weekdays: [1, 2, 3, 4, 5, 6],
  visitTime: "08:00",
  startDate: "2026-12-21",
  pricePerVisit: 300,
  notes: "Lunch and dinner",
  status: "ACTIVE",
  createdAtISO: "2026-12-18T10:00:00Z",
};

describe("regular-visit screens", () => {
  it("shows the seller the customer, and the customer the seller, with days, time and price", () => {
    const seller = renderToStaticMarkup(createElement(VisitPlanCard, { plan, viewer: "SELLER" }));
    expect(seller).toContain("Asha");
    expect(seller).not.toContain("Meena");
    expect(seller).toContain("rv_mon_sat");
    expect(seller).toContain("8:00 AM");
    expect(seller).toContain("rv_per_visit:₹300");
    expect(seller).toContain("rv_status_ACTIVE");

    const customer = renderToStaticMarkup(createElement(VisitPlanCard, { plan, viewer: "CUSTOMER" }));
    expect(customer).toContain("Meena (Cook)");
  });

  it("explains a system pause", () => {
    const html = renderToStaticMarkup(createElement(VisitPlanCard, { plan: { ...plan, status: "PAUSED", pausedBy: "SYSTEM" }, viewer: "CUSTOMER" }));
    expect(html).toContain("rv_paused_by_system");
  });

  it("asks for days, time, dates, service and notes when requesting, and only days, time and end date when changing", () => {
    const request = renderToStaticMarkup(createElement(RegularVisitSheet, {
      targetType: "PROVIDER", targetId: "p_1", targetName: "Meena", services: [{ id: "s1", name: "Two meals" }],
      onDone: () => {}, onClose: () => {},
    }));
    expect(request).toContain("rv_sheet_title");
    expect(request).toContain('type="time"');
    expect(request).toContain("rv_start");
    expect(request).toContain("Two meals");
    expect(request).toContain("rv_send");

    const change = renderToStaticMarkup(createElement(RegularVisitSheet, {
      targetType: "PROVIDER", targetId: "p_1", targetName: "Meena", plan, onDone: () => {}, onClose: () => {},
    }));
    expect(change).toContain("rv_change_title");
    expect(change).not.toContain("rv_start");
    expect(change).not.toContain("rv_service");
    expect(change).toContain("rv_save_change");
  });
});
