import { useState, useEffect, useCallback, useRef, type ReactNode } from "react";
import { emergencyService } from "@/services";
import { backgroundLocation } from "@/lib/backgroundLocation";
import { nativeGeolocation } from "@/lib/nativeGeolocation";
import { useApp } from "@/store";
import BackgroundLocationDisclosure from "./BackgroundLocationDisclosure";
import { LiveShareContext } from "./useLiveShare";
import { assumedExpiry, restoredShareDecision, shareToResume, watchShare, type ShareWatch } from "./shareSession";

function firstFix(): Promise<{ lat: number; lng: number } | null> {
  return new Promise((res) =>
    nativeGeolocation.getCurrentPosition(
      (p) => res({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => res(null),
      { timeout: 12000 },
    ),
  );
}

export function LiveShareProvider({ children }: { children: ReactNode }) {
  const { isAuthed, showToast, user } = useApp();
  const userId = isAuthed ? user.id : null;
  const currentUser = useRef(userId);
  currentUser.current = userId;
  const pendingStop = useRef<{ userId: string; shareId: string } | null>(null);
  const generation = useRef(0);
  const stopRequests = useRef(new Map<string, Promise<boolean>>());
  const [activeShareId, setActiveShareId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [disclosureOpen, setDisclosureOpen] = useState(false);
  const watch = useRef<ShareWatch | null>(null);
  const disclosureResolver = useRef<((accepted: boolean) => void) | null>(null);

  // Shown whenever background location is not actually granted — immediately before the system dialog, as
  // Play requires — rather than once per install. See backgroundLocation.needsBackgroundDisclosure().
  const ensureBackgroundDisclosure = useCallback(async (isCurrent: () => boolean): Promise<boolean> => {
    const needsDisclosure = await backgroundLocation.needsBackgroundDisclosure();
    if (!isCurrent()) return false;
    if (!needsDisclosure) return true;
    return new Promise<boolean>((resolve) => {
      disclosureResolver.current = resolve;
      setDisclosureOpen(true);
    });
  }, []);

  // Collects until stopped or until the share expires — see shareSession.ts for why expiry is enforced here.
  const beginWatch = useCallback((shareId: string, expiresAt: string) => {
    if (watch.current) return;
    watch.current = watchShare(shareId, expiresAt, {
      onExpired: () => {
        watch.current = null;
        setActiveShareId(null);
        showToast("Your live share ended automatically. Start it again to keep sharing.");
      },
      onForegroundOnly: () => showToast("Live share is on — keep STRYT open for continuous updates."),
    });
  }, [showToast]);

  const endWatch = useCallback(() => {
    if (watch.current) watch.current.stop();
    else void backgroundLocation.stop();
    watch.current = null;
  }, []);

  const flushStop = useCallback((uid: string): Promise<boolean> => {
    const existing = stopRequests.current.get(uid);
    if (existing) return existing;
    const version = generation.current;
    const request: Promise<boolean> = (async () => {
      const key = `stryt_live_share_stop:${uid}`;
      let shareId = pendingStop.current?.userId === uid ? pendingStop.current.shareId : null;
      try { shareId ??= localStorage.getItem(key); } catch { /* Local storage may be unavailable. */ }
      if (!shareId) return false;
      if (generation.current !== version || currentUser.current !== uid) return true;
      await emergencyService.stopShare(shareId);
      if (pendingStop.current?.shareId === shareId) pendingStop.current = null;
      try {
        if (localStorage.getItem(key) === shareId) localStorage.removeItem(key);
      } catch { /* May already be unavailable. */ }
      return true;
    })().finally(() => {
      if (stopRequests.current.get(uid) === request) stopRequests.current.delete(uid);
    });
    stopRequests.current.set(uid, request);
    return request;
  }, []);

  const rememberStop = useCallback((uid: string, shareId: string) => {
    pendingStop.current = { userId: uid, shareId };
    try {
      localStorage.setItem(`stryt_live_share_stop:${uid}`, shareId);
    } catch { /* Keep the stop pending in memory. */ }
  }, []);

  useEffect(() => {
    setActiveShareId(null);
    if (!userId) return;
    let alive = true;
    const version = generation.current;
    const isCurrent = () => alive && currentUser.current === userId && generation.current === version;
    const requests = stopRequests.current;
    const retryStop = () => { void flushStop(userId).catch(() => {}); };
    void (async () => {
      if (await flushStop(userId)) return;
      const share = await shareToResume();
      if (!share || !isCurrent()) return;
      const decision = await restoredShareDecision(share.expiresAt, isCurrent, ensureBackgroundDisclosure);
      if (!isCurrent() || decision === "discard") return;
      if (decision === "end") {
        rememberStop(userId, share.id);
        await flushStop(userId);
        return;
      }
      setActiveShareId(share.id);
      beginWatch(share.id, share.expiresAt);
    })().catch(() => {});
    window.addEventListener("online", retryStop);
    return () => {
      alive = false;
      setDisclosureOpen(false);
      generation.current += 1;
      requests.delete(userId);
      window.removeEventListener("online", retryStop);
      disclosureResolver.current?.(false);
      disclosureResolver.current = null;
      endWatch();
    };
  }, [userId, beginWatch, endWatch, flushStop, ensureBackgroundDisclosure, rememberStop]);

  const start = useCallback(async (): Promise<string | null> => {
    if (!userId) return null;
    const version = ++generation.current;
    disclosureResolver.current?.(false);
    disclosureResolver.current = null;
    setDisclosureOpen(false);
    const isCurrent = () => currentUser.current === userId && generation.current === version;
    setBusy(true);
    try {
      await flushStop(userId);
      if (!isCurrent()) return null;
      const contacts = await emergencyService.listContacts();
      if (!contacts || contacts.length === 0) {
        showToast("Add at least one emergency contact before sharing your location");
        return null;
      }

      if (!isCurrent()) return null;
      const allowed = await ensureBackgroundDisclosure(isCurrent);
      if (!allowed || !isCurrent()) return null;

      const fix = await firstFix();
      if (!isCurrent()) return null;
      if (!fix || (fix.lat === 0 && fix.lng === 0)) {
        showToast("Couldn't acquire GPS fix. Please ensure location services are enabled.");
        return null;
      }

      const id = await emergencyService.startShare(fix.lat, fix.lng);
      if (!id) showToast("Could not start sharing — try again");
      if (id) {
        // start_live_share may resume a running share, which keeps its original expiry — read it back.
        const share = await emergencyService.myActiveShare().catch(() => null);
        if (!isCurrent()) return null;
        setActiveShareId(id);
        beginWatch(id, share?.id === id ? share.expiresAt : assumedExpiry());
      }
      return id;
    } finally {
      setBusy(false);
    }
  }, [beginWatch, ensureBackgroundDisclosure, flushStop, showToast, userId]);

  const stop = useCallback(async (): Promise<void> => {
    if (!userId || !activeShareId) return;
    endWatch();
    rememberStop(userId, activeShareId);
    setActiveShareId(null);
    setBusy(true);
    try {
      await flushStop(userId);
    } catch {
      showToast("Location updates stopped. STRYT will finish ending the share when you reconnect.");
    } finally {
      setBusy(false);
    }
  }, [activeShareId, endWatch, flushStop, rememberStop, showToast, userId]);

  function acceptDisclosure() {
    setDisclosureOpen(false);
    disclosureResolver.current?.(true);
    disclosureResolver.current = null;
  }

  function declineDisclosure() {
    setDisclosureOpen(false);
    disclosureResolver.current?.(false);
    disclosureResolver.current = null;
  }

  return (
    <LiveShareContext.Provider value={{ activeShareId, busy, start, stop }}>
      {children}
      {disclosureOpen && (
        <BackgroundLocationDisclosure onAccept={acceptDisclosure} onDecline={declineDisclosure} />
      )}
    </LiveShareContext.Provider>
  );
}
