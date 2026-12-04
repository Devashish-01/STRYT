import { describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  range: vi.fn(), or: vi.fn(), order: vi.fn(), limit: vi.fn(), is: vi.fn(), lt: vi.fn(),
  session: vi.fn(), rpc: vi.fn(), cacheRead: vi.fn(),
}));
vi.mock("@/lib/supabaseClient", () => ({
  currentUserId: vi.fn().mockResolvedValue("test-user"),
  getSupabase: () => {
    const query = {
      select: () => query,
      eq: () => query,
      gte: () => query,
      in: () => query,
      setHeader: db.cacheRead,
      order: (...args: unknown[]) => { db.order(...args); return query; },
      or: (...args: unknown[]) => { db.or(...args); return query; },
      is: (...args: unknown[]) => { db.is(...args); return query; },
      lt: (...args: unknown[]) => { db.lt(...args); return query; },
      range: db.range,
      limit: db.limit,
    };
    return { from: () => query, auth: { getSession: db.session }, rpc: db.rpc };
  },
}));

import { notificationService } from "./notificationService";

describe("notification history cursor", () => {
  it("uses the ID as the descending tie-breaker on every page", async () => {
    db.order.mockClear();
    db.or.mockClear();
    db.limit.mockResolvedValueOnce({ data: [], error: null });
    const cursor = { createdAt: "2026-11-01T12:00:00+00:00", id: "n_050" };
    await notificationService.list(undefined, cursor);
    expect(db.order.mock.calls).toEqual([
      ["created_at", { ascending: false, nullsFirst: false }],
      ["id", { ascending: false }],
    ]);
    expect(db.or).toHaveBeenCalledWith(
      'created_at.lt."2026-11-01T12:00:00+00:00",and(created_at.eq."2026-11-01T12:00:00+00:00",id.lt."n_050"),created_at.is.null',
    );
    expect(db.limit).toHaveBeenCalledWith(50);
  });
});

describe("getUnreadBreakdown", () => {
  it("counts every scope when unread notifications exceed one page", async () => {
    db.range.mockReset().mockImplementation(async (from: number, to: number) => ({
      data: Array.from({ length: Math.max(0, Math.min(to + 1, 501) - from) }, (_, i) => ({
        id: String(from + i),
        type: from + i === 500 ? "DELIVERY" : "SYSTEM",
        deep_link: from + i === 500 ? "/delivery" : "/notifications",
      })),
      error: null,
    }));

    const breakdown = await notificationService.getUnreadBreakdown();
    expect(db.range.mock.calls).toEqual([[0, 499], [500, 999]]);
    expect(breakdown).toEqual({
      all: 501,
      personal: 500,
      delivery: 1,
      byKey: { personal: 500, delivery: 1 },
    });
  });
});

describe("listRecentAcrossHats", () => {
  it("keeps a quiet hat from the next page and reports unread items beyond the preview", async () => {
    const createdAt = "2026-12-04T12:00:00Z";
    db.limit.mockReset()
      .mockResolvedValueOnce({
        data: Array.from({ length: 100 }, (_, i) => ({
          id: `personal-${100 - i}`,
          type: "SYSTEM",
          created_at: createdAt,
          is_read: false,
        })),
        error: null,
      })
      .mockResolvedValueOnce({
        data: [{
          id: "business-1",
          type: "APPOINTMENT",
          created_at: createdAt,
          deep_link: "/business/shop/manage/appointments",
          is_read: false,
        }],
        error: null,
      });

    const [personal, business] = await notificationService.listRecentAcrossHats();
    expect(personal?.items).toHaveLength(5);
    expect(personal?.unread).toBe(100);
    expect(business).toMatchObject({ hat: { scope: "BUSINESS", id: "shop" }, unread: 1 });
    expect(db.limit).toHaveBeenCalledTimes(2);
  });
});

describe("claimRecentDigest", () => {
  it("shares an account claim and pins its request to that account's session", async () => {
    db.rpc.mockClear();
    const session = { data: { session: { user: { id: "account-a" }, access_token: "session-a" } } };
    db.session.mockResolvedValueOnce(session).mockResolvedValueOnce(session);
    const setHeader = vi.fn().mockResolvedValueOnce({
      data: {
        from: "2026-12-04T00:00:00Z", through: "2026-12-04T12:00:00Z",
        groups: [{ scope: "BUSINESS", entityId: "shop-1", items: [], unread: 6 }],
      },
      error: null,
    });
    db.rpc.mockReturnValueOnce({ setHeader });
    const first = notificationService.claimRecentDigest("account-a");
    const resumed = notificationService.claimRecentDigest("account-a");
    const result = await first;
    expect(await resumed).toBe(result);
    expect(result).toMatchObject({ groups: [{ hat: { scope: "BUSINESS", id: "shop-1" }, unread: 6 }] });
    expect(db.rpc).toHaveBeenCalledOnce();
    expect(db.rpc).toHaveBeenLastCalledWith("claim_recent_notification_digest");
    expect(setHeader).toHaveBeenCalledWith("Authorization", "Bearer session-a");
  });

  it("does not claim another account's cooldown after the session has changed", async () => {
    db.rpc.mockClear();
    db.session.mockResolvedValueOnce({ data: { session: { user: { id: "account-b" }, access_token: "session-b" } } });
    expect(await notificationService.claimRecentDigest("account-a")).toBeNull();
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it("retains an undelivered digest across a startup gate and releases it after presentation", async () => {
    db.rpc.mockClear();
    const session = { data: { session: { user: { id: "account-c" }, access_token: "session-c" } } };
    db.session.mockResolvedValueOnce(session).mockResolvedValueOnce(session).mockResolvedValueOnce(session);
    db.rpc.mockReturnValueOnce({ setHeader: vi.fn().mockResolvedValueOnce({
      data: {
        from: "2026-12-04T00:00:00Z", through: "2026-12-04T12:00:00Z",
        groups: [{ scope: "CUSTOMER", entityId: null, items: [], unread: 1 }],
      },
      error: null,
    }) }).mockReturnValueOnce({ setHeader: vi.fn().mockResolvedValueOnce({ data: null, error: null }) });

    const interrupted = await notificationService.claimRecentDigest("account-c");
    const reopened = await notificationService.claimRecentDigest("account-c");
    expect(reopened).toBe(interrupted);
    expect(db.rpc).toHaveBeenCalledOnce();

    if (!reopened || "retryAfterSeconds" in reopened) throw new Error("Expected a digest");
    notificationService.confirmRecentDigestDisplayed(reopened);
    expect(await notificationService.claimRecentDigest("account-c")).toBeNull();
    expect(db.rpc).toHaveBeenCalledTimes(2);
  });

  it("checks authorization again before presenting a pending digest", async () => {
    db.rpc.mockClear();
    const session = { data: { session: { user: { id: "account-d" }, access_token: "session-d" } } };
    db.session.mockResolvedValueOnce(session).mockResolvedValueOnce(session);
    db.rpc.mockReturnValueOnce({ setHeader: vi.fn().mockResolvedValueOnce({
      data: {
        from: "2026-12-04T00:00:00Z", through: "2026-12-04T12:00:00Z",
        groups: [{ scope: "BUSINESS", entityId: "shop-1", items: [{ id: "n1" }], unread: 1 }],
      },
      error: null,
    }) });
    db.cacheRead.mockResolvedValueOnce({ data: [], error: null });

    expect(await notificationService.claimRecentDigest("account-d")).not.toBeNull();
    expect(await notificationService.claimRecentDigest("account-d")).toBeNull();
    expect(db.cacheRead).toHaveBeenCalledWith("Authorization", "Bearer session-d");
    expect(db.rpc).toHaveBeenCalledOnce();
  });
});
