import { beforeEach, describe, expect, it, vi } from "vitest";

const rpcCalls: { name: string; args?: any }[] = [];
let mockUserId: string | null = "user-1";
let rpcResponder: (name: string, args?: any) => { data: any; error: any } = () => ({ data: null, error: null });

vi.mock("@/lib/supabaseClient", () => ({
  currentUserId: async () => mockUserId,
  getSupabase: () => ({
    rpc: async (name: string, args?: any) => {
      rpcCalls.push({ name, args });
      return rpcResponder(name, args);
    },
    from: () => ({
      select: () => ({
        eq: () => ({
          order: () => ({
            order: async () => ({ data: [], error: null }),
          }),
        }),
      }),
    }),
  }),
}));

import { currentBillingMonth, pgService } from "./pgService";

const sampleResidentRow = {
  id: "res-1",
  business_id: "biz-pg-1",
  catalog_item_id: "cat-1",
  user_id: "user-1",
  resident_name: "Aarav Sharma",
  resident_phone: "9876543210",
  room_label: "204",
  bed_label: "Bed B",
  monthly_rent: 8500,
  deposit_amount: 10000,
  due_day: 5,
  move_in_date: "2026-12-01",
  move_out_date: null,
  invite_code: "K7M2P9",
  link_status: "LINKED",
  status: "ACTIVE",
  notes: "Corner bed",
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-01T10:00:00Z",
};

const sampleDueRow = {
  id: "due-1",
  resident_id: "res-1",
  business_id: "biz-pg-1",
  billing_month: "2026-12",
  title: "Monthly Rent",
  amount: 8500,
  due_date: "2026-12-05",
  status: "PENDING_CONFIRM",
  payment_method: "UPI",
  reference: "UTR424242",
  claimed_by_user_id: "user-1",
  claimed_at: "2026-12-05T11:00:00Z",
  confirmed_by_user_id: null,
  confirmed_at: null,
  rejection_reason: null,
  created_at: "2026-12-01T08:00:00Z",
  pg_residents: { resident_name: "Aarav Sharma", room_label: "204", bed_label: "Bed B" },
};

beforeEach(() => {
  mockUserId = "user-1";
  rpcCalls.length = 0;
  rpcResponder = () => ({ data: null, error: null });
});

describe("pgService", () => {
  it("formats billing month as zero-padded YYYY-MM", () => {
    expect(currentBillingMonth(new Date(2026, 0, 15))).toBe("2026-01");
    expect(currentBillingMonth(new Date(2026, 11, 6))).toBe("2026-12");
  });

  it("clamps dueDay, rounds rent amounts, and maps resident fields on upsertResident", async () => {
    rpcResponder = () => ({ data: sampleResidentRow, error: null });

    const saved = await pgService.upsertResident({
      businessId: "biz-pg-1",
      residentName: "Aarav Sharma",
      residentPhone: "9876543210",
      roomLabel: "204",
      bedLabel: "Bed B",
      monthlyRent: 8499.6,
      depositAmount: 10000.2,
      dueDay: 35,
      inviteAlias: "@aarav",
    });

    expect(rpcCalls[0]).toEqual({
      name: "pg_upsert_resident",
      args: expect.objectContaining({
        p_business_id: "biz-pg-1",
        p_monthly_rent: 8500,
        p_deposit_amount: 10000,
        p_due_day: 28,
        p_invite_alias: "@aarav",
      }),
    });
    expect(saved.residentName).toBe("Aarav Sharma");
    expect(saved.linkStatus).toBe("LINKED");
    expect(saved.inviteCode).toBe("K7M2P9");
  });

  it("normalizes join code to trimmed uppercase in acceptInvite", async () => {
    rpcResponder = () => ({ data: sampleResidentRow, error: null });

    await pgService.acceptInvite({ inviteCode: "  k7m2p9  " });
    expect(rpcCalls[0]).toEqual({
      name: "pg_accept_stay_invite",
      args: { p_resident_id: undefined, p_invite_code: "K7M2P9" },
    });
  });

  it("skips stay/invite RPCs for signed-out guests and maps stay data for signed-in residents", async () => {
    mockUserId = null;
    expect(await pgService.myStays()).toEqual([]);
    expect(await pgService.myPendingInvites()).toEqual([]);
    expect(rpcCalls).toHaveLength(0);

    mockUserId = "user-1";
    rpcResponder = (name) => {
      if (name === "pg_my_stays") {
        return {
          data: [
            {
              resident_id: "res-1",
              business_id: "biz-pg-1",
              business_name: "Lakshmi Boys PG",
              business_avatar: null,
              business_area: "Kothrud",
              business_city: "Pune",
              business_phone: "9988776655",
              business_upi_id: "lakshmi@upi",
              business_upi_qr_path: null,
              room_label: "204",
              bed_label: "Bed B",
              monthly_rent: 8500,
              deposit_amount: 10000,
              due_day: 5,
              move_in_date: "2026-12-01",
              move_out_date: null,
              link_status: "LINKED",
              status: "ACTIVE",
            },
          ],
          error: null,
        };
      }
      return { data: [], error: null };
    };

    const stays = await pgService.myStays();
    expect(stays).toHaveLength(1);
    expect(stays[0]).toMatchObject({
      residentId: "res-1",
      businessName: "Lakshmi Boys PG",
      businessArea: "Kothrud",
      businessUpiId: "lakshmi@upi",
      monthlyRent: 8500,
    });
  });

  it("passes rent generation, payment claim, decision, and ticket RPC arguments accurately", async () => {
    rpcResponder = (name) => {
      if (name === "pg_generate_monthly_rent") return { data: { generatedCount: 4, billingMonth: "2026-12" }, error: null };
      if (name === "pg_claim_rent_payment" || name === "pg_decide_rent_payment") return { data: sampleDueRow, error: null };
      return {
        data: {
          id: "tkt-1",
          business_id: "biz-pg-1",
          resident_id: "res-1",
          created_by_user_id: "user-1",
          category: "WIFI",
          title: "Router offline on 2nd floor",
          description: "No signal since morning",
          status: "OPEN",
          resolution_note: null,
          created_at: "2026-12-06T09:00:00Z",
          updated_at: "2026-12-06T09:00:00Z",
        },
        error: null,
      };
    };

    const gen = await pgService.generateMonthlyRent("biz-pg-1", "2026-12");
    expect(gen).toEqual({ generatedCount: 4, billingMonth: "2026-12" });

    const claimed = await pgService.claimRentPayment("due-1", "UPI", "UTR424242");
    expect(claimed.status).toBe("PENDING_CONFIRM");
    expect(claimed.residentName).toBe("Aarav Sharma");

    await pgService.decideRentPayment("due-1", "CONFIRM");
    expect(rpcCalls[2]).toEqual({
      name: "pg_decide_rent_payment",
      args: { p_due_id: "due-1", p_action: "CONFIRM", p_reason: undefined },
    });

    const ticket = await pgService.createTicket("res-1", "WIFI", "Router offline on 2nd floor", "No signal since morning");
    expect(ticket.category).toBe("WIFI");
    expect(ticket.status).toBe("OPEN");
  });
});
