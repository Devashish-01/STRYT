// A one-time location shared in a chat (kind "LOCATION"). The sender taps "Share location", sees exactly what will
// be sent, and the other side gets a card with "Open in Maps" and "Directions". Nothing updates afterwards: the
// separate My People live share (kind "LIVE_LOCATION", src/features/live-share/) is the only live location in chat.

export const LOCATION_KIND = "LOCATION";

export type LocationSource = "CURRENT" | "SHOP";

export interface LocationMeta {
  lat: number;
  lng: number;
  /** GPS accuracy in metres, when known. */
  accuracyM?: number;
  /** A place name to show, e.g. the shop's name and address. */
  label?: string;
  source: LocationSource;
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

export function isValidCoord(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === "number" && typeof lng === "number" &&
    Number.isFinite(lat) && Number.isFinite(lng) &&
    lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

export function buildLocationMeta(input: { lat: number; lng: number; accuracyM?: number; label?: string; source: LocationSource }): LocationMeta {
  if (!isValidCoord(input.lat, input.lng)) throw new Error("INVALID_LOCATION");
  const meta: LocationMeta = { lat: round6(input.lat), lng: round6(input.lng), source: input.source };
  if (typeof input.accuracyM === "number" && Number.isFinite(input.accuracyM) && input.accuracyM > 0) {
    meta.accuracyM = Math.round(input.accuracyM);
  }
  const label = input.label?.trim();
  if (label) meta.label = label.slice(0, 160);
  return meta;
}

/** The location carried by a message, or null when the message isn't a usable LOCATION message. */
export function readLocationMeta(kind: string | null | undefined, meta: unknown): LocationMeta | null {
  if (kind !== LOCATION_KIND || !meta || typeof meta !== "object") return null;
  const m = meta as Record<string, unknown>;
  if (!isValidCoord(m.lat, m.lng)) return null;
  return {
    lat: m.lat as number,
    lng: m.lng as number,
    accuracyM: typeof m.accuracyM === "number" ? m.accuracyM : undefined,
    label: typeof m.label === "string" ? m.label.slice(0, 160) : undefined,
    source: m.source === "SHOP" ? "SHOP" : "CURRENT",
  };
}

export function mapsUrl(loc: Pick<LocationMeta, "lat" | "lng">): string {
  return `https://www.google.com/maps/search/?api=1&query=${loc.lat},${loc.lng}`;
}

export function directionsUrl(loc: Pick<LocationMeta, "lat" | "lng">): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${loc.lat},${loc.lng}`;
}
