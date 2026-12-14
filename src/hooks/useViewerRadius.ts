import { useCallback, useSyncExternalStore } from "react";
import { chooseRadiusKm, currentRadiusKm, subscribeRadius } from "@/lib/viewerRadius";
import { clampRadiusForViewer } from "@/lib/guestMode";

/**
 * The shared viewer radius and its setter. `radiusKm` is what a feed should use (guests are held at 1 km);
 * every mounted screen updates together.
 */
export function useViewerRadius(): { radiusKm: number; setRadiusKm: (km: number) => void } {
  const saved = useSyncExternalStore(subscribeRadius, currentRadiusKm, currentRadiusKm);
  const setRadiusKm = useCallback((km: number) => { chooseRadiusKm(km); }, []);
  return { radiusKm: clampRadiusForViewer(saved) ?? saved, setRadiusKm };
}
