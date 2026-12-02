import type { ReactNode } from "react";
import {
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  Clock,
  HandshakeIcon,
  MapPin,
  Star,
} from "@/components/Icons";
import AvatarRing from "@/components/AvatarRing";
import LivePulseDot from "@/components/LivePulseDot";
import { SafeImg } from "@/components/common";
import { useI18n } from "@/lib/i18n";
import type { StorefrontStatItem } from "@/lib/storefrontProfileHelpers";
import {
  StorefrontActionBar,
  StorefrontBioBlock,
  StorefrontConversionButton,
  StorefrontQuickTags,
  type StorefrontActionSlot,
  type StorefrontConversionCta,
  type StorefrontQuickTag,
  type StorefrontStatusPill,
} from "./StorefrontHeaderShared";

const Handshake = HandshakeIcon as any;

export interface ProviderHeaderCardProps {
  isDesktop?: boolean;
  title: string;
  category?: string;
  avatarUrl?: string;
  isVerified?: boolean;
  isNew?: boolean;
  isOnline?: boolean;
  statusPill?: StorefrontStatusPill;
  startingPriceLabel?: string;
  responseTime?: string;
  locationLine?: string;
  hoursLine?: string;
  bio?: string;
  skills?: string[];
  vouchCount?: number;
  vouchAvatars?: { id: string; avatar: string }[];
  hasLiveStory: boolean;
  onTapAvatar?: () => void;
  stats: StorefrontStatItem[];
  onSelectStatTab: (tabTarget: string) => void;
  quickTags: StorefrontQuickTag[];
  isGuest: boolean;
  isOwner: boolean;
  preview?: boolean;
  ownerActions?: ReactNode;
  following: boolean;
  onToggleFollow: () => void;
  onMessage: () => void;
  thirdAction?: StorefrontActionSlot;
  conversionCta?: StorefrontConversionCta;
}

function statIcon(id: string) {
  if (id === "jobs") return <Briefcase size={13} />;
  if (id === "rating") return <Star size={13} weight="fill" color="var(--amber-500)" />;
  return <MapPin size={13} />;
}

/**
 * Distinct Specialist & Trust card for Providers:
 * emerald trust header band (no shop cover), circular portrait with live presence
 * dot, headline starting rate + response time beside portrait, 3-tile credential
 * bar, top skill chips, and neighbor vouch proof.
 */
export default function ProviderHeaderCard({
  isDesktop = false,
  title,
  category,
  avatarUrl,
  isVerified = false,
  isNew = false,
  isOnline = false,
  statusPill,
  startingPriceLabel,
  responseTime,
  locationLine,
  hoursLine,
  bio,
  skills = [],
  vouchCount = 0,
  vouchAvatars = [],
  hasLiveStory,
  onTapAvatar,
  stats,
  onSelectStatTab,
  quickTags,
  isGuest,
  isOwner,
  preview = false,
  ownerActions,
  following,
  onToggleFollow,
  onMessage,
  thirdAction,
  conversionCta,
}: ProviderHeaderCardProps) {
  const { t, tf } = useI18n();
  const avatarSize = isDesktop ? 86 : 76;
  const uniqueSkills = [...new Set(skills.filter(Boolean))];
  const visibleSkills = uniqueSkills.slice(0, 5);
  const extraSkillsCount = Math.max(0, uniqueSkills.length - visibleSkills.length);
  const firstName = title.split(" ")[0] || title;

  return (
    <section className={isDesktop ? "card pf-prov-head pf-prov-head--desktop" : "pf-prov-head"}>
      {/* Trust Accent Header Band + Presence Portrait + Rate/Availability */}
      <div className="pf-prov-band">
        <div className="pf-prov-hero-row">
          <div className="pf-prov-avatar-wrap">
            <AvatarRing
              size={avatarSize}
              ringPadding={3}
              radius="50%"
              onClick={onTapAvatar}
              ariaLabel={hasLiveStory ? t("prof_ig_view_story") : title}
              style={
                hasLiveStory
                  ? { boxShadow: "var(--shadow-sm)" }
                  : { background: "var(--prov-accent-border)", boxShadow: "none" }
              }
            >
              {avatarUrl ? (
                <SafeImg
                  src={avatarUrl}
                  alt=""
                  variant="avatar"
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
                    background: "var(--prov-accent-soft)",
                    color: "var(--prov-accent-text)",
                    border: "2.5px solid var(--surface)",
                    borderRadius: "50%",
                  }}
                  aria-hidden="true"
                >
                  <Briefcase size={28} />
                </span>
              )}
            </AvatarRing>
            <span
              className={isOnline ? "pf-prov-presence is-online" : "pf-prov-presence"}
              aria-hidden="true"
            />
          </div>

          <div className="pf-prov-intro">
            <div className="row wrap gap-6 center-v">
              <h1 className="pf-prov-name">{title}</h1>
              {isVerified && (
                <BadgeCheck size={17} weight="fill" color="var(--prov-accent-text)" />
              )}
              {isNew && (
                <span className="badge badge-new" style={{ fontSize: 10 }}>
                  {t("new_word")}
                </span>
              )}
            </div>

            {category && (
              <div className="tiny bold" style={{ color: "var(--prov-accent-text)" }}>
                {category}
              </div>
            )}

            <div className="pf-prov-rate-row">
              {startingPriceLabel && (
                <span className="pf-prov-rate-pill tabular-nums">
                  {startingPriceLabel}
                </span>
              )}
              {statusPill && (
                <span
                  className={`badge ${statusPill.open ? "badge-green" : "badge-gray"} row gap-4 center-v`}
                  style={{ fontSize: 10.5, padding: "2px 8px" }}
                >
                  {statusPill.pulse && statusPill.open && <LivePulseDot />}
                  <span>{statusPill.label}</span>
                </span>
              )}
              {responseTime && (
                <span className="pf-prov-response-chip">
                  <Clock size={11} />
                  <span>{responseTime}</span>
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 3-Tile Specialist Credential Strip */}
      <div className="pf-prov-credentials">
        {stats.map((stat) => (
          <button
            key={stat.id}
            type="button"
            className="pf-prov-cred-tile"
            onClick={() => {
              if (stat.tabTarget) onSelectStatTab(stat.tabTarget);
            }}
          >
            <span className="pf-prov-cred-top">
              {statIcon(stat.id)}
              <span className="pf-prov-cred-num tabular-nums">{stat.value}</span>
            </span>
            <span className="pf-prov-cred-label ellipsis">{stat.label}</span>
          </button>
        ))}
      </div>

      {/* Specialist Body: Service Area, Bio, Skills, Vouches, Tags & Actions */}
      <div className="pf-prov-body">
        {(locationLine || hoursLine) && (
          <div className="pf-ig-meta row wrap gap-8 center-v">
            {locationLine && (
              <span className="row gap-4 center-v">
                <MapPin size={13} color="var(--prov-accent-text)" style={{ flexShrink: 0 }} />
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

        <StorefrontBioBlock bio={bio} />

        {visibleSkills.length > 0 && (
          <div className="pf-prov-skills">
            {visibleSkills.map((skill) => (
              <span key={skill} className="pf-prov-skill-chip">
                <CheckCircle2 size={11} />
                <span>{skill}</span>
              </span>
            ))}
            {extraSkillsCount > 0 && (
              <span className="badge badge-gray" style={{ fontSize: 10.5 }}>
                {tf("prov_skills_more", { n: extraSkillsCount })}
              </span>
            )}
          </div>
        )}

        {vouchCount > 0 && (
          <div className="pf-prov-vouch-strip">
            {vouchAvatars.length > 0 && (
              <div className="pf-prov-vouch-avatars">
                {vouchAvatars.slice(0, 6).map((v) => (
                  <SafeImg
                    key={v.id}
                    src={v.avatar}
                    alt=""
                    variant="avatar"
                    className="pf-prov-vouch-avatar"
                  />
                ))}
              </div>
            )}
            <Handshake size={14} color="var(--prov-accent-text)" style={{ flexShrink: 0 }} />
            <span className="tiny semi" style={{ color: "var(--ink-800)" }}>
              {tf("neighbors_vouch_for", { count: vouchCount, name: firstName })}
            </span>
          </div>
        )}

        <StorefrontQuickTags quickTags={quickTags} />

        <StorefrontActionBar
          isGuest={isGuest}
          isOwner={isOwner}
          preview={preview}
          ownerActions={ownerActions}
          ownerActionGrid
          following={following}
          onToggleFollow={onToggleFollow}
          onMessage={onMessage}
          thirdAction={thirdAction}
          followTone="green"
        />

        <StorefrontConversionButton cta={conversionCta} tone="provider" />
      </div>
    </section>
  );
}
