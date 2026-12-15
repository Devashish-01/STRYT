import type { Business, Provider } from "@/types";
import { hasValidCoordinates } from "@/lib/searchResults";

export interface MarkerPointLike {
  kind: "business" | "provider";
  id: string;
  lat: number;
  lng: number;
}

export interface DeconflictedCoords {
  lat: number;
  lng: number;
  clusteredCount: number;
}

/**
 * Deterministically fans out overlapping pins (>1 item sharing nearly identical coordinates)
 * into a small ring (~22 m radius) so every venue/provider remains individually tappable without
 * mutating the underlying stored coordinates used for distance math or camera origin.
 */
export function deconflictMarkerPositions<T extends MarkerPointLike>(
  items: readonly T[],
  proximityDeg = 0.00014,
  fanRadiusDeg = 0.00022,
): Map<string, DeconflictedCoords> {
  const valid = items
    .filter((item) => hasValidCoordinates(item.lat, item.lng))
    .slice()
    .sort((a, b) => `${a.kind}:${a.id}`.localeCompare(`${b.kind}:${b.id}`));

  const assigned = new Set<string>();
  const result = new Map<string, DeconflictedCoords>();

  for (let i = 0; i < valid.length; i++) {
    const seed = valid[i];
    const seedKey = `${seed.kind}:${seed.id}`;
    if (assigned.has(seedKey)) continue;

    const group: T[] = [seed];
    assigned.add(seedKey);
    for (let j = i + 1; j < valid.length; j++) {
      const cand = valid[j];
      const candKey = `${cand.kind}:${cand.id}`;
      if (assigned.has(candKey)) continue;
      if (Math.abs(cand.lat - seed.lat) <= proximityDeg && Math.abs(cand.lng - seed.lng) <= proximityDeg) {
        group.push(cand);
        assigned.add(candKey);
      }
    }

    if (group.length === 1) {
      result.set(seedKey, { lat: seed.lat, lng: seed.lng, clusteredCount: 1 });
      continue;
    }

    const avgLat = group.reduce((s, x) => s + x.lat, 0) / group.length;
    const avgLng = group.reduce((s, x) => s + x.lng, 0) / group.length;
    const lngScale = 1 / Math.max(0.25, Math.abs(Math.cos((avgLat * Math.PI) / 180)));

    group.forEach((member, idx) => {
      const angle = (2 * Math.PI * idx) / group.length - Math.PI / 2;
      const offsetLat = avgLat + Math.sin(angle) * fanRadiusDeg;
      const offsetLng = avgLng + Math.cos(angle) * fanRadiusDeg * lngScale;
      result.set(`${member.kind}:${member.id}`, {
        lat: offsetLat,
        lng: offsetLng,
        clusteredCount: group.length,
      });
    });
  }

  return result;
}

/**
 * Computes MapLibre [minLng, minLat], [maxLng, maxLat] bounds covering local map search matches
 * with a minimum span so a single pin never zooms past street level (~400 m across).
 */
export function computeLocalMatchesBounds(
  points: readonly { lat?: number | null; lng?: number | null }[],
): [[number, number], [number, number]] | null {
  const valid = points.filter((p): p is { lat: number; lng: number } => hasValidCoordinates(p.lat, p.lng));
  if (valid.length === 0) return null;

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const p of valid) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lng < minLng) minLng = p.lng;
    if (p.lng > maxLng) maxLng = p.lng;
  }

  const midLat = (minLat + maxLat) / 2;
  const minSpanLat = 0.004; // ~440 m vertical span floor so single-result fit looks natural
  const minSpanLng = minSpanLat / Math.max(0.25, Math.abs(Math.cos((midLat * Math.PI) / 180)));

  if (maxLat - minLat < minSpanLat) {
    minLat = midLat - minSpanLat / 2;
    maxLat = midLat + minSpanLat / 2;
  }
  const midLng = (minLng + maxLng) / 2;
  if (maxLng - minLng < minSpanLng) {
    minLng = midLng - minSpanLng / 2;
    maxLng = midLng + minSpanLng / 2;
  }

  return [
    [Math.max(-180, minLng), Math.max(-85, minLat)],
    [Math.min(180, maxLng), Math.min(85, maxLat)],
  ];
}

export function extractValidMapListings(
  businesses: readonly Business[],
  providers: readonly Provider[],
): { businesses: Business[]; providers: Provider[] } {
  return {
    businesses: businesses.filter((b) => hasValidCoordinates(b.lat, b.lng)),
    providers: providers.filter((p) => hasValidCoordinates(p.lat, p.lng)),
  };
}
