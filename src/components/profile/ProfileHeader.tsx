import { useNavigate } from "react-router-dom";
import {
  BadgeCheck,
  Briefcase,
  ChevronRight,
  Globe,
  Lock,
  MapPin,
  Pencil,
  Plus,
  Share2,
  Star,
  Store,
  UserCircle,
} from "@/components/Icons";
import AvatarRing from "@/components/AvatarRing";
import { SafeImg } from "@/components/common";
import type { AmbientTheme } from "@/features/ambient/useAmbientTheme";
import { useI18n } from "@/lib/i18n";
import { displayName } from "@/lib/publicName";
import type { Business, CurrentUser } from "@/types";

interface ProfileHeaderProps {
  user: CurrentUser;
  ambient: AmbientTheme;
  postsCount: number;
  followersCount: number;
  followingCount: number;
  hasActiveStory: boolean;
  myBusinesses: Business[];
  ownedProviderId: string | null;
  onTapAvatar: () => void;
  onTapAddStory: () => void;
  onTapPostsStat: () => void;
  onOpenShare: () => void;
  isDesktop?: boolean;
}

export default function ProfileHeader({
  user,
  ambient,
  postsCount,
  followersCount,
  followingCount,
  hasActiveStory,
  myBusinesses,
  ownedProviderId,
  onTapAvatar,
  onTapAddStory,
  onTapPostsStat,
  onOpenShare,
  isDesktop = false,
}: ProfileHeaderProps) {
  const nav = useNavigate();
  const { t } = useI18n();
  const avatarSize = isDesktop ? 92 : 78;
  const fullName = displayName(user.name);
  const hasSellerBridge = myBusinesses.length > 0 || Boolean(ownedProviderId);

  const stats = [
    { label: t("prof_ig_posts"), value: postsCount, onClick: onTapPostsStat },
    { label: t("prof_ig_followers"), value: followersCount, onClick: () => nav("/followers") },
    { label: t("following"), value: followingCount, onClick: () => nav("/bookmarks?tab=following") },
  ];

  return (
    <section className={isDesktop ? "card pf-ig-head pf-ig-head--desktop" : "pf-ig-head"}>
      {/* Row 1: Avatar + 3 Inline Stats */}
      <div className="pf-ig-row">
        <div className="pf-ig-avatar-wrap">
          <AvatarRing
            size={avatarSize}
            ringPadding={3}
            onClick={onTapAvatar}
            ariaLabel={t("prof_ig_view_story")}
            style={
              hasActiveStory
                ? { boxShadow: "var(--shadow-sm)" }
                : { background: "var(--ink-200)", boxShadow: "none" }
            }
          >
            <SafeImg
              src={user.avatar}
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
          </AvatarRing>
          {!hasActiveStory && (
            <button
              type="button"
              className="pf-ig-avatar-plus"
              aria-label={t("story_add_aria")}
              onClick={onTapAddStory}
            >
              <Plus size={12} strokeWidth={3} />
            </button>
          )}
        </div>

        <div className="pf-ig-stats">
          {stats.map((stat) => (
            <button key={stat.label} type="button" className="pf-ig-stat" onClick={stat.onClick}>
              <span className="pf-ig-stat-num tabular-nums">{stat.value}</span>
              <span className="pf-ig-stat-label ellipsis">{stat.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Row 2: Identity, Privacy, Area, Trust & Status */}
      <div className="pf-ig-bio">
        <div className="row wrap gap-6 center-v">
          <h1 className="pf-ig-name">{fullName}</h1>
          {Boolean(user.phone) && (
            <BadgeCheck size={17} weight="fill" color="var(--brand-600)" />
          )}
          <button
            type="button"
            className="pf-ig-privacy-pill"
            onClick={() => nav("/settings/privacy")}
          >
            {user.showNamePublicly ? <Globe size={11} /> : <Lock size={11} />}
            <span>{user.showNamePublicly ? t("prof_ig_name_public") : t("prof_ig_name_private")}</span>
          </button>
        </div>

        {!user.alias && (
          <button
            type="button"
            className="pf-ig-claim-pill"
            onClick={() => nav("/profile/edit")}
          >
            <Pencil size={12} />
            <span>{t("prof_ig_claim_handle")} — {t("prof_ig_claim_handle_hint")}</span>
          </button>
        )}

        <div className="pf-ig-meta row wrap gap-8 center-v">
          <button
            type="button"
            className="pf-ig-meta-link"
            onClick={() => nav("/profile/edit")}
          >
            <MapPin size={13} color="var(--brand-600)" />
            <span>{user.area || t("explore_change_location")}</span>
          </button>
          {(user.ratingCount ?? 0) > 0 && (
            <span className="row gap-4 center-v tabular-nums">
              <Star size={12} weight="fill" color="var(--amber-500)" />
              <span>{user.ratingAvg.toFixed(1)} ({user.ratingCount})</span>
            </span>
          )}
        </div>

        <p className="pf-ig-status">
          {ambient.greeting} · {ambient.ambientSubtitle.toLowerCase()}
        </p>

        {user.customerEnabled === false && (
          <button
            type="button"
            className="pf-ig-hidden-banner"
            onClick={() => nav("/settings/data")}
          >
            <Lock size={13} />
            <span>{t("prof_ig_profile_hidden")}</span>
            <ChevronRight size={14} style={{ marginLeft: "auto" }} />
          </button>
        )}
      </div>

      {/* Row 3: Equal Action Buttons */}
      <div className="pf-ig-actions">
        <button
          type="button"
          className="btn btn-sm pf-ig-action-btn"
          onClick={() => nav("/profile/edit")}
        >
          {t("prof_ig_edit")}
        </button>
        <button
          type="button"
          className="btn btn-sm pf-ig-action-btn"
          onClick={onOpenShare}
        >
          {t("prof_ig_share")}
        </button>
        <button
          type="button"
          className="btn btn-sm pf-ig-action-icon"
          aria-label={t("prof_ig_public_view")}
          title={t("prof_ig_public_view")}
          onClick={() => nav(`/u/${user.id}`)}
        >
          <UserCircle size={17} />
        </button>
      </div>

      {/* Compact clickable tags for linked shop(s) and provider account */}
      {hasSellerBridge && (
        <div className="pf-seller-tags">
          {myBusinesses.map((biz) => (
            <button
              key={biz.id}
              type="button"
              className="pf-seller-tag pf-seller-tag--amber"
              onClick={() => nav(`/business/${biz.id}/manage`)}
            >
              {biz.coverImage ? (
                <SafeImg src={biz.coverImage} variant="photo" className="pf-seller-tag-thumb" />
              ) : (
                <Store size={13} style={{ flexShrink: 0 }} />
              )}
              <span className="ellipsis">{biz.name}</span>
              <ChevronRight size={12} style={{ flexShrink: 0, opacity: 0.7 }} />
            </button>
          ))}
          {ownedProviderId && (
            <button
              type="button"
              className="pf-seller-tag pf-seller-tag--brand"
              onClick={() => nav(`/provider/${ownedProviderId}/manage`)}
            >
              <Briefcase size={13} style={{ flexShrink: 0 }} />
              <span className="ellipsis">{t("pub_ig_role_provider")}</span>
              <ChevronRight size={12} style={{ flexShrink: 0, opacity: 0.7 }} />
            </button>
          )}
        </div>
      )}
    </section>
  );
}
