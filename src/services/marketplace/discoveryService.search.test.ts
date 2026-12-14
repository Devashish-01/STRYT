import { beforeEach, describe, expect, it, vi } from "vitest";

const rpcCalls = vi.hoisted(() => vi.fn());
const guestFlag = vi.hoisted(() => ({ isGuest: true }));
const rpcError = vi.hoisted(() => ({ current: null as null | { code: string; message: string } }));

vi.mock("@/lib/supabaseClient", () => ({
  getSupabase: () => ({
    rpc: (name: string, args: Record<string, unknown>) => {
      rpcCalls(name, args);
      return Promise.resolve({ data: rpcError.current ? null : [], error: rpcError.current });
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
    rpcError.current = null;
    vi.unstubAllGlobals();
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

  it("uses the app-wide radius when the caller gives none", async () => {
    guestFlag.isGuest = false;
    vi.stubGlobal("localStorage", { getItem: (k: string) => (k === "settings_radius" ? "100" : null) });
    await discoveryService.search("tea", { lat: 18.52, lng: 73.85 });
    expect(rpcCalls).toHaveBeenCalledWith("search_businesses_nearby", expect.objectContaining({ in_radius_km: 100 }));
  });

  it("uses search_businesses_nearby without coords for signed-in users missing a saved location", async () => {
    guestFlag.isGuest = false;
    await discoveryService.search("banyan roast", { radius: 25 });
    expect(rpcCalls).toHaveBeenCalledWith(
      "search_businesses_nearby",
      expect.objectContaining({ in_q: "banyan roast", in_lat: undefined, in_lng: undefined, in_radius_km: 25 })
    );
  });

  it("reports a failed search instead of returning an unbounded list", async () => {
    guestFlag.isGuest = false;
    rpcError.current = { code: "57014", message: "canceling statement due to statement timeout" };
    await expect(discoveryService.search("tea", { lat: 18.52, lng: 73.85, radius: 5 })).rejects.toThrow();
  });
});
