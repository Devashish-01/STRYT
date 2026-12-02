import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, BadgeCheck, Bookmark, Briefcase, DotsThree, Heart, Share2, Store } from "@/components/Icons";
import type { AmbientTheme } from "@/features/ambient/useAmbientTheme";
import { useSmartBack } from "@/hooks/useSmartBack";
import { useI18n } from "@/lib/i18n";

interface StorefrontTopBarProps {
  variant?: "business" | "provider";
  title: string;
  isVerified?: boolean;
  badgeLabel?: string;
  ambient: AmbientTheme;
  backMode: "pop" | "manage-link" | "none";
  backTo?: string;
  backAriaLabel?: string;
  showVisitorSocial?: boolean;
  showSaveActions?: boolean;
  saved?: boolean;
  onShare?: () => void;
  onOpenList?: () => void;
  onToggleFavorite?: () => void;
  onOpenMore?: () => void;
  ownerToolbarActions?: ReactNode;
  isDesktop?: boolean;
}

export default function StorefrontTopBar({
  variant,
  title,
  isVerified = false,
  badgeLabel,
  ambient,
  backMode,
  backTo,
  backAriaLabel,
  showVisitorSocial = false,
  showSaveActions = false,
  saved = false,
  onShare,
  onOpenList,
  onToggleFavorite,
  onOpenMore,
  ownerToolbarActions,
  isDesktop = false,
}: StorefrontTopBarProps) {
  const goBack = useSmartBack("/explore");
  const { t } = useI18n();
  const verifiedColor = variant === "provider" ? "var(--prov-accent-text)" : "var(--biz-accent-strong)";

  return (
    <header className={isDesktop ? "pf-topbar pf-topbar--desktop" : "pf-topbar"}>
      <div className="pf-topbar-inner">
        <div className="row center-v gap-8" style={{ minWidth: 0 }}>
          {backMode === "manage-link" && backTo ? (
            <Link
              to={backTo}
              replace
              className="icon-btn pf-top-icon-btn"
              aria-label={backAriaLabel ?? t("back_word")}
            >
              <ArrowLeft size={18} />
            </Link>
          ) : backMode === "pop" ? (
            <button
              type="button"
              className="icon-btn pf-top-icon-btn"
              aria-label={backAriaLabel ?? t("back_word")}
              onClick={goBack}
            >
              <ArrowLeft size={18} />
            </button>
          ) : null}

          <div className="row center-v gap-6" style={{ minWidth: 0 }}>
            {variant && (
              <span
                className={
                  variant === "provider"
                    ? "pf-sf-role-icon pf-sf-role-icon--provider"
                    : "pf-sf-role-icon pf-sf-role-icon--business"
                }
                aria-hidden="true"
              >
                {variant === "provider" ? <Briefcase size={13} /> : <Store size={13} />}
              </span>
            )}
            <span className="pf-handle-text ellipsis" style={{ maxWidth: isDesktop ? 260 : 155 }}>
              {title}
            </span>
            {isVerified && (
              <BadgeCheck size={16} weight="fill" color={verifiedColor} style={{ flexShrink: 0 }} />
            )}
            {badgeLabel && <span className="pf-pub-badge">{badgeLabel}</span>}
          </div>
        </div>

        {isDesktop && (
          <span className="pf-topbar-ambient tiny ellipsis">
            {ambient.greeting} · {ambient.ambientSubtitle.toLowerCase()}
          </span>
        )}

        <div className="pf-topbar-actions">
          {showVisitorSocial && onShare && (
            <button
              type="button"
              className="icon-btn pf-top-icon-btn"
              aria-label={t("share_word")}
              onClick={onShare}
            >
              <Share2 size={17} />
            </button>
          )}
          {showVisitorSocial && showSaveActions && onOpenList && (
            <button
              type="button"
              className="icon-btn pf-top-icon-btn"
              aria-label={t("save_word")}
              onClick={onOpenList}
            >
              <Bookmark size={17} />
            </button>
          )}
          {showVisitorSocial && showSaveActions && onToggleFavorite && (
            <button
              type="button"
              className="icon-btn pf-top-icon-btn"
              aria-label={t("save_word")}
              aria-pressed={saved}
              onClick={onToggleFavorite}
            >
              <Heart
                size={17}
                weight={saved ? "fill" : "regular"}
                color={saved ? "var(--red-500)" : undefined}
              />
            </button>
          )}
          {showVisitorSocial && showSaveActions && onOpenMore && (
            <button
              type="button"
              className="icon-btn pf-top-icon-btn"
              aria-label={t("sf_ig_more_aria")}
              onClick={onOpenMore}
            >
              <DotsThree size={20} weight="bold" />
            </button>
          )}
          {ownerToolbarActions}
        </div>
      </div>
    </header>
  );
}
