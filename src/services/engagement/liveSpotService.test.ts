import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("@/lib/supabaseClient", () => ({ getSupabase: () => ({ rpc }) }));

import { isMissingFeature, liveSpotService } from "./liveSpotService";

beforeEach(() => rpc.mockReset());

describe("liveSpotService on a server without the feature", () => {
  const missing = { data: null, error: { code: "PGRST202", message: "Could not find the function" } };

  it("is quietly off", async () => {
    rpc.mockResolvedValue(missing);
    expect(await liveSpotService.status("p1")).toBeNull();
    expect(await liveSpotService.update("p1", { lat: 22.7, lng: 75.8 })).toBe(false);
    expect((await liveSpotService.context(["p1"], 22.7, 75.8)).size).toBe(0);
  });

  it("recognises the missing-function codes only", () => {
    expect(isMissingFeature(missing.error)).toBe(true);
    expect(isMissingFeature({ code: "42501", message: "NOT_PROVIDER_OWNER" })).toBe(false);
    expect(isMissingFeature(null)).toBe(false);
  });
});

describe("liveSpotService", () => {
  it("maps the context rows", async () => {
    rpc.mockResolvedValue({
      data: [{ provider_id: "p1", last_active_at: "2026-12-18T05:00:00Z", is_live: true, distance_km: "1.2", outside_service_area: false, at_base: false }],
      error: null,
    });
    const map = await liveSpotService.context(["p1", "p1", ""], 22.7, 75.8);
    expect(rpc).toHaveBeenCalledWith("provider_content_context", { in_provider_ids: ["p1"], in_lng: 75.8, in_lat: 22.7 });
    expect(map.get("p1")).toEqual({ lastActiveAt: "2026-12-18T05:00:00Z", isLive: true, distanceKm: 1.2, outsideServiceArea: false, atBase: false });
  });

  it("does not ask without a viewer location", async () => {
    await liveSpotService.context(["p1"], 0, 0);
    expect(rpc).not.toHaveBeenCalled();
  });
});
