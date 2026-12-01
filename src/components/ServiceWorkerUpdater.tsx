import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { registerSW } from "virtual:pwa-register";

const UPDATE_POLL_MS = 5 * 60_000;

export default function ServiceWorkerUpdater() {
  const [installUpdate, setInstallUpdate] = useState<(() => Promise<void>) | null>(null);
  useEffect(() => {
    if (Capacitor.isNativePlatform() || !("serviceWorker" in navigator)) return;

    let active = true;
    let reloadRequested = false;
    let poll: ReturnType<typeof setInterval> | undefined;
    let registration: ServiceWorkerRegistration | undefined;
    const check = () => {
      if (document.visibilityState === "visible") void registration?.update().catch(() => {});
    };
    const update = registerSW({
      immediate: true,
      onNeedRefresh() {
        if (active) setInstallUpdate(() => async () => {
          reloadRequested = true;
          await update(true);
        });
      },
      onNeedReload() {
        if (active && reloadRequested) window.location.reload();
      },
      onRegisteredSW(_url, registered) {
        if (!active || !registered) return;
        registration = registered;
        poll = setInterval(check, UPDATE_POLL_MS);
      },
    });
    document.addEventListener("visibilitychange", check);
    return () => {
      active = false;
      clearInterval(poll);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  if (!installUpdate) return null;
  return (
    <div className="toast" role="status">
      Update available. Save your work before reloading.{" "}
      <button className="btn btn-sm" type="button" onClick={() => { void installUpdate().catch(() => {}); }}>
        Reload
      </button>{" "}
      <button className="btn btn-sm" type="button" onClick={() => setInstallUpdate(null)}>
        Later
      </button>
    </div>
  );
}
