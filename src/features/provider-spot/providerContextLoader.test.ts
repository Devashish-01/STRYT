import { beforeEach, describe, expect, it, vi } from "vitest";

const context = vi.hoisted(() => vi.fn());
vi.mock("@/services/engagement/liveSpotService", () => ({ liveSpotService: { context } }));

import { loadProviderContext, resetProviderContextForTests } from "./providerContextLoader";

const row = { isLive: true, distanceKm: 1, outsideServiceArea: false, atBase: false };

beforeEach(() => {
  resetProviderContextForTests();
  context.mockReset();
  context.mockResolvedValue(new Map([["p1", row], ["p2", { ...row, distanceKm: 2 }]]));
});

describe("loadProviderContext", () => {
  it("asks once for many cards and then serves the cache", async () => {
    const [a, b, c] = await Promise.all([
      loadProviderContext("p1", 22.7, 75.8),
      loadProviderContext("p2", 22.7, 75.8),
      loadProviderContext("p1", 22.7, 75.8),
    ]);
    expect(context).toHaveBeenCalledTimes(1);
    expect(context).toHaveBeenCalledWith(["p1", "p2"], 22.7, 75.8);
    expect(a).toEqual(row);
    expect(c).toEqual(row);
    expect(b?.distanceKm).toBe(2);
    await loadProviderContext("p1", 22.7, 75.8);
    expect(context).toHaveBeenCalledTimes(1);
  });

  it("checks the current spot for a new post even if its author has a cached label", async () => {
    await loadProviderContext("p1", 22.7, 75.8);
    context.mockResolvedValueOnce(new Map([["p1", { ...row, distanceKm: 9 }]]));
    expect((await loadProviderContext("p1", 22.7, 75.8, true))?.distanceKm).toBe(9);
  });

  it("returns nothing when the server has no answer", async () => {
    context.mockRejectedValueOnce(new Error("offline"));
    expect(await loadProviderContext("p9", 22.7, 75.8)).toBeUndefined();
  });
});
