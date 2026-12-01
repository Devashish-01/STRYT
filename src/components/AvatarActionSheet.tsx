import { useNavigate } from "react-router-dom";
import { Eye, Camera, UserCircle, ChevronRight, Sparkles } from "@/components/Icons";
import { useApp } from "@/store";
import { useI18n } from "@/lib/i18n";

/** Quick actions for your own avatar — view active story, view photo, change photo, or open public profile. */
export default function AvatarActionSheet({
  onClose,
  onViewPhoto,
  onViewStory,
}: {
  onClose: () => void;
  onViewPhoto: () => void;
  onViewStory?: () => void;
}) {
  const nav = useNavigate();
  const { user } = useApp();
  const { t } = useI18n();

  const rows: { icon: React.ReactNode; label: string; onClick: () => void }[] = [
    ...(onViewStory ? [{ icon: <Sparkles size={19} color="var(--brand-600)" />, label: t("prof_ig_view_story"), onClick: onViewStory }] : []),
    { icon: <Eye size={19} />, label: "View photo", onClick: onViewPhoto },
    { icon: <Camera size={19} />, label: "Change photo", onClick: () => { onClose(); nav("/profile/edit"); } },
    { icon: <UserCircle size={19} />, label: "View public profile", onClick: () => { onClose(); nav(`/u/${user.id}`); } },
  ];

  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grab" />
        <h3 className="bold h2" style={{ marginBottom: 14 }}>Profile photo</h3>
        <div className="col gap-8">
          {rows.map((r) => (
            <button key={r.label} className="pf-row" onClick={r.onClick}>
              <span className="pf-row-icon">{r.icon}</span>
              <span className="semi grow" style={{ fontSize: 14 }}>{r.label}</span>
              <ChevronRight size={18} color="var(--ink-300)" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
