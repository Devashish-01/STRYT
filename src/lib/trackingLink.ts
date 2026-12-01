import { config } from "@/config";

/**
 * Public link to a delivery's progress page (/track/:token).
 *
 * Built from the configured public host, never window.location.origin: in the Capacitor app that origin is
 * "https://localhost" (the WebView's), so a link built from it is dead in every channel it is shared through —
 * the same trap ShareCard documents. `origin` is only a parameter so tests can pin it.
 */
export function trackingUrl(token: string, origin: string = config.apiUrl): string {
  return `${origin.replace(/\/+$/, "")}/track/${encodeURIComponent(token)}`;
}

/** A delivery link only carries progress. Legacy backends may still include coordinates. */
export function publicTrackingPosition(row: {
  is_delivery?: boolean | null;
  stops_before?: number | null;
  provider_lat?: number | null;
  provider_lng?: number | null;
}) {
  const delivery = row.is_delivery === true || row.stops_before != null;
  return {
    delivery,
    lat: delivery ? null : row.provider_lat ?? null,
    lng: delivery ? null : row.provider_lng ?? null,
  };
}
