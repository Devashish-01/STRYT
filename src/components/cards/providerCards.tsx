import { hasSellerFeature } from "@/lib/sellerFeatures";
import { useId, useState, type CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, BadgeCheck, Clock, Heart, MapPin, Phone } from "@/components/Icons";
import type { Provider } from "@/types";
import { Rating, SafeImg } from "../common";
import { useApp } from "@/store";
import { useI18n } from "@/lib/i18n";
import { evaluateProviderAvailability } from "@/utils/availability";
import { displayName as safeName } from "@/lib/publicName";
import { inr, distanceLabel } from "@/lib/format";
import { openProfile } from "@/lib/profileSheet";
import { haptics } from "@/lib/haptics";
import { CardBookmarkButton, CardExpandButton, CardExpandDrawer } from "./ExpandableCardParts";

/* ---------------- Provider card ---------------- */

export function ProviderCard({
  p,
  style,
  entranceClass = "fade-up",
  expandable = true,
  defaultExpanded = false,
}: {
  p: Provider;
  style?: CSSProperties;
  entranceClass?: string;
  expandable?: boolean;
  defaultExpanded?: boolean;
}) {
  const { t, tf } = useI18n();
  const nav = useNavigate();
  const { isBookmarked, toggleBookmark, isGuest } = useApp();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const drawerId = useId();
  const saved = isBookmarked("PROVIDER", p.id);
  const evalRes = evaluateProviderAvailability(p.availabilityNote, p.isAvailableNow, p.availableUntil);
  const categoryLine = [p.categoryName, p.subCategory].filter(Boolean).join(" · ");
  const canCall = p.showPhonePublicly !== false && Boolean(p.phone);

  return (
    <div
      className={`card card-interactive ${entranceClass}`}
      style={{ padding: 12, borderRadius: "var(--radius-lg)", ...style }}
      onClick={() => nav(`/provider/${p.id}`)}
    >
      <div className="row gap-12" style={{ alignItems: "flex-start" }}>
        <div style={{ position: "relative", flexShrink: 0 }}>
          <SafeImg
            src={p.avatar}
            alt={p.displayName}
            variant="avatar"
            className="avatar"
            style={{ width: 60, height: 60, cursor: "pointer", border: "2px solid var(--brand-100)" }}
            onClick={(e) => {
              e.stopPropagation();
              openProfile(p.id, "PROVIDER", { name: p.displayName, avatar: p.avatar });
            }}
          />
          <span
            style={{
              position: "absolute",
              bottom: 1,
              right: 1,
              width: 14,
              height: 14,
              borderRadius: "50%",
              background: evalRes.isOpenNow ? "var(--green-500)" : "var(--ink-400)",
              border: "2.5px solid #fff",
            }}
          />
        </div>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row between gap-8" style={{ alignItems: "flex-start" }}>
            <div className="row gap-6 center-v" style={{ minWidth: 0, paddingTop: 2 }}>
              <span className="bold ellipsis" style={{ fontSize: 15.5, letterSpacing: "-0.1px" }}>{safeName(p.displayName, "Local provider")}</span>
              {p.isVerified && <BadgeCheck size={15} color="var(--brand-600)" fill="var(--brand-100)" style={{ flexShrink: 0 }} />}
            </div>
            <div className="row gap-6 center-v" style={{ flexShrink: 0 }}>
              {!isGuest && (
                <CardBookmarkButton saved={saved} onToggle={() => toggleBookmark("PROVIDER", p.id)} />
              )}
              {expandable && (
                <CardExpandButton
                  expanded={expanded}
                  controlsId={drawerId}
                  onToggle={() => setExpanded((v) => !v)}
                />
              )}
            </div>
          </div>

          <div className="row gap-6 center-v" style={{ marginTop: 4, minWidth: 0 }}>
            <Rating value={p.ratingAvg} size={12} />
            {categoryLine && (
              <span className="tiny muted ellipsis" style={{ minWidth: 0 }}>
                · {categoryLine}
              </span>
            )}
          </div>

          <div className="row gap-8 tiny muted center-v" style={{ marginTop: 6 }}>
            <span className="row gap-4 center-v"><MapPin size={12} /> {distanceLabel(p.distanceKm, t)}</span>
            <span className="tabular-nums" style={{ color: "var(--green-700)", fontWeight: 700 }}>
              {tf("card_starting_from", { amount: inr(p.startingPrice) })}
            </span>
            <span
              className={`badge ${evalRes.isOpenNow ? "badge-green" : "badge-gray"}`}
              style={{ fontSize: 11, padding: "2px 7px", marginLeft: "auto" }}
            >
              {evalRes.isOpenNow ? "Available" : "Offline"}
            </span>
          </div>
        </div>
      </div>

      {expandable && (
        <CardExpandDrawer id={drawerId} expanded={expanded}>
          {(p.isVerified || p.jobsDone > 0 || p.responseTime) && (
            <div className="row wrap gap-6 center-v tiny muted">
              {p.isVerified && <span className="badge badge-purple" style={{ fontSize: 11, padding: "2px 7px" }}>{t("card_verified_badge")}</span>}
              {p.jobsDone > 0 && <span>{tf("card_jobs_done", { count: p.jobsDone })}</span>}
              {p.responseTime && (
                <span className="row gap-4 center-v"><Clock size={12} /> {p.responseTime}</span>
              )}
            </div>
          )}

          {p.bio && (
            <p className="tiny muted clamp-2" style={{ margin: 0, lineHeight: 1.45 }}>{p.bio}</p>
          )}

          {(p.skills?.length ?? 0) > 0 && (
            <div className="row wrap gap-6">
              {p.skills.slice(0, 4).map((skill) => (
                <span key={skill} className="badge badge-gray" style={{ fontSize: 11, padding: "2px 7px" }}>{skill}</span>
              ))}
            </div>
          )}

          <div className="row between center-v gap-8" style={{ paddingTop: 2 }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ flex: 1 }}
              onClick={() => nav(`/provider/${p.id}`)}
            >
              <span>{t("card_view_provider")}</span>
              <ArrowRight size={14} />
            </button>
            {canCall && (
              <a
                href={`tel:${p.phone}`}
                className="btn btn-outline btn-sm"
                onClick={(e) => e.stopPropagation()}
              >
                <Phone size={14} />
                <span>{t("call")}</span>
              </a>
            )}
          </div>
        </CardExpandDrawer>
      )}
    </div>
  );
}

export function ProviderCardSmall({ p, style, entranceClass = "fade-up" }: { p: Provider; style?: CSSProperties; entranceClass?: string }) {
  const { t } = useI18n();
  const nav = useNavigate();
  const { isBookmarked, toggleBookmark, isGuest } = useApp();
  const saved = isBookmarked("PROVIDER", p.id);
  const evalRes = evaluateProviderAvailability(p.availabilityNote, p.isAvailableNow, p.availableUntil);
  return (
    <div
      className={`card card-interactive ${entranceClass}`}
      style={{
        width: 154,
        flexShrink: 0,
        padding: 14,
        borderRadius: "var(--radius-lg)",
        position: "relative",
        ...style
      }}
      onClick={() => nav(`/provider/${p.id}`)}
    >
      {!isGuest && (
        <button
          className="icon-btn"
          style={{
            position: "absolute", top: 8, right: 8, width: 28, height: 28,
            background: saved ? "var(--red-50)" : "var(--ink-100)",
            border: saved ? "1px solid var(--red-100)" : "1px solid var(--ink-200)",
            boxShadow: "0 2px 6px rgba(0,0,0,0.08)",
          }}
          onClick={(e) => {
            e.stopPropagation();
            haptics.selection();
            toggleBookmark("PROVIDER", p.id);
          }}
          aria-label={t("card_save_aria")}
        >
          <Heart size={13} weight={saved ? "fill" : "regular"} color={saved ? "var(--red-500)" : "var(--ink-600)"} />
        </button>
      )}
      <div className="col center" style={{ textAlign: "center", gap: 6 }}>
        <div style={{ position: "relative" }}>
          <SafeImg src={p.avatar} alt={p.displayName} variant="avatar" className="avatar" style={{ width: 60, height: 60, borderRadius: "50%", border: "2px solid #fff", boxShadow: "0 2px 8px rgba(0,0,0,0.08)" }} />
          <span
            style={{
              position: "absolute",
              bottom: 1,
              right: 1,
              width: 13,
              height: 13,
              borderRadius: "50%",
              background: evalRes.isOpenNow ? "var(--green-500)" : "var(--ink-400)",
              border: "2px solid #fff",
            }}
          />
        </div>
        <div className="bold small ellipsis" style={{ maxWidth: "100%", fontSize: 13.5, color: "var(--ink-900)" }}>{safeName(p.displayName, "Local provider")}</div>
        <div className="tiny muted ellipsis" style={{ maxWidth: "100%", fontSize: 11 }}>{p.categoryName}</div>
        <Rating value={p.ratingAvg} size={11} />
        <div className="row gap-4 center-v" style={{ marginTop: 1 }}>
          {hasSellerFeature(p, "catalog") && <span className="tiny tabular-nums" style={{ color: "var(--green-700)", fontWeight: 700 }}>from {inr(p.startingPrice)}</span>}
          <span className={`badge ${evalRes.isOpenNow ? "badge-green" : "badge-gray"}`} style={{ fontSize: 11, padding: "2px 6px" }}>
            {evalRes.isOpenNow ? "Available" : "Offline"}
          </span>
        </div>
      </div>
    </div>
  );
}
