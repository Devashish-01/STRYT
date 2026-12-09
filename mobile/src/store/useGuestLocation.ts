import { useCallback, useEffect, useState } from "react";
import { nativeGeolocation } from "@/core/native/nativeGeolocation";

export { GUEST_RADIUS_KM } from "@/core/lib/guestMode";

export interface GuestLocation {
  lat: number;
  lng: number;
}

type GuestLocationStatus = "idle" | "asking" | "granted" | "denied";

export function useGuestLocation(enabled: boolean) {
  const [location, setLocation] = useState<GuestLocation | null>(null);
  const [status, setStatus] = useState<GuestLocationStatus>("idle");

  const setManual = useCallback((next: GuestLocation) => {
    setLocation(next);
    setStatus("granted");
  }, []);

  const request = useCallback(() => {
    setStatus("asking");
    nativeGeolocation.getCurrentPosition(
      (p) => {
        setLocation({ lat: p.coords.latitude, lng: p.coords.longitude });
        setStatus("granted");
      },
      () => {
        setStatus("denied");
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }, []);

  useEffect(() => {
    if (!enabled) {
      setLocation(null);
      setStatus("idle");
    }
  }, [enabled]);

  return {
    guestLocation: location,
    guestLocationStatus: status,
    requestGuestLocation: request,
    setGuestLocation: setManual,
  };
}
