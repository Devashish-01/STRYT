import { describe, expect, it, vi } from "vitest";
import { communityService } from "./communityService";

const rpc = vi.fn();
vi.mock("@/lib/supabaseClient", () => ({
  currentUserId: async () => "viewer",
  getSupabase: () => ({
    rpc,
    from: () => ({
      select() { return this; },
      eq() { return this; },
      in: async () => ({ data: [], error: null }),
    }),
  }),
}));

describe("provider location in Community", () => {
  const viewer = { lat: 22.901, lng: 75.8, radiusKm: 10 };
  const post = {
    id: "post", author_type: "provider", author_ref_id: "provider",
    title: "Cook", author_name: "Cook", type: "GENERAL", lng: 75.8,
  };

  it("keeps a server match during rollout even if the row still has its old base", async () => {
    rpc.mockResolvedValueOnce({ data: [{ ...post, lat: 22.7 }], error: null });
    expect((await communityService.feed(viewer)).data.map((p) => p.id)).toEqual(["post"]);
  });

  it("uses the server-projected coarse point for distance and preserves pagination", async () => {
    rpc.mockResolvedValueOnce({
      data: Array.from({ length: 20 }, (_, id) => ({ ...post, id: String(id), lat: 22.9 })), error: null,
    });
    const result = await communityService.feed(viewer);
    expect(result.data[0]?.distanceKm).toBe(0.1);
    expect(result.page).toEqual({ has_more: true, next_cursor: "20" });
  });
});
