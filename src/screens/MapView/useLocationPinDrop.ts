import { useCallback, useEffect, useRef, useState } from "react";
import { reverseGeocode } from "@/lib/geocode";

export interface LatLng { lat: number; lng: number }

export function useLocationPinDrop(
  saveLocation: (lat: number, lng: number, area: string) => Promise<void>,
  showToast: (msg: string) => void,
  /** Fired with the confirmed coordinates once the profile write succeeds —
   *  lets the caller re-run its own live query in the same action. Without
   *  this, confirming a dropped pin saved the location but results stayed
   *  keyed to wherever was searched before, same gap Recenter had. */
  onLocationSet?: (lat: number, lng: number) => void,
) {
  const [pickMode, setPickMode] = useState(false);
  const [pickCenter, setPickCenter] = useState<{ lat: number; lng: number } | null>(null);
  // Where the map should be sitting when pick mode opens. `null` = wherever the
  // user already is (the FAB); a point = a long-press, which hands the pressed
  // coordinate over so the crosshair lands under the finger instead of making
  // the user re-find the spot they just pressed.
  const [pickStart, setPickStart] = useState<LatLng | null>(null);
  const [address, setAddress] = useState("");
  const [addressLoading, setAddressLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const geocodeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const addressRevision = useRef(0);

  const enterPickMode = useCallback((at?: LatLng) => {
    setPickStart(at ?? null);
    setPickMode(true);
  }, []);

  const cancelPickMode = useCallback(() => {
    addressRevision.current += 1;
    if (geocodeTimerRef.current) clearTimeout(geocodeTimerRef.current);
    setPickMode(false);
    setPickCenter(null);
    setPickStart(null);
    setAddress("");
  }, []);

  // Called whenever the map settles after a pan/zoom while in pick mode.
  // Debounced so quick successive drags don't fire a reverse-geocode lookup each time.
  const onCenterChange = useCallback((lat: number, lng: number) => {
    const revision = ++addressRevision.current;
    setPickCenter({ lat, lng });
    setAddress("");
    setAddressLoading(true);
    if (geocodeTimerRef.current) clearTimeout(geocodeTimerRef.current);
    geocodeTimerRef.current = setTimeout(async () => {
      try {
        const area = await reverseGeocode(lat, lng);
        if (revision === addressRevision.current) setAddress(area || "Unnamed location");
      } catch {
        if (revision === addressRevision.current) setAddress("Unnamed location");
      } finally {
        if (revision === addressRevision.current) setAddressLoading(false);
      }
    }, 400);
  }, []);

  useEffect(() => {
    return () => {
      addressRevision.current += 1;
      if (geocodeTimerRef.current) clearTimeout(geocodeTimerRef.current);
    };
  }, []);

  const confirmPickMode = useCallback(async () => {
    if (!pickCenter || confirming) return;
    setConfirming(true);
    try {
      await saveLocation(pickCenter.lat, pickCenter.lng, address || "Custom location");
      showToast(`Location set — ${address || "Custom location"}`);
      onLocationSet?.(pickCenter.lat, pickCenter.lng);
      cancelPickMode();
    } catch {
      showToast("Couldn't set location — try again");
    } finally {
      setConfirming(false);
    }
  }, [pickCenter, address, confirming, saveLocation, showToast, onLocationSet, cancelPickMode]);

  return {
    pickMode, pickCenter, pickStart, address, addressLoading, confirming,
    enterPickMode, cancelPickMode, confirmPickMode, onCenterChange,
  };
}
