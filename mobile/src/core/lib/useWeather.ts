import { useEffect, useState } from "react";
import { syncStore } from "@/core/adapters/storage";

export interface Weather {
  tempC: number;
  code: number;
  isRaining: boolean;
  isHot: boolean;
}

const CACHE_KEY = "naya_weather_cache";
const CACHE_TTL = 10 * 60 * 1000;

interface CacheEntry {
  weather: Weather;
  ts: number;
  lat: number;
  lng: number;
}

function readCache(lat: number, lng: number): Weather | null {
  try {
    const raw = syncStore.getItem(CACHE_KEY);
    if (!raw) return null;
    const entry = JSON.parse(raw) as CacheEntry;
    if (
      Date.now() - entry.ts > CACHE_TTL ||
      Math.abs(entry.lat - lat) > 0.05 ||
      Math.abs(entry.lng - lng) > 0.05
    ) {
      return null;
    }
    return entry.weather;
  } catch {
    return null;
  }
}

function writeCache(lat: number, lng: number, weather: Weather): void {
  try {
    syncStore.setItem(CACHE_KEY, JSON.stringify({ weather, ts: Date.now(), lat, lng }));
  } catch {
    // ignore storage quota
  }
}

const RAIN_CODES = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 85, 86, 95, 96, 99]);

export function useWeather(lat?: number, lng?: number): Weather | null {
  const [weather, setWeather] = useState<Weather | null>(() =>
    lat != null && lng != null && (lat !== 0 || lng !== 0) ? readCache(lat, lng) : null,
  );

  useEffect(() => {
    if (lat == null || lng == null || (lat === 0 && lng === 0)) return;
    const lLat = lat;
    const lLng = lng;

    const cached = readCache(lLat, lLng);
    if (cached) {
      setWeather(cached);
      return;
    }

    const ctrl = new AbortController();
    void (async () => {
      try {
        const res = await fetch(
          `https://api.open-meteo.com/v1/forecast?latitude=${lLat}&longitude=${lLng}&current=temperature_2m,weather_code&timezone=auto`,
          { signal: ctrl.signal },
        );
        if (!res.ok) return;
        const j = await res.json();
        const code = Number(j?.current?.weather_code ?? 0);
        const tempC = Number(j?.current?.temperature_2m ?? 28);
        const w: Weather = {
          tempC,
          code,
          isRaining: RAIN_CODES.has(code),
          isHot: tempC >= 35,
        };
        writeCache(lLat, lLng, w);
        setWeather(w);
      } catch {
        // fail silently
      }
    })();

    return () => ctrl.abort();
  }, [lat, lng]);

  return weather;
}

