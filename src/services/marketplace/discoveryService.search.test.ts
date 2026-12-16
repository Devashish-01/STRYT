import { beforeEach, describe, expect, it, vi } from "vitest";

const rpcCalls = vi.hoisted(() => vi.fn());
const rpcData = vi.hoisted(() => ({ biz: [] as unknown[], prov: [] as unknown[] }));
const signedInFlag = vi.hoisted(() => ({ authed: true }));
const rpcError = vi.hoisted(() => ({ current: null as null | { code: string; message: string } }));

vi.mock("@/lib/supabaseClient", () => ({
  getSupabase: () => ({
    rpc: (name: string, args: Record<string, unknown>) => {
      rpcCalls(name, args);
      if (rpcError.current) return Promise.resolve({ data: null, error: rpcError.current });
      if (name === "search_businesses_nearby") return Promise.resolve({ data: rpcData.biz, error: null });
      if (name === "search_providers_nearby") return Promise.resolve({ data: rpcData.prov, error: null });
      return Promise.resolve({ data: [], error: null });
    },
  }),
  currentUserId: vi.fn(async () => (signedInFlag.authed ? "u-1" : null)),
}));

import { discoveryService } from "./discoveryService";

describe("discoveryService.search signed-in radius handling", () => {
  beforeEach(() => {
    signedInFlag.authed = true;
    rpcCalls.mockReset();
    rpcData.biz = [];
    rpcData.prov = [];
    rpcError.current = null;
    vi.unstubAllGlobals();
  });

  it("passes caller radius without artificial guest clamp", async () => {
    await discoveryService.search("tea", { lat: 18.52, lng: 73.85, radius: 25 });
    expect(rpcCalls).toHaveBeenCalledWith(
      "search_businesses_nearby",
      expect.objectContaining({ in_radius_km: 25 })
    );
    expect(rpcCalls).toHaveBeenCalledWith(
      "search_providers_nearby",
      expect.objectContaining({ in_radius_km: 25 })
    );
  });

  it("uses the app-wide radius when the caller gives none", async () => {
    vi.stubGlobal("localStorage", { getItem: (k: string) => (k === "settings_radius" ? "100" : null) });
    await discoveryService.search("tea", { lat: 18.52, lng: 73.85 });
    expect(rpcCalls).toHaveBeenCalledWith("search_businesses_nearby", expect.objectContaining({ in_radius_km: 100 }));
  });

  it("uses search_businesses_nearby without coords for signed-in users missing a saved location", async () => {
    await discoveryService.search("banyan roast", { radius: 25 });
    expect(rpcCalls).toHaveBeenCalledWith(
      "search_businesses_nearby",
      expect.objectContaining({ in_q: "banyan roast", in_lat: undefined, in_lng: undefined, in_radius_km: 25 })
    );
  });

  it("reports a failed search instead of returning an unbounded list", async () => {
    rpcError.current = { code: "57014", message: "canceling statement due to statement timeout" };
    await expect(discoveryService.search("tea", { lat: 18.52, lng: 73.85, radius: 5 })).rejects.toThrow();
  });
});

describe("discoveryService.searchUnified ISSUE-040 contract", () => {
  beforeEach(() => {
    signedInFlag.authed = true;
    rpcCalls.mockReset();
    rpcData.biz = [];
    rpcData.prov = [];
    rpcError.current = null;
    vi.unstubAllGlobals();
  });

  it("requests up to 100 rows for signed-in users and preserves selected radius without clamping", async () => {
    const signedRes = await discoveryService.searchUnified("pool", { lat: 18.52, lng: 73.85, radius: 25 });
    expect(signedRes.hasOrigin).toBe(true);
    expect(signedRes.radiusKm).toBe(25);
    expect(rpcCalls).toHaveBeenCalledWith(
      "search_businesses_nearby",
      expect.objectContaining({ in_limit: 100, in_radius_km: 25 }),
    );
  });

  it("leaves missing origin distances undefined instead of computing fake distance from DEFAULT_LAT/LNG", async () => {
    rpcData.biz = [
      { id: "b1", name: "Banyan Roast", lat: 18.52, lng: 73.85, status: "ACTIVE", owner_enabled: true },
    ];
    const res = await discoveryService.searchUnified("banyan roast", { radius: 5 });
    expect(res.hasOrigin).toBe(false);
    expect(res.businesses.data[0].distanceKm).toBeUndefined();
  });

  it("keeps missing listing coordinates undefined instead of 0 and preserves unrounded distances", async () => {
    // 501 m north of (18.52, 73.85): 0.501 / 111.195 ~= 0.0045056 deg
    rpcData.biz = [
      { id: "b-501", name: "Pool 501", lat: 18.5245056, lng: 73.85, status: "ACTIVE", owner_enabled: true },
      { id: "b-nopin", name: "Pool NoPin", lat: null, lng: null, status: "ACTIVE", owner_enabled: true },
    ];
    const res = await discoveryService.searchUnified("pool", { lat: 18.52, lng: 73.85, radius: 0.5 });
    const d501 = res.businesses.data[0].distanceKm!;
    expect(d501).toBeGreaterThan(0.5);
    expect(d501).toBeLessThan(0.505);
    expect(res.businesses.data[1].distanceKm).toBeUndefined();
  });
});
