import { useCallback, useSyncExternalStore } from "react";
import { chooseRadiusKm, currentRadiusKm, subscribeRadius } from "@/lib/viewerRadius";

/**
 * The shared viewer radius and its setter; every mounted screen updates together.
 */
export function useViewerRadius(): { radiusKm: number; setRadiusKm: (km: number) => void } {
  const radiusKm = useSyncExternalStore(subscribeRadius, currentRadiusKm, currentRadiusKm);
  const setRadiusKm = useCallback((km: number) => { chooseRadiusKm(km); }, []);
  return { radiusKm, setRadiusKm };
}
