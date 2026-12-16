import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  BadgeCheck,
  Briefcase,
  ChevronRight,
  Globe,
  Loader,
  Lock,
  Mail,
  MapPin,
  MessageSquareText,
  Pencil,
  Phone,
  Plus,
  Share2,
  Sparkles,
  Star,
  Store,
  UserCheck,
  UserCircle,
  UserPlus,
} from "@/components/Icons";
import AvatarRing from "@/components/AvatarRing";
import { SafeImg } from "@/components/common";
import { useApp } from "@/store";
import { useI18n } from "@/lib/i18n";
import { locationService } from "@/services";
import { aliasName } from "@/lib/publicName";
import { openExternal } from "@/lib/openExternal";
import type { ProfileImprovementItem } from "@/lib/publicProfileHelpers";
import type { PublicUser } from "@/types";

export type LocationGrantStatus =
  | "NONE"
  | "PENDING"
  | "APPROVED"
  | "DENIED"
  | "LOADING"
  | "SELF"
  | "REVOKED";

interface PublicProfileHeaderProps {
  profile: PublicUser;
  isSelf: boolean;
  customerHidden: boolean;
  postsCount: number;
  followersCount: number;
  hasActiveStory: boolean;
  following: boolean;
  followRequested?: boolean;
  followBusy?: boolean;
  blocked?: boolean;
  chatting: boolean;
  locStatus: LocationGrantStatus;
  setLocStatus: (status: LocationGrantStatus) => void;
  improvements: ProfileImprovementItem[];
  onToggleFollow: () => void;
  onStartChat: () => void;
  onOpenShare: () => void;
  onTapAvatar: () => void;
  onTapAddStory: () => void;
  onTapPostsStat: () => void;
  onTapBadgesStat: () => void;
  isDesktop?: boolean;
}

export default function PublicProfileHeader({
  profile: u,
  isSelf,
  customerHidden,
  postsCount,
  followersCount,
  hasActiveStory,
  following,
  followRequested = false,
  followBusy = false,
  blocked = false,
  chatting,
  locStatus,
  setLocStatus,
  improvements,
  onToggleFollow,
  onStartChat,
  onOpenShare,
  onTapAvatar,
  onTapAddStory,
  onTapPostsStat,
  onTapBadgesStat,
  isDesktop = false,
}: PublicProfileHeaderProps) {
  const nav = useNavigate();
  const { showToast } = useApp();
  const { t, tf } = useI18n();
  const avatarSize = isDesktop ? 92 : 78;
  const displayTitle = aliasName(u);
  const canSeeCity = isSelf || locStatus === "APPROVED" || (Boolean(u.area) && u.showCityPublicly !== false);
  const bandLabel =
    u.distanceBand === "under 1 km" ? t("distance_band_under_1")
    : u.distanceBand === "1 to 3 km" ? t("distance_band_1_3")
    : u.distanceBand === "3 to 5 km" ? t("distance_band_3_5")
    : u.distanceBand === "5 to 10 km" ? t("distance_band_5_10")
    : u.distanceBand === "10+ km" ? t("distance_band_10_plus")
    : null;
  const distanceText =
    !isSelf
      ? bandLabel ?? (u.distanceKm !== undefined ? tf("km_away_suffix", { km: u.distanceKm.toFixed(1) }) : null)
      : null;

  const stats = [
    { label: t("prof_ig_posts"), value: postsCount, onClick: onTapPostsStat, disabled: false },
    {
      label: t("prof_ig_followers"),
      value: followersCount,
      onClick: () => { if (isSelf) nav("/followers"); },
      disabled: !isSelf,
    },
    { label: t("helped_label"), value: u.helpedCount, onClick: onTapBadgesStat, disabled: false },
  ];

  return (
    <section className={isDesktop ? "card pf-ig-head pf-ig-head--desktop" : "pf-ig-head"}>
      {/* Row 1: Avatar Ring + 3 Inline Stats */}
      <div className="pf-ig-row">
        <div className="pf-ig-avatar-wrap">
          <AvatarRing
            size={avatarSize}
            ringPadding={3}
            onClick={onTapAvatar}
            ariaLabel={hasActiveStory ? t("prof_ig_view_story") : displayTitle}
            style={
              hasActiveStory
                ? { boxShadow: "var(--shadow-sm)" }
                : { background: "var(--ink-200)", boxShadow: "none" }
            }
          >
            <SafeImg
              src={u.avatar}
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
          {isSelf && !hasActiveStory && (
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
            <button
              key={stat.label}
              type="button"
              className="pf-ig-stat"
              style={stat.disabled ? { cursor: "default" } : undefined}
              onClick={stat.onClick}
            >
              <span className="pf-ig-stat-num tabular-nums">{stat.value}</span>
              <span className="pf-ig-stat-label ellipsis">{stat.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Row 2: Identity, Verifications, Meta, Contacts & Location Consent */}
      <div className="pf-ig-bio">
        <div className="row wrap gap-6 center-v">
          <h1 className="pf-ig-name">{displayTitle}</h1>
          {u.verifications.length > 0 && (
            <BadgeCheck size={17} weight="fill" color="var(--brand-600)" />
          )}
          {u.alias && u.showNamePublicly && (
            <span className="tiny muted" style={{ fontWeight: 600 }}>@{u.alias}</span>
          )}
          {isSelf && (
            <button
              type="button"
              className="pf-ig-privacy-pill"
              onClick={() => nav("/settings/privacy")}
            >
              {u.showNamePublicly ? <Globe size={11} /> : <Lock size={11} />}
              <span>{u.showNamePublicly ? t("prof_ig_name_public") : t("prof_ig_name_private")}</span>
            </button>
          )}
        </div>

        <div className="pf-ig-meta row wrap gap-8 center-v">
          <span className="row gap-4 center-v">
            <MapPin size={13} color="var(--brand-600)" />
            <span>
              {canSeeCity
                ? `${u.area || t("neighborhood_member_fallback")}${(isSelf || locStatus === "APPROVED" || Boolean(bandLabel)) && distanceText ? ` · ${distanceText}` : ""}`
                : t("location_shared_on_request")}
            </span>
          </span>

          {(isSelf || u.showRatingPublicly !== false) && (
            <span className="row gap-4 center-v tabular-nums">
              <Star size={12} weight="fill" color="var(--amber-500)" />
              <span>
                {u.ratingCount > 0 ? `${u.ratingAvg.toFixed(1)} (${u.ratingCount})` : t("new_word")}
              </span>
            </span>
          )}

          {u.vouchCount > 0 && (
            <span className="badge badge-purple" style={{ fontSize: 10.5, padding: "2px 8px" }}>
              {u.vouchCount} {t("vouches_label")}
            </span>
          )}

          <span className="tiny muted">{tf("member_since", { date: u.memberSince })}</span>
        </div>

        {/* Public contact links + exact location consent pill */}
        {!blocked && ((u.whatsapp) ||
          (u.email && (isSelf || u.showEmailPublicly === true)) ||
          !isSelf) && (
            <div className="row wrap gap-6" style={{ marginTop: 4 }}>
              {u.whatsapp && (
                <a href={`https://wa.me/${u.whatsapp.replace(/\D/g, "")}`} className="pf-loc-pill" target="_blank" rel="noopener noreferrer">
                  <Phone size={12} color="var(--brand-600)" />
                  <span>WhatsApp</span>
                </a>
              )}
              {u.email && (isSelf || u.showEmailPublicly === true) && (
                <a href={`mailto:${u.email}`} className="pf-loc-pill">
                  <Mail size={12} color="var(--brand-600)" />
                  <span>{u.email}</span>
                </a>
              )}
              {!isSelf && (
                <LocationShareControl targetId={u.id} status={locStatus} setStatus={setLocStatus} />
              )}
            </div>
          )}

        {isSelf && customerHidden && (
          <button
            type="button"
            className="pf-ig-hidden-banner"
            onClick={() => nav("/settings/privacy")}
          >
            <Lock size={13} />
            <span>{t("prof_ig_profile_hidden")}</span>
            <ChevronRight size={14} style={{ marginLeft: "auto" }} />
          </button>
        )}

        {/* Self-preview improvement checklist so user can make their public profile better */}
        {isSelf && improvements.length > 0 && (
          <div className="pf-improve-card">
            <div className="row gap-6 center-v">
              <Sparkles size={14} color="var(--brand-700)" />
              <span className="semi tiny" style={{ color: "var(--brand-900)" }}>
                {t("pub_ig_improve_title")}
              </span>
            </div>
            <div className="row wrap gap-6" style={{ marginTop: 6 }}>
              {improvements.map((tip) => (
                <button
                  key={tip.id}
                  type="button"
                  className="pf-improve-chip"
                  onClick={() => nav(tip.to)}
                >
                  <Pencil size={11} />
                  <span>{t(tip.ctaKey)}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Row 3: Action Buttons */}
      <div className="pf-ig-actions">
        {isSelf ? (
          <>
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
              aria-label={t("pub_ig_back_personal")}
              title={t("pub_ig_back_personal")}
              onClick={() => nav("/profile")}
            >
              <UserCircle size={17} />
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className={following || followRequested ? "btn btn-sm pf-ig-action-btn row center gap-6" : "btn btn-primary btn-sm pf-ig-action-primary row center gap-6"}
              disabled={followBusy || blocked}
              onClick={onToggleFollow}
            >
              {following ? (
                <>
                  <UserCheck size={15} />
                  <span>{t("following")}</span>
                </>
              ) : followRequested ? (
                <span>{t("personal_follow_pending")}</span>
              ) : (
                <>
                  <UserPlus size={15} />
                  <span>{t("personal_follow_action")}</span>
                </>
              )}
            </button>
            <button
              type="button"
              className="btn btn-sm pf-ig-action-btn row center gap-6"
              disabled={chatting || blocked}
              onClick={onStartChat}
            >
              <MessageSquareText size={15} />
              <span>{t("message")}</span>
            </button>
            <button
              type="button"
              className="btn btn-sm pf-ig-action-icon"
              aria-label={t("share_profile_label")}
              title={t("share_profile_label")}
              onClick={onOpenShare}
            >
              <Share2 size={16} />
            </button>
          </>
        )}
      </div>

      {/* Compact Clickable Store / Provider Account Tags */}
      {(u.ownedProvider || u.ownedBusiness) && (
        <div className="pf-seller-tags">
          {u.ownedBusiness && (
            <button
              type="button"
              className="pf-seller-tag pf-seller-tag--amber"
              onClick={() => nav(`/business/${u.ownedBusiness?.id}`)}
            >
              {u.ownedBusiness.coverImage ? (
                <SafeImg
                  src={u.ownedBusiness.coverImage}
                  variant="photo"
                  className="pf-seller-tag-thumb"
                />
              ) : (
                <Store size={13} style={{ flexShrink: 0 }} />
              )}
              <span className="ellipsis">{u.ownedBusiness.name}</span>
              {u.ownedBusiness.isVerified && (
                <BadgeCheck size={12} color="var(--green-600)" style={{ flexShrink: 0 }} />
              )}
              <ChevronRight size={12} style={{ flexShrink: 0, opacity: 0.7 }} />
            </button>
          )}

          {u.ownedProvider && (
            <button
              type="button"
              className="pf-seller-tag pf-seller-tag--brand"
              onClick={() => nav(`/provider/${u.ownedProvider?.id}`)}
            >
              {u.ownedProvider.avatar ? (
                <SafeImg
                  src={u.ownedProvider.avatar}
                  variant="avatar"
                  className="pf-seller-tag-thumb"
                />
              ) : (
                <Briefcase size={13} style={{ flexShrink: 0 }} />
              )}
              <span className="ellipsis">{u.ownedProvider.displayName}</span>
              {u.ownedProvider.isVerified && (
                <BadgeCheck size={12} color="var(--green-600)" style={{ flexShrink: 0 }} />
              )}
              <ChevronRight size={12} style={{ flexShrink: 0, opacity: 0.7 }} />
            </button>
          )}
        </div>
      )}
    </section>
  );
}

function LocationShareControl({
  targetId,
  status,
  setStatus,
}: {
  targetId: string;
  status: LocationGrantStatus;
  setStatus: (s: LocationGrantStatus) => void;
}) {
  const { showToast } = useApp();
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);

  async function ask() {
    setBusy(true);
    try {
      await locationService.request(targetId);
      setStatus("PENDING");
      showToast(t("location_request_sent"));
    } catch {
      showToast(t("location_request_failed"));
    } finally {
      setBusy(false);
    }
  }

  async function reveal() {
    setBusy(true);
    try {
      const loc = await locationService.getSharedLocation(targetId);
      if (loc) {
        openExternal(`https://www.google.com/maps?q=${loc.lat},${loc.lng}`);
      } else {
        showToast(t("location_no_longer_shared"));
        setStatus("NONE");
      }
    } catch {
      showToast(t("location_load_failed"));
    } finally {
      setBusy(false);
    }
  }

  if (status === "LOADING" || status === "SELF") return null;

  if (status === "APPROVED") {
    return (
      <button type="button" onClick={reveal} disabled={busy} className="pf-loc-pill pf-loc-pill--active">
        {busy ? <Loader size={12} className="spin" /> : <MapPin size={12} />}
        <span>{t("view_exact_location")}</span>
      </button>
    );
  }

  if (status === "PENDING") {
    return (
      <span className="pf-loc-pill">
        <Loader size={12} />
        <span>{t("location_request_pending")}</span>
      </span>
    );
  }

  return (
    <button type="button" onClick={ask} disabled={busy} className="pf-loc-pill">
      {busy ? <Loader size={12} className="spin" /> : <MapPin size={12} color="var(--brand-600)" />}
      <span>{t("request_exact_location")}</span>
    </button>
  );
}
