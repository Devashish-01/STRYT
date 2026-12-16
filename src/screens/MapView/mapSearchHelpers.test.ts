import { describe, expect, it } from "vitest";
import {
  clusterMapMarkers,
  computeLocalMatchesBounds,
  deconflictMarkerPositions,
} from "./mapSearchHelpers";
import { computeExactDistanceKm } from "@/lib/searchResults";

describe("ISSUE-041 & ISSUE-047 mapSearchHelpers", () => {
  it("separates overlapping venue/provider coordinates deterministically without mutating single isolated pins", () => {
    const separated = deconflictMarkerPositions([
      { kind: "business", id: "b1", lat: 18.5204, lng: 73.8567 },
      { kind: "provider", id: "p1", lat: 18.5204, lng: 73.8567 },
      { kind: "business", id: "b-far", lat: 18.535, lng: 73.87 },
    ]);

    const p1 = separated.get("provider:p1")!;
    const b1 = separated.get("business:b1")!;
    const bFar = separated.get("business:b-far")!;

    expect(b1.clusteredCount).toBe(2);
    expect(p1.clusteredCount).toBe(2);
    expect(b1.lat === p1.lat && b1.lng === p1.lng).toBe(false);
    // Isolated pin stays exact
    expect(bFar).toEqual({ lat: 18.535, lng: 73.87, clusteredCount: 1 });
  });

  it("computes local camera bounds with a sensible single-pin span and ignores missing coordinates", () => {
    expect(computeLocalMatchesBounds([{ lat: 0, lng: 0 }])).toBeNull();

    const single = computeLocalMatchesBounds([{ lat: 18.52, lng: 73.85 }])!;
    expect(single[1][1] - single[0][1]).toBeGreaterThanOrEqual(0.0039);

    const origin = { lat: 18.52, lng: 73.85 };
    const localPts = [
      { lat: 18.524, lng: 73.854 },
      { lat: 18.516, lng: 73.847 },
    ];
    const bounds = computeLocalMatchesBounds(localPts)!;
    expect(bounds[0][0]).toBeLessThanOrEqual(73.847);
    expect(bounds[1][0]).toBeGreaterThanOrEqual(73.854);
    expect(bounds[0][1]).toBeLessThanOrEqual(18.516);
    expect(bounds[1][1]).toBeGreaterThanOrEqual(18.524);
    expect(computeExactDistanceKm(origin.lat, origin.lng, localPts[0].lat, localPts[0].lng)!).toBeLessThan(1);
  });

  it("clusters crowded neighborhood markers at zoom 14 while keeping selected marker and street zoom expanded", () => {
    // 14 nearby venues/providers in one layout block (~20-60 m apart)
    const dense = Array.from({ length: 14 }, (_, idx) => ({
      kind: (idx % 2 === 0 ? "business" : "provider") as "business" | "provider",
      id: `m-${idx}`,
      lat: 12.958 + (idx % 4) * 0.00035,
      lng: 77.711 + Math.floor(idx / 4) * 0.00035,
    }));

    const z14 = clusterMapMarkers(dense, 14, { selectedKey: "business:m-0" });
    expect(z14.clusters.length).toBeGreaterThanOrEqual(1);
    expect(z14.singles.some((s) => s.id === "m-0")).toBe(true);
    expect(z14.clusters.some((c) => c.items.some((it) => it.id === "m-0"))).toBe(false);

    // Total represented count stays exact
    const totalRepresented = z14.singles.length + z14.clusters.reduce((s, c) => s + c.count, 0);
    expect(totalRepresented).toBe(14);

    // Street-level zoom cleanly shows every marker individually
    const z17 = clusterMapMarkers(dense, 17, { selectedKey: "business:m-0" });
    expect(z17.clusters).toHaveLength(0);
    expect(z17.singles).toHaveLength(14);
  });
});
