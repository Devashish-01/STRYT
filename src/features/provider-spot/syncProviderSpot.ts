// ISSUE-051: send the provider's current spot while the app is open. Never in the background, and never a permission
// prompt on its own: only right after the provider said yes (allowPrompt).
import { getLocationPrecisionState } from "@/lib/mapLocate";
import { nativeGeolocation } from "@/lib/nativeGeolocation";
import { liveSpotService } from "@/services/engagement/liveSpotService";

export const SPOT_SYNC_MS = 10 * 60_000;
const lastRun = new Map<string, number>();

export const PROVIDER_POSTED_EVENT = "stryt:provider-posted";

/** Tell the app a provider just posted, so the consent sheet can be offered. */
export function notifyProviderPosted(providerId: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(PROVIDER_POSTED_EVENT, { detail: { providerId } }));
}

function readPosition(): Promise<GeolocationPosition | null> {
  return new Promise((resolve) => {
    nativeGeolocation.getCurrentPosition(
      (pos) => resolve(pos),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    );
  });
}

function inForeground() {
  return typeof document === "undefined" || document.visibilityState === "visible";
}

/** Returns true when a new spot was stored. Quiet in every other case. */
export async function syncProviderSpot(
  providerId: string,
  opts: { force?: boolean; allowPrompt?: boolean } = {},
): Promise<boolean> {
  if (!inForeground()) return false;
  const now = Date.now();
  if (!opts.force && now - (lastRun.get(providerId) ?? 0) < SPOT_SYNC_MS) return false;
  lastRun.set(providerId, now);
  try {
    const status = await liveSpotService.status(providerId);
    if (!status?.available || !status.enabled) return false;
    if (!opts.allowPrompt) {
      const permission = await getLocationPrecisionState();
      if (permission !== "precise" && permission !== "coarse") return false;
    }
    if (!inForeground()) { lastRun.delete(providerId); return false; }
    const pos = await readPosition();
    if (!inForeground()) { lastRun.delete(providerId); return false; }
    if (!pos) return false;
    return await liveSpotService.update(providerId, {
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      accuracy: pos.coords.accuracy,
    });
  } catch {
    return false;
  }
}

/** Test helper. */
export function resetSpotSyncForTests(): void {
  lastRun.clear();
}
