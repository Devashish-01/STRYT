import type { LngLatBoundsLike } from "maplibre-gl";
import { WORLD_RADIUS_KM } from "@/utils/constants";

const FALLBACK_LAT = 18.5204;
const FALLBACK_LNG = 73.8567;

export function isValidLatLng(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

/** Fit a radius without sending non-finite or out-of-range coordinates to MapLibre. */
export function mapRadiusBounds(lat: number, lng: number, radiusKm: number): LngLatBoundsLike {
  const safeRadius = Number.isFinite(radiusKm) ? Math.max(0.1, radiusKm) : 5;
  if (safeRadius >= WORLD_RADIUS_KM) return [[-180, -85], [180, 85]];

  const safeLat = Number.isFinite(lat) ? lat : FALLBACK_LAT;
  const safeLng = Number.isFinite(lng) ? Math.max(-180, Math.min(180, lng)) : FALLBACK_LNG;
  const centerLat = Math.max(-85, Math.min(85, safeLat));
  const latDelta = safeRadius / 111;
  const lngDelta = Math.min(180, safeRadius / (111 * Math.max(0.01, Math.abs(Math.cos((centerLat * Math.PI) / 180)))));
  return [
    [Math.max(-180, safeLng - lngDelta), Math.max(-85, centerLat - latDelta)],
    [Math.min(180, safeLng + lngDelta), Math.min(85, centerLat + latDelta)],
  ];
}
