import { useEffect, useState } from "react";
import { useApp } from "@/store";
import { useI18n } from "@/lib/i18n";
import { liveSpotService } from "@/services/engagement/liveSpotService";
import { PROVIDER_POSTED_EVENT, SPOT_SYNC_MS, syncProviderSpot } from "./syncProviderSpot";
import LiveSpotConsentSheet from "./LiveSpotConsentSheet";

const askedKey = (providerId: string) => `stryt_live_spot_asked_v1_${providerId}`;

function alreadyAsked(providerId: string): boolean {
  try { return localStorage.getItem(askedKey(providerId)) === "1"; } catch { return true; }
}

function rememberAsked(providerId: string): void {
  try { localStorage.setItem(askedKey(providerId), "1"); } catch { /* best effort */ }
}

/**
 * Mounted once, app-wide. While the app is open it keeps a consenting provider's spot fresh, and after a provider's
 * first post it offers the switch once (the dashboard card switches it on or off any time).
 */
export default function ProviderLiveSpotHost() {
  const { ownedProviderId, isAuthed, showToast } = useApp();
  const { t } = useI18n();
  const providerId = isAuthed ? ownedProviderId : undefined;
  const [askFor, setAskFor] = useState<string | null>(null);

  useEffect(() => {
    if (!providerId) return;
    const run = () => { if (document.visibilityState === "visible") void syncProviderSpot(providerId); };
    run();
    const timer = window.setInterval(run, SPOT_SYNC_MS);
    document.addEventListener("visibilitychange", run);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", run);
    };
  }, [providerId]);

  useEffect(() => {
    if (!providerId) return;
    const onPosted = (event: Event) => {
      const posted = (event as CustomEvent<{ providerId: string }>).detail?.providerId;
      if (posted !== providerId) return;
      void (async () => {
        const status = await liveSpotService.status(providerId);
        if (!status?.available) return;
        if (status.enabled) { void syncProviderSpot(providerId, { force: true }); return; }
        if (!alreadyAsked(providerId)) setAskFor(providerId);
      })();
    };
    window.addEventListener(PROVIDER_POSTED_EVENT, onPosted);
    return () => window.removeEventListener(PROVIDER_POSTED_EVENT, onPosted);
  }, [providerId]);

  if (!askFor) return null;
  const close = () => { rememberAsked(askFor); setAskFor(null); };
  return (
    <LiveSpotConsentSheet
      onClose={close}
      onAccept={() => {
        const id = askFor;
        close();
        void liveSpotService.setEnabled(id, true)
          .then(() => syncProviderSpot(id, { force: true, allowPrompt: true }))
          .catch(() => showToast(t("ls_failed")));
      }}
    />
  );
}
