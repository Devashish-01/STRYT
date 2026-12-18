import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { SafeImg } from "@/components/common";
import { Users, X, UserPlus, Eye } from "@/components/Icons";
import { useQuery } from "@/hooks/useApi";
import { useI18n } from "@/lib/i18n";
import { haptics } from "@/lib/haptics";
import { emergencyService } from "@/services/engagement/emergencyService";

const SHOWN = 5;

/**
 * The sheet the My People button opens on a tap: the share switch, who can see you, your contacts and a way
 * in to the full hub. Before this the tap started a live broadcast straight away and the settings sat behind a
 * long-press nobody finds. Stopping is still one tap on the button itself, never gated by this sheet.
 */
export default function MyPeopleSheet({ onStart, onClose }: { onStart: () => void; onClose: () => void }) {
  const { t, tf } = useI18n();
  const nav = useNavigate();
  const { data: contacts, loading } = useQuery(() => emergencyService.listContacts(), []);
  const list = contacts ?? [];

  const go = (path: string) => { onClose(); nav(path); };

  return createPortal(
    <div className="overlay" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="mp-sheet-title" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grab" />
        <div className="row between center-v" style={{ marginBottom: 2 }}>
          <div className="row gap-8 center-v">
            <span className="mp-badge"><Users size={17} color="var(--accent-600)" /></span>
            <h3 id="mp-sheet-title" className="bold h2">{t("mp_title")}</h3>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label={t("close_word")} style={{ background: "var(--ink-100)", flexShrink: 0 }}>
            <X size={16} />
          </button>
        </div>
        <p className="small muted" style={{ marginBottom: 14 }}>{t("mp_sub")}</p>

        <div className="mp-switch-row">
          <div className="col" style={{ gap: 2, minWidth: 0 }}>
            <span className="semi">{t("mp_switch")}</span>
            <span className="tiny muted">{t("mp_switch_hint")}</span>
          </div>
          <button
            type="button" role="switch" aria-checked={false} aria-label={t("mp_switch")}
            className="mp-switch"
            onClick={() => { haptics.medium(); onStart(); }}
          ><span className="mp-knob" /></button>
        </div>

        <div className="row gap-8 center-v" style={{ marginTop: 16 }}>
          <Eye size={15} color="var(--ink-600)" />
          <span className="semi small">{t("mp_who")}</span>
        </div>
        <p className="tiny muted" style={{ margin: "2px 0 10px" }}>{t("mp_who_body")}</p>

        {loading && list.length === 0 ? (
          <div className="skel" style={{ height: 44, borderRadius: 12 }} />
        ) : list.length === 0 ? (
          <p className="small muted" style={{ marginBottom: 10 }}>{t("mp_none")}</p>
        ) : (
          <ul className="mp-contacts">
            {list.slice(0, SHOWN).map((c) => (
              <li key={c.id} className="row gap-10 center-v">
                <SafeImg src={c.avatar} alt="" variant="avatar" className="mp-avatar" />
                <span className="semi small mp-cname">{c.name}</span>
              </li>
            ))}
            {list.length > SHOWN && <li className="tiny muted">{tf("mp_more", { n: list.length - SHOWN })}</li>}
          </ul>
        )}

        <button className="btn btn-block row gap-8 center" style={{ marginTop: 10, height: 44 }} onClick={() => go("/safety/contacts")}>
          <UserPlus size={16} /> {t("mp_add")}
        </button>
        <button className="btn btn-block" style={{ marginTop: 6, height: 44, background: "transparent", color: "var(--ink-600)" }} onClick={() => go("/safety")}>
          {t("mp_hub")}
        </button>
      </div>
    </div>,
    document.body,
  );
}
