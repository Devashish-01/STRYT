import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeftRight, Briefcase, Store, User } from "@/components/Icons";
import { SafeImg } from "@/components/common";
import { useI18n } from "@/lib/i18n";
import { useLongPress } from "@/hooks/useLongPress";
import { haptics } from "@/lib/haptics";
import AccountSwitcher from "@/components/AccountSwitcher";
import { useApp } from "@/store";

const HOLD_HINT_KEY = "stryt_profile_hold_hint_v1";

function readSwitchHintSeen(): boolean {
  try {
    return localStorage.getItem(HOLD_HINT_KEY) === "1";
  } catch {
    return true;
  }
}

function markSwitchHintSeen(): void {
  try {
    localStorage.setItem(HOLD_HINT_KEY, "1");
  } catch {
    /* ignore storage failures */
  }
}

interface FooterProfileTabProps {
  profilePath: string;
  active: boolean;
  avatarUrl?: string | null;
  avatarName?: string | null;
  fallbackKind?: "user" | "business" | "provider";
  tone?: "brand" | "green";
  /** Retained for backward-compatible callers; avatar slot handles active weight visually. */
  iconStrokeWidth?: number;
  label?: string;
}

/**
 * Instagram-style Footer Profile tab: displays the active account's circular
 * avatar (with an active ring), multi-account switch badge, 450ms hold-progress
 * ring feedback, and a one-time "Hold to switch" cue opening AccountSwitcher.
 */
export default function FooterProfileTab({
  profilePath,
  active,
  avatarUrl,
  avatarName,
  fallbackKind = "user",
  tone = "brand",
  label,
}: FooterProfileTabProps) {
  const nav = useNavigate();
  const { t, tf } = useI18n();
  const { ownedBusinessIds, ownedProviderId } = useApp();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const hasMultipleAccounts =
    ownedBusinessIds.length > 0 || Boolean(ownedProviderId) || fallbackKind !== "user";
  const [hint, setHint] = useState(() => hasMultipleAccounts && !readSwitchHintSeen());

  const openSwitcher = () => {
    markSwitchHintSeen();
    setHint(false);
    haptics.medium();
    setDrawerOpen(true);
  };

  const { isPressing, handlers: longPress, wrapTap } = useLongPress(openSwitcher);
  const profileTap = wrapTap(() => nav(profilePath));
  const tabLabel = label ?? t("profile");

  const trimmedName = (avatarName ?? "").trim();
  const avatarInitial = trimmedName ? trimmedName.charAt(0).toUpperCase() : "";
  const FallbackIcon =
    fallbackKind === "business" ? Store : fallbackKind === "provider" ? Briefcase : User;

  return (
    <>
      <button
        type="button"
        className={`nav-item nav-item--profile ${active ? "active" : ""}`}
        onClick={profileTap}
        {...longPress}
        aria-current={active ? "page" : undefined}
        aria-label={
          hasMultipleAccounts
            ? tf("footer_profile_switch_aria", { label: tabLabel })
            : tabLabel
        }
      >
        {hint && hasMultipleAccounts && !drawerOpen && (
          <span className="footer-profile-hint" role="status">
            {t("footer_hold_to_switch")}
          </span>
        )}
        <span className="footer-profile-slot">
          <span
            className={`footer-profile-ring${active ? " is-active" : ""}${isPressing ? " is-holding" : ""}${tone === "green" ? " is-green" : ""}`}
          >
            {isPressing && (
              <svg className="footer-profile-progress" viewBox="0 0 32 32" aria-hidden="true">
                <circle className="footer-profile-progress-track" cx="16" cy="16" r="14.5" />
                <circle className="footer-profile-progress-arc" cx="16" cy="16" r="14.5" />
              </svg>
            )}
            <span className="footer-profile-avatar">
              {avatarUrl ? (
                <SafeImg
                  src={avatarUrl}
                  alt=""
                  variant={fallbackKind === "business" ? "photo" : "avatar"}
                  className="footer-profile-img"
                />
              ) : avatarInitial ? (
                <span className="footer-profile-initial" aria-hidden="true">
                  {avatarInitial}
                </span>
              ) : (
                <FallbackIcon size={14} weight={active ? "fill" : "regular"} aria-hidden="true" />
              )}
            </span>
          </span>
          {hasMultipleAccounts && (
            <span
              className={`footer-profile-switch-dot${tone === "green" ? " is-green" : ""}`}
              aria-hidden="true"
            >
              <ArrowLeftRight size={8} weight="bold" />
            </span>
          )}
        </span>
        <span>{tabLabel}</span>
      </button>

      {drawerOpen && <AccountSwitcher onClose={() => setDrawerOpen(false)} />}
    </>
  );
}
