import { useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { useNavigate } from "react-router-dom";
import PreciseLocationSheet, { type PreciseIssueMode } from "@/components/PreciseLocationSheet";
import { getLocationPrecisionState, locateWithCalibration } from "@/lib/mapLocate";
import { claimStartupLocation, locationSelectionRevision } from "@/lib/startupLocation";
import { reverseGeocode } from "@/lib/geocode";
import { userService } from "@/services";
import { useApp } from "@/store";

export default function StartupLocation({ enabled, onPromptChange }: {
  enabled: boolean;
  onPromptChange: (open: boolean) => void;
}) {
  const { user, isGuest, setGuestLocation, refreshUser } = useApp();
  const nav = useNavigate();
  const [issue, setIssue] = useState<PreciseIssueMode | null>(null);
  const [retry, setRetry] = useState(0);
  const handledRetry = useRef(0);
  const savedLocation = useRef(user);
  savedLocation.current = user;
  const profileId = user.id;

  const promptOpen = enabled && issue !== null;
  useEffect(() => {
    onPromptChange(promptOpen);
    if (promptOpen) return () => onPromptChange(false);
  }, [onPromptChange, promptOpen]);

  useEffect(() => {
    if (!enabled || !Capacitor.isNativePlatform()) return;
    let active = true;
    async function acquire() {
      if (retry === 0) {
        if (!claimStartupLocation()) return;
      } else {
        if (handledRetry.current === retry) return;
        handledRetry.current = retry;
      }
      const revision = locationSelectionRevision();
      const permission = await getLocationPrecisionState();
      if (!active || revision !== locationSelectionRevision()) return;
      if (retry === 0 && (permission === "coarse" || permission === "denied")) {
        setIssue(permission === "coarse" ? "approximate_locked" : "denied");
        return;
      }
      const initial = savedLocation.current;
      if (retry === 0 && permission === "precise" && (initial.lat !== 0 || initial.lng !== 0)) return;
      const result = await locateWithCalibration();
      if (!active || revision !== locationSelectionRevision()) return;
      if (!result.fix) {
        if (result.status === "approximate_locked" || result.status === "denied" || result.status === "gps_off") {
          setIssue(result.status);
        }
        return;
      }

      const { lat, lng } = result.fix;
      const saved = savedLocation.current;
      if (saved.lat !== initial.lat || saved.lng !== initial.lng) return;
      if (isGuest) {
        setGuestLocation({ lat, lng });
        return;
      }
      if (!profileId || saved.id !== profileId) return;
      // An existing manual choice can have changed while GPS settled.
      if (retry === 0 && saved.lat != null && saved.lng != null && (saved.lat !== 0 || saved.lng !== 0)) return;
      const area = await reverseGeocode(lat, lng).catch(() => null);
      if (!active || revision !== locationSelectionRevision()) return;
      await userService.setLocation(lat, lng, area ?? undefined, profileId);
      if (active) await refreshUser();
    }
    const timer = setTimeout(() => { void acquire().catch(() => undefined); }, 0);
    return () => { active = false; clearTimeout(timer); };
  }, [enabled, isGuest, profileId, refreshUser, retry, setGuestLocation]);

  if (!enabled || !issue) return null;
  return (
    <PreciseLocationSheet
      mode={issue}
      onClose={() => setIssue(null)}
      onRetry={() => setRetry((count) => count + 1)}
      onPickOnMap={() => nav("/map", { state: { pickLocation: true } })}
    />
  );
}
