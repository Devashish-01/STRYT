import { useNavigate } from "react-router-dom";
import { ArrowLeft, BadgeCheck, DotsThree, Plus, Share2, UserCircle } from "@/components/Icons";
import type { AmbientTheme } from "@/features/ambient/useAmbientTheme";
import { useI18n } from "@/lib/i18n";

interface PublicProfileTopBarProps {
  title: string;
  isSelf: boolean;
  isVerified: boolean;
  ambient: AmbientTheme;
  onOpenShare: () => void;
  onOpenCreate?: () => void;
  onOpenMore?: () => void;
  isDesktop?: boolean;
}

export default function PublicProfileTopBar({
  title,
  isSelf,
  isVerified,
  ambient,
  onOpenShare,
  onOpenCreate,
  onOpenMore,
  isDesktop = false,
}: PublicProfileTopBarProps) {
  const nav = useNavigate();
  const { t } = useI18n();

  function handleBack() {
    if (window.history.length > 1) nav(-1);
    else nav(isSelf ? "/profile" : "/explore");
  }

  return (
    <header className={isDesktop ? "pf-topbar pf-topbar--desktop" : "pf-topbar"}>
      <div className="pf-topbar-inner">
        <div className="row center-v gap-8" style={{ minWidth: 0 }}>
          <button
            type="button"
            className="icon-btn pf-top-icon-btn"
            aria-label={t("back_word")}
            onClick={handleBack}
          >
            <ArrowLeft size={18} />
          </button>

          <div className="row center-v gap-6" style={{ minWidth: 0 }}>
            <span className="pf-handle-text ellipsis" style={{ maxWidth: isDesktop ? 260 : 155 }}>
              {title}
            </span>
            {isVerified && (
              <BadgeCheck size={16} weight="fill" color="var(--brand-600)" style={{ flexShrink: 0 }} />
            )}
            {isSelf && (
              <span className="pf-pub-badge">{t("pub_ig_preview_pill")}</span>
            )}
          </div>
        </div>

        {isDesktop && (
          <span className="pf-topbar-ambient tiny ellipsis">
            {ambient.greeting} · {ambient.ambientSubtitle.toLowerCase()}
          </span>
        )}

        <div className="pf-topbar-actions">
          {isSelf && onOpenCreate && (
            <button
              type="button"
              className="icon-btn pf-top-icon-btn"
              aria-label={t("prof_ig_create_aria")}
              onClick={onOpenCreate}
            >
              <Plus size={18} />
            </button>
          )}
          <button
            type="button"
            className="icon-btn pf-top-icon-btn"
            aria-label={t("share_profile_label")}
            onClick={onOpenShare}
          >
            <Share2 size={17} />
          </button>
          {isSelf ? (
            <button
              type="button"
              className="icon-btn pf-top-icon-btn"
              aria-label={t("pub_ig_back_personal")}
              title={t("pub_ig_back_personal")}
              onClick={() => nav("/profile")}
            >
              <UserCircle size={18} />
            </button>
          ) : onOpenMore ? (
            <button
              type="button"
              className="icon-btn pf-top-icon-btn"
              aria-label={t("pub_ig_more_aria")}
              onClick={onOpenMore}
            >
              <DotsThree size={20} weight="bold" />
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}
