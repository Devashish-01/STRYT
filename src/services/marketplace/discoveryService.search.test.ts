import { beforeEach, describe, expect, it, vi } from "vitest";

const rpcCalls = vi.hoisted(() => vi.fn());
const guestFlag = vi.hoisted(() => ({ isGuest: true }));

vi.mock("@/lib/supabaseClient", () => ({
  getSupabase: () => ({
    rpc: (name: string, args: Record<string, unknown>) => {
      rpcCalls(name, args);
      return Promise.resolve({ data: [], error: null });
    },
  }),
  currentUserId: vi.fn(async () => (guestFlag.isGuest ? null : "u-1")),
}));

vi.mock("@/lib/guestMode", async () => {
  const actual = await vi.importActual<typeof import("@/lib/guestMode")>("@/lib/guestMode");
  return {
    ...actual,
    isGuestSession: () => guestFlag.isGuest,
    clampRadiusForViewer: (km?: number) => {
      if (km == null) return km;
      return guestFlag.isGuest ? Math.min(km, actual.GUEST_RADIUS_KM) : km;
    },
  };
});

import { discoveryService } from "./discoveryService";

describe("discoveryService.search guest radius cap", () => {
  beforeEach(() => {
    rpcCalls.mockReset();
  });

  it("clamps location search radius to 1 km in guest sessions", async () => {
    guestFlag.isGuest = true;
    await discoveryService.search("tea", { lat: 18.52, lng: 73.85, radius: 25 });
    expect(rpcCalls).toHaveBeenCalledWith(
      "search_businesses_nearby",
      expect.objectContaining({ in_radius_km: 1 })
    );
    expect(rpcCalls).toHaveBeenCalledWith(
      "search_providers_nearby",
      expect.objectContaining({ in_radius_km: 1 })
    );
  });

  it("preserves caller radius for signed-in users", async () => {
    guestFlag.isGuest = false;
    await discoveryService.search("tea", { lat: 18.52, lng: 73.85, radius: 25 });
    expect(rpcCalls).toHaveBeenCalledWith(
      "search_businesses_nearby",
      expect.objectContaining({ in_radius_km: 25 })
    );
  });
});
