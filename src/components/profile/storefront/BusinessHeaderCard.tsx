import type { ReactNode } from "react";
import { BadgeCheck, Clock, MapPin, Store, Tag } from "@/components/Icons";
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

export interface BusinessFulfillmentChip {
  id: string;
  label: string;
  icon: ReactNode;
}

export interface BusinessHeaderCardProps {
  isDesktop?: boolean;
  title: string;
  category?: string;
  coverImage?: string;
  logoUrl?: string;
  isVerified?: boolean;
  isNew?: boolean;
  statusPill?: StorefrontStatusPill;
  locationLine?: string;
  hoursLine?: string;
  offerText?: string;
  fulfillmentChips?: BusinessFulfillmentChip[];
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
  following: boolean;
  onToggleFollow: () => void;
  onMessage: () => void;
  thirdAction?: StorefrontActionSlot;
  conversionCta?: StorefrontConversionCta;
}

/**
 * Distinct Storefront identity card for Businesses:
 * cover banner + rounded-square shop badge, 3-cell storefront scorecard,
 * place/fulfillment chips, promo strip, and commerce conversion CTA.
 */
export default function BusinessHeaderCard({
  isDesktop = false,
  title,
  category,
  coverImage,
  logoUrl,
  isVerified = false,
  isNew = false,
  statusPill,
  locationLine,
  hoursLine,
  offerText,
  fulfillmentChips = [],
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
  following,
  onToggleFollow,
  onMessage,
  thirdAction,
  conversionCta,
}: BusinessHeaderCardProps) {
  const { t } = useI18n();
  const logoSize = isDesktop ? 82 : 72;
  const tileUrl = logoUrl || coverImage;

  return (
    <section className={isDesktop ? "card pf-biz-head pf-biz-head--desktop" : "pf-biz-head"}>
      {/* Storefront Cover Strip */}
      <div className="pf-biz-cover">
        {coverImage ? (
          <SafeImg src={coverImage} alt="" variant="photo" className="pf-biz-cover-img" />
        ) : (
          <div className="pf-biz-cover-fallback" aria-hidden="true">
            <Store size={42} />
          </div>
        )}
        <div className="pf-biz-cover-scrim" aria-hidden="true" />
        <div className="pf-biz-cover-top">
          {category ? (
            <span className="pf-biz-cover-cat ellipsis">
              <Store size={11} color="var(--biz-accent-strong)" style={{ flexShrink: 0 }} />
              <span className="ellipsis">{category}</span>
            </span>
          ) : (
            <span />
          )}
          {statusPill && (
            <span
              className={`badge ${statusPill.open ? "badge-green" : "badge-gray"} row gap-4 center-v`}
              style={{ fontSize: 10.5, padding: "3px 9px", boxShadow: "var(--shadow-sm)", flexShrink: 0 }}
            >
              {statusPill.pulse && statusPill.open && <LivePulseDot />}
              <span>{statusPill.label}</span>
            </span>
          )}
        </div>
      </div>

      {/* Storefront Body */}
      <div className="pf-biz-body">
        {/* Overlapping Rounded-Square Shop Badge + Name & Address */}
        <div className="pf-biz-identity-row">
          <div className="pf-biz-logo-wrap">
            <AvatarRing
              size={logoSize}
              ringPadding={3}
              radius={19}
              onClick={onTapAvatar}
              ariaLabel={hasLiveStory ? t("prof_ig_view_story") : title}
              style={
                hasLiveStory
                  ? { boxShadow: "var(--shadow-sm)" }
                  : { background: "var(--ink-200)", boxShadow: "none" }
              }
            >
              {tileUrl ? (
                <SafeImg
                  src={tileUrl}
                  alt=""
                  variant="photo"
                  style={{
                    width: "100%",
                    height: "100%",
                    borderRadius: 16,
                    objectFit: "cover",
                    border: "2px solid var(--surface)",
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
                    background: "var(--biz-accent-soft)",
                    color: "var(--biz-accent-strong)",
                    border: "2px solid var(--surface)",
                    borderRadius: 16,
                  }}
                  aria-hidden="true"
                >
                  <Store size={28} />
                </span>
              )}
            </AvatarRing>
          </div>

          <div className="pf-biz-title-col">
            <div className="row wrap gap-6 center-v">
              <h1 className="pf-biz-title">{title}</h1>
              {isVerified && (
                <BadgeCheck size={17} weight="fill" color="var(--biz-accent-strong)" />
              )}
              {isNew && (
                <span className="badge badge-new" style={{ fontSize: 10 }}>
                  {t("new_word")}
                </span>
              )}
            </div>
            {(locationLine || hoursLine) && (
              <div className="pf-ig-meta row wrap gap-8 center-v">
                {locationLine && (
                  <span className="row gap-4 center-v">
                    <MapPin size={12} color="var(--biz-accent-strong)" style={{ flexShrink: 0 }} />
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
          </div>
        </div>

        {/* 3-Column Storefront Scorecard */}
        <div className="pf-biz-scorecard">
          {stats.map((stat) => (
            <button
              key={stat.id}
              type="button"
              className="pf-biz-score-cell"
              onClick={() => {
                if (stat.tabTarget) onSelectStatTab(stat.tabTarget);
              }}
            >
              <span className="pf-biz-score-num tabular-nums">{stat.value}</span>
              <span className="pf-biz-score-label ellipsis">{stat.label}</span>
            </button>
          ))}
        </div>

        {/* Active Offer / Promo Strip */}
        {offerText && (
          <div className="pf-biz-offer-pill">
            <Tag size={13} style={{ flexShrink: 0 }} />
            <span>{offerText}</span>
          </div>
        )}

        {/* Fulfillment Capabilities */}
        {fulfillmentChips.length > 0 && (
          <div className="pf-biz-fulfill-row">
            {fulfillmentChips.map((chip) => (
              <span key={chip.id} className="pf-biz-fulfill-chip">
                {chip.icon}
                <span>{chip.label}</span>
              </span>
            ))}
          </div>
        )}

        {/* Bio & Category Tags */}
        <div className="pf-ig-bio" style={{ marginTop: 10 }}>
          <StorefrontBioBlock bio={bio} />

          {tags.length > 0 && (
            <div className="row wrap gap-6" style={{ marginTop: 2 }}>
              {[...new Set(tags)].slice(0, 6).map((tag) => (
                <span key={tag} className="badge badge-gray" style={{ fontSize: 10.5 }}>
                  {tag}
                </span>
              ))}
            </div>
          )}

          <StorefrontQuickTags quickTags={quickTags} />
        </div>

        {/* Action Bar + Primary Storefront CTA */}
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
        />

        <StorefrontConversionButton cta={conversionCta} tone="business" />
      </div>
    </section>
  );
}
