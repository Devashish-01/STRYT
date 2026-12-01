import { describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ range: vi.fn(), or: vi.fn(), order: vi.fn(), limit: vi.fn(), is: vi.fn(), lt: vi.fn() }));
vi.mock("@/lib/supabaseClient", () => ({
  currentUserId: vi.fn().mockResolvedValue("test-user"),
  getSupabase: () => {
    const query = {
      select: () => query,
      eq: () => query,
      order: (...args: unknown[]) => { db.order(...args); return query; },
      or: (...args: unknown[]) => { db.or(...args); return query; },
      is: (...args: unknown[]) => { db.is(...args); return query; },
      lt: (...args: unknown[]) => { db.lt(...args); return query; },
      range: db.range,
      limit: db.limit,
    };
    return { from: () => query };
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
