import { Capacitor } from "@capacitor/core";
import { BackgroundGeolocation } from "@capgo/background-geolocation";

// Existing native builds expose the OS settings link through this bridge.
// The settings command itself does not request any permission or start tracking.
export function openAppSettings(): void {
  if (Capacitor.isNativePlatform()) void BackgroundGeolocation.openSettings().catch(() => undefined);
}
