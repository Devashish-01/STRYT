import { describe, it, expect, beforeEach, vi } from "vitest";

const rpc = vi.fn();
vi.mock("@/lib/supabaseClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/supabaseClient")>()),
  currentUserId: async () => "user-1",
  getSupabase: () => ({ rpc }),
}));

import { visitPlanService, visitPlanErrorText, weekdaysLabel, visitTimeLabel, rowToVisitPlan } from "./visitPlanService";
import { istTodayISO } from "@/components/appointments/visitPlanFormat";

const ROW = {
  id: "vp_1",
  target_type: "PROVIDER",
  target_id: "p_1",
  target_owner_user_id: "owner",
  target_name: "Cook",
  target_avatar: null,
  customer_user_id: "user-1",
  customer_name: "Asha",
  customer_avatar: null,
  service_id: null,
  service_name: null,
  weekdays: [0, 1, 2, 3, 4, 5, 6],
  visit_time: "08:00:00",
  start_date: "2026-12-19",
  end_date: null,
  price_per_visit: "300",
  notes: null,
  status: "PENDING",
  response_note: null,
  paused_by: null,
  cancelled_by: null,
  created_at: "2026-12-18T10:00:00Z",
};

describe("visitPlanService (ISSUE-050 regular visits)", () => {
  beforeEach(() => rpc.mockReset());

  it("sends the chosen days, time and dates to visit_plan_request", async () => {
    rpc.mockResolvedValue({ data: ROW, error: null });
    const plan = await visitPlanService.request({
      targetType: "PROVIDER",
      targetId: "p_1",
      weekdays: [1, 2, 3],
      visitTime: "08:00",
      startDate: "2026-12-19",
      notes: "  Lunch  ",
    });
    expect(rpc).toHaveBeenCalledWith("visit_plan_request", {
      p_target_type: "PROVIDER",
      p_target_id: "p_1",
      p_weekdays: [1, 2, 3],
      p_visit_time: "08:00",
      p_start_date: "2026-12-19",
      p_end_date: undefined,
      p_service_id: undefined,
      p_notes: "Lunch",
    });
    expect(plan.visitTime).toBe("08:00");
    expect(plan.pricePerVisit).toBe(300);
  });

  it("accepts with the seller's price per visit", async () => {
    rpc.mockResolvedValue({ data: { ...ROW, status: "ACTIVE" }, error: null });
    const plan = await visitPlanService.respond("vp_1", true, 250);
    expect(rpc).toHaveBeenCalledWith("visit_plan_respond", { p_plan_id: "vp_1", p_accept: true, p_price_per_visit: 250, p_note: undefined });
    expect(plan.status).toBe("ACTIVE");
  });

  it("turns server error codes into readable messages", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "PLAN_EXISTS" } });
    await expect(visitPlanService.setStatus("vp_1", "PAUSE")).rejects.toThrow("You already have a plan with this seller");
    expect(visitPlanErrorText(new Error("REGULAR_VISITS_OFF"))).toMatch(/doesn't take regular visits/);
  });

  it("labels days and times like the server does", () => {
    expect(weekdaysLabel([0, 1, 2, 3, 4, 5, 6])).toBe("Every day");
    expect(weekdaysLabel([5, 1, 2, 3, 4])).toBe("Mon–Fri");
    expect(weekdaysLabel([6, 1, 2, 3, 4, 5])).toBe("Mon–Sat");
    expect(weekdaysLabel([0, 3, 1])).toBe("Mon, Wed, Sun");
    expect(visitTimeLabel("08:00")).toBe("8:00 AM");
    expect(visitTimeLabel("12:30:00")).toBe("12:30 PM");
    expect(visitTimeLabel("00:05")).toBe("12:05 AM");
  });

  it("maps a row and computes today in India time", () => {
    expect(rowToVisitPlan(ROW).weekdays).toHaveLength(7);
    // 20:00 UTC on 18 Dec is 01:30 on 19 Dec in India.
    expect(istTodayISO(new Date("2026-12-18T20:00:00Z"))).toBe("2026-12-19");
  });
});
