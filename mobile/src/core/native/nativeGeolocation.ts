import * as Location from "expo-location";

export interface GeoCoords {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  heading: number | null;
  speed: number | null;
}

export interface GeoPosition {
  coords: GeoCoords;
  timestamp: number;
}

export interface GeoError {
  code: number;
  message: string;
}

export interface GeoOptions {
  enableHighAccuracy?: boolean;
  timeout?: number;
  maximumAge?: number;
}

let nextWatchId = 1;
const watchSubscriptions = new Map<number, Location.LocationSubscription>();

export const nativeGeolocation = {
  /** Promise helper returning `{ lat, lng }` from foreground GPS. */
  getCurrentCoords(options?: GeoOptions): Promise<{ lat: number; lng: number; accuracy: number | null }> {
    return new Promise((resolve, reject) => {
      void this.getCurrentPosition(
        (pos) =>
          resolve({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
          }),
        (err) => reject(new Error(err.message)),
        options,
      );
    });
  },

  async getCurrentPosition(
    onSuccess: (pos: GeoPosition) => void,
    onError?: (err: GeoError) => void,
    options?: GeoOptions,
  ): Promise<void> {
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== Location.PermissionStatus.GRANTED) {
        onError?.({ code: 1, message: "Location permission denied." });
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: options?.enableHighAccuracy
          ? Location.Accuracy.High
          : Location.Accuracy.Balanced,
      });
      onSuccess({
        coords: {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy ?? null,
          heading: pos.coords.heading ?? null,
          speed: pos.coords.speed ?? null,
        },
        timestamp: pos.timestamp,
      });
    } catch (err) {
      onError?.({
        code: 2,
        message: err instanceof Error ? err.message : "Failed to fetch location.",
      });
    }
  },

  watchPosition(
    onSuccess: (pos: GeoPosition) => void,
    onError?: (err: GeoError) => void,
    options?: GeoOptions,
  ): number {
    const id = nextWatchId++;
    let cancelled = false;

    void (async () => {
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.status !== Location.PermissionStatus.GRANTED) {
          onError?.({ code: 1, message: "Location permission denied." });
          return;
        }
        const sub = await Location.watchPositionAsync(
          {
            accuracy: options?.enableHighAccuracy
              ? Location.Accuracy.High
              : Location.Accuracy.Balanced,
            timeInterval: 5000,
            distanceInterval: 10,
          },
          (pos) => {
            if (cancelled) return;
            onSuccess({
              coords: {
                latitude: pos.coords.latitude,
                longitude: pos.coords.longitude,
                accuracy: pos.coords.accuracy ?? null,
                heading: pos.coords.heading ?? null,
                speed: pos.coords.speed ?? null,
              },
              timestamp: pos.timestamp,
            });
          },
        );
        if (cancelled) {
          sub.remove();
        } else {
          watchSubscriptions.set(id, sub);
        }
      } catch (err) {
        onError?.({
          code: 2,
          message: err instanceof Error ? err.message : "Location watch failed.",
        });
      }
    })();

    return id;
  },

  clearWatch(id: number): void {
    const sub = watchSubscriptions.get(id);
    if (sub) {
      sub.remove();
      watchSubscriptions.delete(id);
    }
  },
};
