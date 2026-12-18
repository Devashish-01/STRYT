import { createPortal } from "react-dom";
import { MapPin, Eye, ShieldCheck, X } from "@/components/Icons";
import { useI18n } from "@/lib/i18n";
import { haptics } from "@/lib/haptics";

/** Says what "posts and stories travel with me" shows, to whom and how to stop, before anything is sent. */
export default function LiveSpotConsentSheet({ onAccept, onClose }: { onAccept: () => void; onClose: () => void }) {
  const { t } = useI18n();
  const rows = [
    { icon: Eye, text: t("ls_body1") },
    { icon: MapPin, text: t("ls_body2") },
    { icon: ShieldCheck, text: t("ls_body3") },
    { icon: MapPin, text: t("ls_body4") },
  ];
  return createPortal(
    <div className="overlay" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="live-spot-title" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grab" />
        <div className="row between center-v" style={{ marginBottom: 12 }}>
          <h3 id="live-spot-title" className="bold h2">{t("ls_title")}</h3>
          <button className="icon-btn" onClick={onClose} aria-label={t("close_word")} style={{ background: "var(--ink-100)", flexShrink: 0 }}>
            <X size={16} />
          </button>
        </div>
        <div className="col gap-12" style={{ marginBottom: 16 }}>
          {rows.map((r) => {
            const Icon = r.icon;
            return (
              <div key={r.text} className="row gap-10" style={{ alignItems: "flex-start" }}>
                <Icon size={16} color="var(--brand-600)" />
                <span className="small" style={{ minWidth: 0 }}>{r.text}</span>
              </div>
            );
          })}
        </div>
        <button className="btn btn-primary btn-block" style={{ height: 48 }} onClick={() => { haptics.medium(); onAccept(); }}>
          {t("ls_accept")}
        </button>
        <button className="btn btn-block" style={{ marginTop: 6, height: 44, background: "transparent", color: "var(--ink-600)" }} onClick={onClose}>
          {t("ls_later")}
        </button>
      </div>
    </div>,
    document.body,
  );
}
