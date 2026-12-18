import { useCallback, useEffect, useState } from "react";
import { MapPin } from "@/components/Icons";
import { useApp } from "@/store";
import { useI18n } from "@/lib/i18n";
import { haptics } from "@/lib/haptics";
import { timeAgo } from "@/lib/timeAgo";
import { liveSpotService, type LiveSpotStatus } from "@/services/engagement/liveSpotService";
import { syncProviderSpot } from "./syncProviderSpot";
import LiveSpotConsentSheet from "./LiveSpotConsentSheet";

/**
 * The provider dashboard switch for "posts and stories travel with me", with "Hide me now". Renders nothing on a
 * server without the feature or while the kill switch is off.
 */
export default function LiveSpotCard({ providerId }: { providerId: string }) {
  const { showToast } = useApp();
  const { t, tf, lang } = useI18n();
  const [status, setStatus] = useState<LiveSpotStatus | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setStatus(await liveSpotService.status(providerId));
  }, [providerId]);

  useEffect(() => { void refresh(); }, [refresh]);

  if (!status?.available) return null;

  async function change(enabled: boolean) {
    setBusy(true);
    haptics.selection();
    try {
      await liveSpotService.setEnabled(providerId, enabled);
      if (enabled) await syncProviderSpot(providerId, { force: true, allowPrompt: true });
      else showToast(t("ls_hidden"));
    } catch {
      showToast(t("ls_failed"));
    } finally {
      await refresh();
      setBusy(false);
    }
  }

  const line = !status.enabled
    ? t("ls_status_off")
    : status.inHomeZone
      ? t("ls_status_base")
      : status.spotAt
        ? tf("ls_status_last", { ago: timeAgo(status.spotAt, lang) })
        : t("ls_status_waiting");

  return (
    <section className="page-pad" style={{ paddingTop: 0 }}>
    <div className="card ls-card">
      <div className="row gap-10 center-v between">
        <div className="row gap-10 center-v" style={{ minWidth: 0 }}>
          <MapPin size={20} color="var(--brand-600)" aria-hidden="true" />
          <div className="col" style={{ gap: 2, minWidth: 0 }}>
            <span className="semi small">{t("ls_title")}</span>
            <span className="tiny muted">{line}</span>
          </div>
        </div>
        <button
          type="button" role="switch" aria-checked={status.enabled} aria-label={t("ls_title")}
          className="mp-switch" disabled={busy}
          onClick={() => { if (status.enabled) void change(false); else setAsking(true); }}
        ><span className="mp-knob" /></button>
      </div>
      {status.enabled && (
        <button type="button" className="btn btn-block" style={{ marginTop: 10, height: 40 }} disabled={busy} onClick={() => void change(false)}>
          {t("ls_hide")}
        </button>
      )}
      {asking && <LiveSpotConsentSheet onClose={() => setAsking(false)} onAccept={() => { setAsking(false); void change(true); }} />}
    </div>
    </section>
  );
}
