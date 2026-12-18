import { useEffect, useRef } from "react";
import { Capacitor } from "@capacitor/core";
import { getLocationPrecisionState, locateWithCalibration } from "@/lib/mapLocate";
import { claimStartupLocation, locationSelectionRevision } from "@/lib/startupLocation";
import { reverseGeocode } from "@/lib/geocode";
import { userService } from "@/services";
import { useApp } from "@/store";

// Startup is silent. Permission requests and recovery belong to the user's Map action.
export default function StartupLocation({ enabled }: { enabled: boolean }) {
  const { user, refreshUser } = useApp();
  const savedLocation = useRef(user);
  savedLocation.current = user;
  const profileId = user.id;

  useEffect(() => {
    if (!enabled || !Capacitor.isNativePlatform()) return;
    let active = true;
    async function acquire() {
      if (!claimStartupLocation()) return;
      const revision = locationSelectionRevision();
      const permission = await getLocationPrecisionState();
      if (!active || permission !== "precise" || revision !== locationSelectionRevision()) return;
      const initial = savedLocation.current;
      if (initial.lat !== 0 || initial.lng !== 0) return;
      const result = await locateWithCalibration();
      if (!active || !result.fix || revision !== locationSelectionRevision()) return;

      const { lat, lng } = result.fix;
      const saved = savedLocation.current;
      if (saved.lat !== initial.lat || saved.lng !== initial.lng) return;
      if (!profileId || saved.id !== profileId) return;
      const area = await reverseGeocode(lat, lng).catch(() => null);
      if (!active || revision !== locationSelectionRevision()) return;
      await userService.setLocation(lat, lng, area ?? undefined, profileId);
      if (active) await refreshUser();
    }
    const timer = setTimeout(() => { void acquire().catch(() => undefined); }, 0);
    return () => { active = false; clearTimeout(timer); };
  }, [enabled, profileId, refreshUser]);

  return null;
}
