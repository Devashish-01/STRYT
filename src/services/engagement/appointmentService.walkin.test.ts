import { beforeEach, describe, expect, it, vi } from "vitest";
import { appointmentService } from "./appointmentService";

const rpc = vi.fn();
const maybeSingle = vi.fn();

vi.mock("@/lib/supabaseClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/supabaseClient")>()),
  currentUserId: async () => "cust_042",
  getSupabase: () => ({
    rpc,
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle,
          }),
        }),
      }),
    }),
  }),
}));

describe("ISSUE-042 appointmentService walk-in and idempotent claim paths", () => {
  beforeEach(() => {
    rpc.mockReset();
    maybeSingle.mockReset();
  });

  it("sends explicit SERVICE_PAYMENT operation, clientClaimId, and preserves line items", async () => {
    const claimId = "22222222-2222-4222-8222-222222222222";
    rpc.mockResolvedValue({
      data: {
        id: "apt_walkin_1",
        target_type: "BUSINESS",
        target_id: "b_mk_9333_pool",
        target_name: "PocketKings Billiards & Arcade",
        customer_user_id: "cust_042",
        customer_name: "Customer",
        scheduled_for: new Date().toISOString(),
        date_label: "Today",
        time_label: "Walk-in",
        package_id: "walkin_service",
        package_name: "8-Ball Slate Pool Table (1 Hour) x1",
        package_price: 175,
        status: "ACCEPTED",
        payment_status: "PENDING_CONFIRM",
        payment_method: "UPI",
        payment_amount: 175,
        created_at: new Date().toISOString(),
      },
      error: null,
    });

    const record = await appointmentService.createWalkInPayment({
      targetId: "b_mk_9333_pool",
      packageName: "8-Ball Slate Pool Table (1 Hour) x1",
      packagePrice: 175,
      method: "UPI",
      reference: "423187654321",
      operation: "SERVICE_PAYMENT",
      clientClaimId: claimId,
      items: [{ catalogItemId: "ci_mk_9333_p1", name: "8-Ball Slate Pool Table (1 Hour)", price: 175, quantity: 1 }],
    });

    expect(rpc).toHaveBeenCalledWith("appointment_create_walk_in_payment", expect.objectContaining({
      p_target_id: "b_mk_9333_pool",
      p_operation: "SERVICE_PAYMENT",
      p_client_claim_id: claimId,
      p_items: [{ catalog_item_id: "ci_mk_9333_p1", item_name: "8-Ball Slate Pool Table (1 Hour)", unit_price: 175, quantity: 1 }],
    }));
    expect(record.paymentStatus).toBe("PENDING_CONFIRM");
    expect(record.packageId).toBe("walkin_service");
  });

  it("never surfaces raw PICKUP_NOT_OFFERED code in the error message", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { message: "PICKUP_NOT_OFFERED", status: 400 },
    });

    let caught: unknown;
    try {
      await appointmentService.createWalkInPayment({
        targetId: "b_pg",
        packageName: "Room x1",
        packagePrice: 5000,
        method: "UPI",
        operation: "RETAIL_PICKUP",
        clientClaimId: "33333333-3333-4333-8333-333333333333",
        items: [{ catalogItemId: "ci_pg_1", name: "Room", price: 5000, quantity: 1 }],
      });
    } catch (e) {
      caught = e;
    }

    expect(caught).toBeInstanceOf(Error);
    expect((caught as Error).message).not.toContain("PICKUP_NOT_OFFERED");
    expect((caught as { rpcCode?: string }).rpcCode).toBe("PICKUP_NOT_OFFERED");
  });

  it("reconciles saved walk-in claims by client_claim_id", async () => {
    maybeSingle.mockResolvedValue({
      data: {
        id: "apt_walkin_saved",
        target_type: "BUSINESS",
        target_id: "b_mk_9333_pool",
        target_name: "PocketKings",
        customer_user_id: "cust_042",
        scheduled_for: new Date().toISOString(),
        status: "ACCEPTED",
        payment_status: "PENDING_CONFIRM",
        payment_method: "UPI",
        payment_amount: 175,
        created_at: new Date().toISOString(),
      },
      error: null,
    });

    const found = await appointmentService.findByClientClaimId("44444444-4444-4444-8444-444444444444");
    expect(found?.id).toBe("apt_walkin_saved");
    expect(found?.paymentStatus).toBe("PENDING_CONFIRM");
  });

  it("passes clientClaimId when claiming payment on an existing booking", async () => {
    const claimId = "55555555-5555-4555-8555-555555555555";
    rpc.mockResolvedValue({
      data: {
        id: "apt_booked_1",
        target_type: "BUSINESS",
        target_id: "b_mk_9333_pool",
        target_name: "PocketKings",
        customer_user_id: "cust_042",
        scheduled_for: new Date().toISOString(),
        status: "ACCEPTED",
        payment_status: "PENDING_CONFIRM",
        payment_method: "UPI",
        payment_amount: 175,
        created_at: new Date().toISOString(),
      },
      error: null,
    });

    await appointmentService.claimPayment("apt_booked_1", "UPI", 175, "UTR12345678", claimId);
    expect(rpc).toHaveBeenCalledWith("appointment_claim_payment", expect.objectContaining({
      p_id: "apt_booked_1",
      p_client_claim_id: claimId,
    }));
  });
});
