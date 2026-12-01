import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "fs";
import path from "path";

const rpcMock = vi.fn();

vi.mock("@/lib/supabaseClient", () => ({
  getSupabase: () => ({
    rpc: rpcMock,
  }),
  currentUserId: vi.fn(async () => "u_test"),
}));

vi.mock("@/services/marketplace/catalogService", () => ({
  visibleMarketplaceEntries: async <T,>(rows: T[]) => rows,
}));

import { discoveryService } from "@/services/marketplace/discoveryService";

describe("Discovery RPC Sort Migration (20261129_discovery_rpc_sort.sql)", () => {
  const migrationPath = path.join(process.cwd(), "supabase", "migrations", "20261129_discovery_rpc_sort.sql");
  const rollbackPath = path.join(process.cwd(), "supabase", "rollbacks", "20261129_discovery_rpc_sort.rollback.sql");

  it("ships migration and rollback keeping SECURITY INVOKER, search_path, and radius clamps", () => {
    expect(fs.existsSync(migrationPath)).toBe(true);
    expect(fs.existsSync(rollbackPath)).toBe(true);

    const sql = fs.readFileSync(migrationPath, "utf8");
    for (const fn of ["businesses_nearby", "providers_nearby"]) {
      expect(sql).toContain(`create or replace function public.${fn}`);
      expect(sql).toContain("in_sort         text default 'nearby'");
      expect(sql).toContain("ST_DWithin");
      expect(sql).toContain("v_effective_radius * 1000");
    }
    expect(sql.toLowerCase()).toContain("security invoker");
    expect(sql.toLowerCase()).not.toContain("security definer");
    expect(sql.toLowerCase()).toContain("search_path = public");
    expect(sql).toContain("least(greatest(coalesce(in_radius_km, 1.0), 0.05), 1.0)");
    expect(sql).toContain("least(greatest(coalesce(in_radius_km, 50.0), 0.05), 50.0)");
  });
});

describe("discoveryService radius enforcement across all sort modes", () => {
  beforeEach(() => {
    rpcMock.mockReset();
    vi.stubGlobal("localStorage", {
      getItem: () => null,
      setItem: () => undefined,
      removeItem: () => undefined,
    });
  });

  it("passes in_radius_km and in_sort to businesses_nearby for Top rated", async () => {
    rpcMock.mockResolvedValueOnce({
      data: [{ id: "b1", name: "Close Top", lat: 18.52, lng: 73.85, rating_avg: 4.9 }],
      error: null,
    });

    const res = await discoveryService.businesses({ lat: 18.52, lng: 73.85, radius: 5, sort: "rating" });
    expect(rpcMock).toHaveBeenCalledWith("businesses_nearby", expect.objectContaining({
      in_radius_km: 5,
      in_sort: "rating",
    }));
    expect(res.data.map((b) => b.id)).toEqual(["b1"]);
  });

  it("falls back to 7-arg businesses_nearby with the same radius if 8-arg overload is not deployed yet", async () => {
    rpcMock
      .mockResolvedValueOnce({
        data: null,
        error: { code: "PGRST202", message: "Could not find the function public.businesses_nearby" },
      })
      .mockResolvedValueOnce({
        data: [
          { id: "b-low", name: "Closer Lower", lat: 18.52, lng: 73.85, rating_avg: 3.5, rating_count: 2 },
          { id: "b-high", name: "Within 5km Top", lat: 18.53, lng: 73.86, rating_avg: 4.8, rating_count: 15 },
        ],
        error: null,
      });

    const res = await discoveryService.businesses({ lat: 18.52, lng: 73.85, radius: 5, sort: "rating" });
    expect(rpcMock).toHaveBeenCalledTimes(2);
    expect(rpcMock.mock.calls[1][0]).toBe("businesses_nearby");
    expect(rpcMock.mock.calls[1][1]).toMatchObject({ in_radius_km: 5, in_limit: 100, in_offset: 0 });
    expect(rpcMock.mock.calls[1][1]).not.toHaveProperty("in_sort");
    expect(res.data.map((b) => b.id)).toEqual(["b-high", "b-low"]);
  });
});
