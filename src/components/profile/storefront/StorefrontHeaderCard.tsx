import { useState, type ReactNode } from "react";
import {
  BadgeCheck,
  Briefcase,
  Clock,
  MapPin,
  MessageCircle,
  Store,
  UserCheck,
  UserPlus,
} from "@/components/Icons";
import AvatarRing from "@/components/AvatarRing";
import GuestSignInPrompt from "@/components/GuestSignInPrompt";
import LivePulseDot from "@/components/LivePulseDot";
import { SafeImg } from "@/components/common";
import { useI18n } from "@/lib/i18n";
import type { StorefrontStatItem } from "@/lib/storefrontProfileHelpers";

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

export interface StorefrontHeaderCardProps {
  isDesktop?: boolean;
  variant: "business" | "provider";
  title: string;
  category?: string;
  avatarUrl?: string;
  isVerified?: boolean;
  isNew?: boolean;
  statusPill?: {
    open: boolean;
    label: string;
    pulse?: boolean;
  };
  priceTag?: string;
  locationLine?: string;
  hoursLine?: string;
  bio?: string;
  tags?: string[];
  hasLiveStory: boolean;
  onTapAvatar?: () => void;
  stats: StorefrontStatItem[];
  onSelectStatTab: (tabTarget: string) => void;
  quickTags: StorefrontQuickTag[];
  isGuest: boolean;
  isOwner: boolean;
  preview?: boolean;
  ownerActions?: ReactNode;
  ownerActionGrid?: boolean;
  following: boolean;
  onToggleFollow: () => void;
  onMessage: () => void;
  thirdAction?: StorefrontActionSlot;
  conversionCta?: {
    label: string;
    icon: ReactNode;
    disabled?: boolean;
    closed?: boolean;
    onClick: () => void;
  };
}

const TAG_TONE_CLASS: Record<NonNullable<StorefrontQuickTag["tone"]>, string> = {
  default: "",
  brand: "pf-seller-tag--brand",
  amber: "pf-seller-tag--amber",
  green: "pf-seller-tag--green",
};

export default function StorefrontHeaderCard({
  isDesktop = false,
  variant,
  title,
  category,
  avatarUrl,
  isVerified = false,
  isNew = false,
  statusPill,
  priceTag,
  locationLine,
  hoursLine,
  bio,
  tags = [],
  hasLiveStory,
  onTapAvatar,
  stats,
  onSelectStatTab,
  quickTags,
  isGuest,
  isOwner,
  preview = false,
  ownerActions,
  ownerActionGrid = false,
  following,
  onToggleFollow,
  onMessage,
  thirdAction,
  conversionCta,
}: StorefrontHeaderCardProps) {
  const { t } = useI18n();
  const [bioExpanded, setBioExpanded] = useState(false);
  const avatarSize = isDesktop ? 92 : 78;
  const showVisitorControls = !isOwner || preview;
  const longBio = Boolean(bio && bio.length > 135);

  return (
    <section className={isDesktop ? "card pf-ig-head pf-ig-head--desktop" : "pf-ig-head"}>
      {/* Row 1: AvatarRing + 3 Inline Stats */}
      <div className="pf-ig-row">
        <div className="pf-ig-avatar-wrap">
          <AvatarRing
            size={avatarSize}
            ringPadding={3}
            onClick={onTapAvatar}
            ariaLabel={hasLiveStory ? t("prof_ig_view_story") : title}
            style={
              hasLiveStory
                ? { boxShadow: "var(--shadow-sm)" }
                : { background: "var(--ink-200)", boxShadow: "none" }
            }
          >
            {avatarUrl ? (
              <SafeImg
                src={avatarUrl}
                alt=""
                variant={variant === "provider" ? "avatar" : "photo"}
                style={{
                  width: "100%",
                  height: "100%",
                  borderRadius: "50%",
                  objectFit: "cover",
                  border: "2.5px solid var(--surface)",
                  display: "block",
                }}
              />
            ) : (
              <span
                style={{
                  width: "100%",
                  height: "100%",
                  display: "grid",
                  placeItems: "center",
                  background: "var(--brand-50)",
                  color: "var(--brand-700)",
                  border: "2.5px solid var(--surface)",
                  borderRadius: "50%",
                }}
                aria-hidden="true"
              >
                {variant === "business" ? <Store size={30} /> : <Briefcase size={30} />}
              </span>
            )}
          </AvatarRing>
        </div>

        <div className="pf-ig-stats">
          {stats.map((stat) => (
            <button
              key={stat.id}
              type="button"
              className="pf-ig-stat"
              onClick={() => { if (stat.tabTarget) onSelectStatTab(stat.tabTarget); }}
            >
              <span className="pf-ig-stat-num tabular-nums">{stat.value}</span>
              <span className="pf-ig-stat-label ellipsis">{stat.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Row 2: Identity, Live Status, Meta, Expandable Bio & Compact Tags */}
      <div className="pf-ig-bio">
        <div className="row wrap gap-6 center-v">
          <h1 className="pf-ig-name">{title}</h1>
          {isVerified && (
            <BadgeCheck size={17} weight="fill" color="var(--brand-600)" />
          )}
          {isNew && <span className="badge badge-new" style={{ fontSize: 10 }}>{t("new_word")}</span>}
          {statusPill && (
            <span
              className={`badge ${statusPill.open ? "badge-green" : "badge-gray"} row gap-4 center-v`}
              style={{ fontSize: 10.5, padding: "2px 8px" }}
            >
              {statusPill.pulse && statusPill.open && <LivePulseDot />}
              <span>{statusPill.label}</span>
            </span>
          )}
        </div>

        {(category || priceTag) && (
          <div className="row wrap gap-6 center-v">
            {category && (
              <span className="tiny bold" style={{ color: "var(--brand-700)" }}>
                {category}
              </span>
            )}
            {priceTag && (
              <span className="badge badge-green tabular-nums" style={{ fontSize: 10.5, padding: "2px 8px" }}>
                {priceTag}
              </span>
            )}
          </div>
        )}

        {(locationLine || hoursLine) && (
          <div className="pf-ig-meta row wrap gap-8 center-v">
            {locationLine && (
              <span className="row gap-4 center-v">
                <MapPin size={13} color="var(--brand-600)" style={{ flexShrink: 0 }} />
                <span>{locationLine}</span>
              </span>
            )}
            {hoursLine && (
              <span className="row gap-4 center-v">
                <Clock size={12} color="var(--ink-500)" style={{ flexShrink: 0 }} />
                <span>{hoursLine}</span>
              </span>
            )}
          </div>
        )}

        {bio && (
          <p className="pf-ig-status">
            <span className={!bioExpanded && longBio ? "clamp-2" : undefined}>{bio}</span>
            {longBio && (
              <button
                type="button"
                className="pf-ig-bio-expand"
                onClick={() => setBioExpanded((v) => !v)}
              >
                {bioExpanded ? t("sf_ig_show_less") : t("sf_ig_show_more")}
              </button>
            )}
          </p>
        )}

        {tags.length > 0 && (
          <div className="row wrap gap-6" style={{ marginTop: 2 }}>
            {[...new Set(tags)].slice(0, 6).map((tag) => (
              <span key={tag} className="badge badge-gray" style={{ fontSize: 10.5 }}>
                {tag}
              </span>
            ))}
          </div>
        )}

        {quickTags.length > 0 && (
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
        )}
      </div>

      {/* Row 3: Unified 3-Slot Action Bar */}
      {isGuest && showVisitorControls ? (
        <div style={{ marginTop: 12 }}>
          <GuestSignInPrompt message="Sign in to book, message or follow" compact />
        </div>
      ) : isOwner && !preview && ownerActions ? (
        <div
          className={ownerActionGrid ? "pf-ig-actions" : "row wrap gap-8"}
          style={ownerActionGrid ? undefined : { marginTop: 12 }}
        >
          {ownerActions}
        </div>
      ) : showVisitorControls ? (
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
              style={
                thirdAction.tone === "green"
                  ? {
                    background: "var(--green-50)",
                    borderColor: "var(--green-200)",
                    color: "var(--green-700)",
                    padding: "0 12px",
                  }
                  : thirdAction.tone === "brand"
                    ? {
                      background: "var(--brand-50)",
                      borderColor: "var(--brand-200)",
                      color: "var(--brand-700)",
                      padding: "0 12px",
                    }
                    : { padding: "0 12px" }
              }
              onClick={thirdAction.onClick}
            >
              {thirdAction.icon}
              <span>{thirdAction.label}</span>
            </button>
          )}
        </div>
      ) : null}

      {/* Row 4: Optional Single Primary Transaction CTA (Order / Book / Owner Console) */}
      {conversionCta && (
        <button
          type="button"
          className="btn btn-sm pf-sf-primary-cta row center gap-6"
          disabled={conversionCta.disabled}
          style={
            conversionCta.closed
              ? { background: "var(--ink-50)", color: "var(--ink-400)", border: "1px solid var(--line)" }
              : {
                background: "var(--biz-accent-soft, var(--brand-50))",
                color: "var(--biz-accent-strong, var(--brand-700))",
                border: "1px solid var(--brand-200)",
              }
          }
          onClick={conversionCta.onClick}
        >
          {conversionCta.icon}
          <span>{conversionCta.label}</span>
        </button>
      )}
    </section>
  );
}
