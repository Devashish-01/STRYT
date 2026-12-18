import { useState } from "react";
import { MapPin, Store } from "@/components/Icons";
import { locateWithCalibration } from "@/lib/mapLocate";
import { useI18n } from "@/lib/i18n";
import { buildLocationMeta, type LocationMeta } from "./locationMessage";

type Shop = { name: string; address?: string; lat: number; lng: number };

type Props = {
  /** Who will receive it, for the warning line. */
  recipientName: string;
  /** Set when replying as a business: offers the shop's own location as well. */
  shop?: Shop | null;
  onSend: (meta: LocationMeta) => Promise<void> | void;
  onClose: () => void;
};

/** Pick what to send: where I am right now, or (replying as a business) the shop. Nothing is sent without a tap. */
export default function ShareLocationSheet({ recipientName, shop, onSend, onClose }: Props) {
  const { t, tf } = useI18n();
  const [busy, setBusy] = useState<"CURRENT" | "SHOP" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function sendCurrent() {
    setBusy("CURRENT");
    setError(null);
    try {
      const result = await locateWithCalibration({ targetAccuracyM: 50, maxDurationMs: 8000 });
      if (!result.fix) {
        setError(
          result.status === "gps_off" ? t("chat_loc_err_gps_off")
            : result.status === "timeout" ? t("chat_loc_err_timeout")
            : t("chat_loc_err_denied"),
        );
        return;
      }
      await onSend(buildLocationMeta({ lat: result.fix.lat, lng: result.fix.lng, accuracyM: result.fix.accuracy, source: "CURRENT" }));
    } catch {
      setError(t("chat_loc_err_timeout"));
    } finally {
      setBusy(null);
    }
  }

  async function sendShop() {
    if (!shop) return;
    setBusy("SHOP");
    setError(null);
    try {
      const label = [shop.name, shop.address].filter(Boolean).join(" · ");
      await onSend(buildLocationMeta({ lat: shop.lat, lng: shop.lng, label, source: "SHOP" }));
    } catch {
      setError(t("chat_loc_err_timeout"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="overlay" onClick={busy ? undefined : onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="chat-loc-title">
        <div className="sheet-grab" />
        <h3 id="chat-loc-title" className="bold h2" style={{ marginBottom: 4 }}>{t("chat_loc_title")}</h3>
        <p className="small muted" style={{ marginBottom: 14, lineHeight: 1.5 }}>{tf("chat_loc_hint", { name: recipientName })}</p>
        <div className="col gap-8">
          <button type="button" className="card row gap-12 center-v" style={{ padding: 14, textAlign: "left" }} disabled={busy !== null} onClick={sendCurrent}>
            <MapPin size={22} color="var(--brand-700)" />
            <div className="grow">
              <div className="semi small">{busy === "CURRENT" ? t("chat_loc_finding") : t("chat_loc_send_current")}</div>
              <div className="tiny muted">{t("chat_loc_send_current_hint")}</div>
            </div>
          </button>
          {shop && (
            <button type="button" className="card row gap-12 center-v" style={{ padding: 14, textAlign: "left" }} disabled={busy !== null} onClick={sendShop}>
              <Store size={22} color="var(--brand-700)" />
              <div className="grow">
                <div className="semi small">{t("chat_loc_send_shop")}</div>
                <div className="tiny muted">{[shop.name, shop.address].filter(Boolean).join(" · ")}</div>
              </div>
            </button>
          )}
          {error && <div className="small" role="alert" style={{ color: "var(--red-600)" }}>{error}</div>}
          <button type="button" className="btn btn-ghost btn-block" disabled={busy !== null} onClick={onClose}>{t("cancel")}</button>
        </div>
      </div>
    </div>
  );
}
