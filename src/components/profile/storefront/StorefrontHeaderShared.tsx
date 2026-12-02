import { useState, type CSSProperties, type ReactNode } from "react";
import { MessageCircle, UserCheck, UserPlus } from "@/components/Icons";
import GuestSignInPrompt from "@/components/GuestSignInPrompt";
import { useI18n } from "@/lib/i18n";

export interface StorefrontQuickTag {
  id: string;
  label: string;
  icon: ReactNode;
  tone?: "default" | "brand" | "amber" | "green";
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  ariaPressed?: boolean;
}

export interface StorefrontActionSlot {
  label: string;
  icon: ReactNode;
  active?: boolean;
  tone?: "default" | "brand" | "green";
  onClick: () => void;
}

export interface StorefrontStatusPill {
  open: boolean;
  label: string;
  pulse?: boolean;
}

export interface StorefrontConversionCta {
  label: string;
  icon: ReactNode;
  disabled?: boolean;
  closed?: boolean;
  onClick: () => void;
}

const TAG_TONE_CLASS: Record<NonNullable<StorefrontQuickTag["tone"]>, string> = {
  default: "",
  brand: "pf-seller-tag--brand",
  amber: "pf-seller-tag--amber",
  green: "pf-seller-tag--green",
};

export function StorefrontBioBlock({ bio }: { bio?: string }) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);

  if (!bio) return null;
  const longBio = bio.length > 135;

  return (
    <p className="pf-ig-status">
      <span className={!expanded && longBio ? "clamp-2" : undefined}>{bio}</span>
      {longBio && (
        <button
          type="button"
          className="pf-ig-bio-expand"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? t("sf_ig_show_less") : t("sf_ig_show_more")}
        </button>
      )}
    </p>
  );
}

export function StorefrontQuickTags({ quickTags }: { quickTags: StorefrontQuickTag[] }) {
  if (quickTags.length === 0) return null;

  return (
    <div className="pf-seller-tags" style={{ marginTop: 6 }}>
      {quickTags.map((qt) => {
        const cls = `pf-seller-tag ${TAG_TONE_CLASS[qt.tone ?? "default"]}`.trim();
        if (qt.href && !qt.disabled) {
          return (
            <a
              key={qt.id}
              href={qt.href}
              className={cls}
              style={{ textDecoration: "none" }}
              onClick={qt.onClick}
            >
              {qt.icon}
              <span className="ellipsis">{qt.label}</span>
            </a>
          );
        }
        return (
          <button
            key={qt.id}
            type="button"
            className={cls}
            disabled={qt.disabled}
            aria-pressed={qt.ariaPressed}
            onClick={qt.onClick}
          >
            {qt.icon}
            <span className="ellipsis">{qt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function StorefrontActionBar({
  isGuest,
  isOwner,
  preview = false,
  ownerActions,
  ownerActionGrid = false,
  following,
  onToggleFollow,
  onMessage,
  thirdAction,
  followTone = "brand",
}: {
  isGuest: boolean;
  isOwner: boolean;
  preview?: boolean;
  ownerActions?: ReactNode;
  ownerActionGrid?: boolean;
  following: boolean;
  onToggleFollow: () => void;
  onMessage: () => void;
  thirdAction?: StorefrontActionSlot;
  followTone?: "brand" | "green";
}) {
  const { t } = useI18n();
  const showVisitorControls = !isOwner || preview;

  if (isGuest && showVisitorControls) {
    return (
      <div style={{ marginTop: 12 }}>
        <GuestSignInPrompt message={t("sf_guest_signin_prompt")} compact />
      </div>
    );
  }

  if (isOwner && !preview && ownerActions) {
    return (
      <div
        className={ownerActionGrid ? "pf-ig-actions" : "row wrap gap-8"}
        style={ownerActionGrid ? undefined : { marginTop: 12 }}
      >
        {ownerActions}
      </div>
    );
  }

  if (!showVisitorControls) return null;

  const followBtnStyle: CSSProperties | undefined =
    !following && followTone === "green"
      ? {
          background: "var(--prov-accent)",
          borderColor: "var(--prov-accent)",
          color: "var(--white)",
        }
      : undefined;

  const thirdStyle: CSSProperties =
    thirdAction?.tone === "green"
      ? {
          background: "var(--green-50)",
          borderColor: "var(--green-200)",
          color: "var(--green-700)",
          padding: "0 12px",
        }
      : thirdAction?.tone === "brand"
        ? {
            background: "var(--brand-50)",
            borderColor: "var(--brand-200)",
            color: "var(--brand-700)",
            padding: "0 12px",
          }
        : { padding: "0 12px" };

  return (
    <div
      className="pf-ig-actions"
      style={thirdAction ? undefined : { gridTemplateColumns: "1fr 1fr" }}
    >
      <button
        type="button"
        disabled={preview}
        className={
          following
            ? "btn btn-sm pf-ig-action-btn row center gap-6"
            : "btn btn-primary btn-sm pf-ig-action-primary row center gap-6"
        }
        style={followBtnStyle}
        onClick={onToggleFollow}
      >
        {following ? (
          <>
            <UserCheck size={15} />
            <span>{t("following")}</span>
          </>
        ) : (
          <>
            <UserPlus size={15} />
            <span>{t("follow_word")}</span>
          </>
        )}
      </button>

      <button
        type="button"
        disabled={preview}
        className="btn btn-sm pf-ig-action-btn row center gap-6"
        onClick={onMessage}
      >
        <MessageCircle size={15} />
        <span>{t("message")}</span>
      </button>

      {thirdAction && (
        <button
          type="button"
          disabled={preview}
          aria-pressed={thirdAction.active}
          className="btn btn-sm pf-ig-action-btn row center gap-6"
          style={thirdStyle}
          onClick={thirdAction.onClick}
        >
          {thirdAction.icon}
          <span>{thirdAction.label}</span>
        </button>
      )}
    </div>
  );
}

export function StorefrontConversionButton({
  cta,
  tone = "business",
}: {
  cta?: StorefrontConversionCta;
  tone?: "business" | "provider";
}) {
  if (!cta) return null;

  const activeStyle: CSSProperties =
    tone === "provider"
      ? {
          background: "var(--prov-accent-soft)",
          color: "var(--prov-accent-text)",
          border: "1px solid var(--prov-accent-border)",
        }
      : {
          background: "var(--biz-accent-soft)",
          color: "var(--biz-accent-strong)",
          border: "1px solid var(--line)",
        };

  return (
    <button
      type="button"
      className="btn btn-sm pf-sf-primary-cta row center gap-6"
      disabled={cta.disabled}
      style={
        cta.closed
          ? { background: "var(--ink-50)", color: "var(--ink-400)", border: "1px solid var(--line)" }
          : activeStyle
      }
      onClick={cta.onClick}
    >
      {cta.icon}
      <span>{cta.label}</span>
    </button>
  );
}
