import { hasSellerFeature } from "@/lib/sellerFeatures";
import { useId, useState, type CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, BadgeCheck, Clock, Flame, Heart, MapPin, Phone } from "@/components/Icons";
import type { Business } from "@/types";
import { Rating, SafeImg } from "../common";
import { useApp } from "@/store";
import { useI18n } from "@/lib/i18n";
import { evaluateProviderAvailability } from "@/utils/availability";
import { inr, distanceLabel } from "@/lib/format";
import { haptics } from "@/lib/haptics";
import { CardBookmarkButton, CardExpandButton, CardExpandDrawer } from "./ExpandableCardParts";

/* ---------------- Business cards ---------------- */

function buildDeliverySummary(
  b: Business,
  t: (key: string) => string,
  tf: (key: string, params: Record<string, string | number>) => string
): string[] {
  const parts: string[] = [];
  if (hasSellerFeature(b, "delivery", b.deliveryEnabled || b.fulfillmentCapabilities?.delivery)) {
    if (b.freeDeliveryAbove && b.freeDeliveryAbove > 0) {
      parts.push(tf("card_free_delivery_above", { amount: inr(b.freeDeliveryAbove) }));
    } else if (b.deliveryFee === 0) {
      parts.push(t("card_free_delivery"));
    } else if (b.deliveryFee && b.deliveryFee > 0) {
      parts.push(tf("card_delivery_fee", { amount: inr(b.deliveryFee) }));
    } else {
      parts.push(t("explore_filter_delivery"));
    }
    if (b.minOrderAmount && b.minOrderAmount > 0) {
      parts.push(tf("card_min_order", { amount: inr(b.minOrderAmount) }));
    }
  }
  if (hasSellerFeature(b, "catalog") && b.priceForTwo) {
    parts.push(`${inr(b.priceForTwo)} for two`);
  }
  return parts;
}

export function BusinessCardWide({
  b,
  style,
  entranceClass = "fade-up",
  expandable = true,
  defaultExpanded = false,
}: {
  b: Business;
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
  const saved = isBookmarked("BUSINESS", b.id);
  // Live open/closed from the owner's presence toggle + working hours — same
  // evaluator BusinessDetail uses, so the card can't show a stale "Open".
  const evalRes = evaluateProviderAvailability(b.hours, b.isAvailableNow, b.availableUntil);
  const categoryLine = b.subCategory || b.categoryName;
  const detailTerms = buildDeliverySummary(b, t, tf);
  const canCall = b.showPhonePublicly !== false && Boolean(b.phone);

  return (
    <div
      className={`card card-interactive ${entranceClass}`}
      style={{ padding: 12, borderRadius: "var(--radius-lg)", ...style }}
      onClick={() => nav(`/business/${b.id}`)}
    >
      <div className="row gap-12" style={{ alignItems: "flex-start" }}>
        <SafeImg
          src={b.coverImage}
          alt={b.name}
          className="thumb"
          style={{ width: 64, height: 64, flexShrink: 0, borderRadius: "var(--radius)", objectFit: "cover" }}
        />
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row between gap-8" style={{ alignItems: "flex-start" }}>
            <div className="row gap-6 center-v" style={{ minWidth: 0, paddingTop: 2 }}>
              <span className="bold ellipsis" style={{ fontSize: 15.5, letterSpacing: "-0.1px" }}>{b.name}</span>
              {b.isVerified && <BadgeCheck size={15} color="var(--brand-600)" fill="var(--brand-100)" style={{ flexShrink: 0 }} />}
            </div>
            <div className="row gap-6 center-v" style={{ flexShrink: 0 }}>
              {!isGuest && (
                <CardBookmarkButton saved={saved} onToggle={() => toggleBookmark("BUSINESS", b.id)} />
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
            <Rating value={b.ratingAvg} size={12} />
            {categoryLine && (
              <span className="tiny muted ellipsis" style={{ minWidth: 0 }}>
                · {categoryLine}
              </span>
            )}
            {b.offerText && (
              <span className="card-offer-dot" title={b.offerText} aria-label={b.offerText}>
                <Flame size={12} color="var(--amber-600)" />
              </span>
            )}
            {b.isBoosted && (
              <span className="badge badge-amber" style={{ fontSize: 10.5, padding: "1px 6px", flexShrink: 0, marginLeft: "auto" }}>
                {t("card_promoted_badge")}
              </span>
            )}
          </div>

          <div className="row gap-8 tiny muted center-v" style={{ marginTop: 6 }}>
            <span className="row gap-4 center-v"><MapPin size={12} /> {distanceLabel(b.distanceKm, t)}</span>
            {hasSellerFeature(b, "delivery", Boolean(b.deliveryTime)) && b.deliveryTime && <span className="row gap-4 center-v"><Clock size={12} /> {b.deliveryTime}</span>}
            <span className={`badge ${evalRes.isOpenNow ? "badge-green" : "badge-gray"}`} style={{ fontSize: 11, padding: "2px 7px", marginLeft: "auto" }}>
              {evalRes.isOpenNow ? "Open" : "Closed"}
            </span>
          </div>
        </div>
      </div>

      {expandable && (
        <CardExpandDrawer id={drawerId} expanded={expanded}>
          {b.offerText && (
            <div className="card-offer-banner">
              <Flame size={14} color="var(--amber-700)" style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{b.offerText}</span>
            </div>
          )}

          {(b.isNew && b.ratingAvg > 0 || b.isVerified || b.isBoosted) && (
            <div className="row wrap gap-6">
              {b.isNew && b.ratingAvg > 0 && <span className="badge badge-new" style={{ fontSize: 11, padding: "2px 7px" }}>{t("card_new_badge")}</span>}
              {b.isVerified && <span className="badge badge-purple" style={{ fontSize: 11, padding: "2px 7px" }}>{t("card_verified_badge")}</span>}
              {b.isBoosted && <span className="badge badge-amber" style={{ fontSize: 11, padding: "2px 7px" }}>{t("card_promoted_badge")}</span>}
            </div>
          )}

          {detailTerms.length > 0 && (
            <div className="tiny muted tabular-nums">{detailTerms.join(" · ")}</div>
          )}

          {b.addressLine1 && (
            <div className="row gap-6 tiny muted" style={{ alignItems: "flex-start" }}>
              <MapPin size={12} style={{ flexShrink: 0, marginTop: 2 }} />
              <span>{b.addressLine1}{b.city ? `, ${b.city}` : ""}</span>
            </div>
          )}

          {b.description && (
            <p className="tiny muted clamp-2" style={{ margin: 0, lineHeight: 1.45 }}>{b.description}</p>
          )}

          <div className="row between center-v gap-8" style={{ paddingTop: 2 }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ flex: 1 }}
              onClick={() => nav(`/business/${b.id}`)}
            >
              <span>{t("card_view_business")}</span>
              <ArrowRight size={14} />
            </button>
            {canCall && (
              <a
                href={`tel:${b.phone}`}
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

export function BusinessCardSmall({ b, style, entranceClass = "fade-up" }: { b: Business; style?: CSSProperties; entranceClass?: string }) {
  const { t } = useI18n();
  const nav = useNavigate();
  const { isBookmarked, toggleBookmark, isGuest } = useApp();
  const saved = isBookmarked("BUSINESS", b.id);
  const evalRes = evaluateProviderAvailability(b.hours, b.isAvailableNow, b.availableUntil);
  return (
    <div
      className={`card-interactive ${entranceClass}`}
      style={{ width: 160, flexShrink: 0, ...style }}
      onClick={() => nav(`/business/${b.id}`)}
    >
      <div style={{ position: "relative" }}>
        <SafeImg src={b.coverImage} alt={b.name} className="thumb" style={{ width: "100%", aspectRatio: "16/11", borderRadius: "var(--radius)", objectFit: "cover" }} />
        {b.offerText && (
          <div
            style={{
              position: "absolute",
              left: 8,
              bottom: 8,
              right: 8,
              color: "#fff",
              fontWeight: 800,
              fontSize: 12,
              textShadow: "0 1px 4px rgba(0,0,0,0.6)",
            }}
            className="ellipsis"
          >
            {b.offerText}
          </div>
        )}
        {!isGuest && (
          <button
            className="icon-btn"
            style={{ position: "absolute", top: 8, right: 8, width: 30, height: 30, background: "rgba(255,255,255,0.92)" }}
            onClick={(e) => {
              e.stopPropagation();
              haptics.selection();
              toggleBookmark("BUSINESS", b.id);
            }}
            aria-label={t("card_save_aria")}
          >
            <Heart size={14} weight={saved ? "fill" : "regular"} color={saved ? "var(--red-500)" : "var(--ink-600)"} />
          </button>
        )}
        {(b.isNew || b.isBoosted) && (
          <div className="card-badge-stack" style={{ top: 8, left: 8, gap: "var(--space-xxs)" }}>
            {b.isNew && <span className="badge badge-new" style={{ fontSize: 11, padding: "2px 6px" }}>NEW</span>}
            {b.isBoosted && <span className="badge badge-amber" style={{ fontSize: 11, padding: "2px 6px" }}>{t("card_promoted_badge")}</span>}
          </div>
        )}
      </div>
      <div style={{ marginTop: 7 }}>
        <div className="row between gap-6">
          <span className="bold ellipsis small" style={{ color: "var(--ink-900)" }}>{b.name}</span>
        </div>
        <div className="row gap-6" style={{ marginTop: 3 }}>
          <Rating value={b.ratingAvg} size={11} />
          <span className="tiny muted ellipsis">{distanceLabel(b.distanceKm, t)}</span>
        </div>
        <span className={`badge ${evalRes.isOpenNow ? "badge-green" : "badge-gray"}`} style={{ fontSize: 11, padding: "2px 6px" }}>
          {evalRes.isOpenNow ? "Open" : "Closed"}
        </span>
      </div>
    </div>
  );
}
