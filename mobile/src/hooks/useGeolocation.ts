import { useCallback, useState } from "react";
import { nativeGeolocation, type GeoOptions } from "@/core/native/nativeGeolocation";

export interface UseGeolocationOptions {
  storedLat?: number;
  storedLng?: number;
}

const GEO_OPTS: GeoOptions = { enableHighAccuracy: true, timeout: 10000 };

export function useGeolocation(opts: UseGeolocationOptions = {}) {
  const { storedLat = 0, storedLng = 0 } = opts;
  const hasStored = !!(storedLat && storedLng);

  const [lat, setLat] = useState<number | null>(hasStored ? storedLat : null);
  const [lng, setLng] = useState<number | null>(hasStored ? storedLng : null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setCoords = useCallback((newLat: number, newLng: number) => {
    setLat(newLat);
    setLng(newLng);
    setError(null);
  }, []);

  const request = useCallback(
    async (force = false): Promise<{ lat: number; lng: number } | null> => {
      if (!force && storedLat && storedLng) {
        setCoords(storedLat, storedLng);
        return { lat: storedLat, lng: storedLng };
      }

      setLoading(true);
      setError(null);

      return new Promise((resolve) => {
        nativeGeolocation.getCurrentPosition(
          (pos) => {
            const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
            setCoords(coords.lat, coords.lng);
            setLoading(false);
            resolve(coords);
          },
          () => {
            setLoading(false);
            setError("Couldn't get location");
            resolve(null);
          },
          GEO_OPTS,
        );
      });
    },
    [storedLat, storedLng, setCoords],
  );

  return { lat, lng, loading, error, request, setCoords };
}
