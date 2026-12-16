import { useEffect, useMemo, useRef } from "react";
import type { ComponentType } from "react";
import { useNavigate } from "react-router-dom";
import { Store, Briefcase, Mountains, Trophy, Binoculars, MapPin as MapPinIcon, ChevronRight } from "@/components/Icons";
import { useApp } from "@/store";
import { evaluateProviderAvailability } from "@/utils/availability";
import { displayName as safeName } from "@/lib/publicName";
import { distanceLabel, inr, pedestrianDistanceLabel } from "@/lib/format";
import { hasValidCoordinates, type PartitionedSearchResults, type SearchListingItem } from "@/lib/searchResults";
import { useI18n } from "@/lib/i18n";
import { AvatarPin, type RingTone } from "./AvatarPin";
import { pinColors } from "./mapIcons";
import type { Selected } from "./MapMarkers";
import type { Story, Business, Provider, RequestPost, Place, PlaceCategory } from "@/types";

const PLACE_CATEGORY_ICON: Record<PlaceCategory, ComponentType<{ size?: number | string; color?: string }>> = {
  MOUNTAIN: Mountains,
  TREK: Binoculars,
  SPORTS_VENUE: Trophy,
  TOURIST_SPOT: MapPinIcon,
  OTHER: Mountains,
};

interface Row {
  key: string;
  kind: "business" | "provider" | "request" | "story" | "place";
  id: string;
  title: string;
  sub: string;
  statusLabel?: string;
  isOpen?: boolean;
  actionLabel?: string;
  route?: string;
  distanceKm: number | null;
  hasCoords: boolean;
  bucket?: "local" | "farther" | "unknown";
  lat: number;
  lng: number;
  photo?: string | null;
  tone?: RingTone;
  fallback?: ComponentType<{ size?: number | string; color?: string }>;
  shape?: "circle" | "square";
  onOpen?: () => void;
}

export interface MapSearchCarouselContext {
  query: string;
  radiusLabel: string;
  isWorld: boolean;
  hasOrigin: boolean;
  partitioned: PartitionedSearchResults;
  onPanToNearestFarther?: () => void;
}

const SCROLL_SETTLE_MS = 150;

function kmBetween(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const CARD_KEY_PREFIX: Record<NonNullable<Selected>["kind"], string> = { business: "b", provider: "p", request: "r", place: "pl" };

export function MapCarousel({
  centerLat, centerLng, loading, failed, onRetry,
  businesses, providers, requests, stories, places,
  selected, onSelect, onEaseTo, onStoryClick,
  isListView, searchContext,
}: {
  centerLat: number;
  centerLng: number;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  businesses: Business[];
  providers: Provider[];
  requests: RequestPost[];
  stories: Story[];
  places: Place[];
  selected: Selected;
  onSelect: (s: Selected) => void;
  onEaseTo: (lat: number, lng: number) => void;
  onStoryClick: (stories: Story[], idx: number) => void;
  isListView?: boolean;
  searchContext?: MapSearchCarouselContext | null;
}) {
  const nav = useNavigate();
  const { viewedStories } = useApp();
  const { t, tf } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const settleTimerRef = useRef<number | null>(null);
  const lastSyncedKeyRef = useRef<string | null>(null);

  function selectRow(r: Row) {
    if (r.kind === "story") return;
    if (!r.hasCoords) {
      if (r.route) nav(r.route);
      return;
    }
    lastSyncedKeyRef.current = r.key;
    onSelect({ kind: r.kind, id: r.id });
    onEaseTo(r.lat, r.lng);
  }

  const rows = useMemo<Row[]>(() => {
    if (searchContext) {
      const toSearchRow = (item: SearchListingItem, bucket: "local" | "farther" | "unknown"): Row => {
        if (item.kind === "business") {
          const b = item.business;
          const isOpen = item.isOpenNow;
          const validCoords = hasValidCoordinates(b.lat, b.lng);
          return {
            key: `b:${b.id}`,
            kind: "business",
            id: b.id,
            title: b.name,
            sub: b.subCategory || b.categoryName || t("nav_business"),
            statusLabel: isOpen ? t("map_open") : t("map_closed"),
            isOpen,
            actionLabel: t("map_view_shop"),
            route: `/business/${b.id}`,
            distanceKm: item.distanceKm ?? null,
            hasCoords: validCoords,
            bucket,
            lat: validCoords ? b.lat : 0,
            lng: validCoords ? b.lng : 0,
            photo: b.coverImage,
            tone: isOpen ? "open" : "closed",
            fallback: Store,
            shape: "square",
          };
        }
        const p = item.provider;
        const isOpen = item.isOpenNow;
        const validCoords = hasValidCoordinates(p.lat, p.lng);
        return {
          key: `p:${p.id}`,
          kind: "provider",
          id: p.id,
          title: safeName(p.displayName, "Local provider"),
          sub: p.subCategory || p.categoryName || "Provider",
          statusLabel: isOpen ? t("map_available") : t("map_offline"),
          isOpen,
          actionLabel: t("map_view_profile"),
          route: `/provider/${p.id}`,
          distanceKm: item.distanceKm ?? null,
          hasCoords: validCoords,
          bucket,
          lat: validCoords ? p.lat : 0,
          lng: validCoords ? p.lng : 0,
          photo: p.avatar,
          tone: isOpen ? "available" : "unavailable",
          fallback: Briefcase,
        };
      };
      return [
        ...searchContext.partitioned.local.map((x) => toSearchRow(x, "local")),
        ...searchContext.partitioned.farther.map((x) => toSearchRow(x, "farther")),
        ...searchContext.partitioned.unknown.map((x) => toSearchRow(x, "unknown")),
      ];
    }

    const out: Row[] = [];
    if (businesses.length > 0) {
      for (const b of businesses) {
        if (!b.lat || !b.lng) continue;
        const dist = kmBetween(centerLat, centerLng, b.lat, b.lng);
        const isOpen = evaluateProviderAvailability(b.hours, b.isAvailableNow, b.availableUntil).isOpenNow;
        out.push({
          key: `b:${b.id}`,
          kind: "business",
          id: b.id,
          title: b.name,
          sub: b.subCategory || b.categoryName || "Local Shop",
          statusLabel: isOpen ? t("map_open") : t("map_closed"),
          isOpen,
          actionLabel: t("map_view_shop"),
          route: `/business/${b.id}`,
          distanceKm: dist,
          hasCoords: true,
          lat: b.lat,
          lng: b.lng,
          photo: b.coverImage,
          tone: isOpen ? "open" : "closed",
          fallback: Store,
          shape: "square",
        });
      }
    }
    if (providers.length > 0) {
      for (const p of providers) {
        if (!p.lat || !p.lng) continue;
        const dist = kmBetween(centerLat, centerLng, p.lat, p.lng);
        const isOpen = evaluateProviderAvailability(p.availabilityNote, p.isAvailableNow, p.availableUntil).isOpenNow;
        out.push({
          key: `p:${p.id}`,
          kind: "provider",
          id: p.id,
          title: safeName(p.displayName, "Local provider"),
          sub: p.subCategory || p.categoryName || "Provider",
          statusLabel: isOpen ? t("map_available") : t("map_offline"),
          isOpen,
          actionLabel: t("map_view_profile"),
          route: `/provider/${p.id}`,
          distanceKm: dist,
          hasCoords: true,
          lat: p.lat,
          lng: p.lng,
          photo: p.avatar,
          tone: isOpen ? "available" : "unavailable",
          fallback: Briefcase,
        });
      }
    }
    if (requests.length > 0) {
      for (const r of requests) {
        if (!r.lat || !r.lng) continue;
        const dist = kmBetween(centerLat, centerLng, r.lat, r.lng);
        out.push({
          key: `r:${r.id}`,
          kind: "request",
          id: r.id,
          title: r.title,
          sub: r.budgetMax ? inr(r.budgetMax) : r.categoryName || "Request",
          actionLabel: t("map_view_request"),
          route: `/request/${r.id}`,
          distanceKm: dist,
          hasCoords: true,
          lat: r.lat,
          lng: r.lng,
        });
      }
    }
    if (stories.length > 0) {
      for (let i = 0; i < stories.length; i++) {
        const s = stories[i];
        if (!s.lat || !s.lng) continue;
        const dist = kmBetween(centerLat, centerLng, s.lat, s.lng);
        const seen = viewedStories.includes(s.id);
        out.push({
          key: `s:${s.id}`,
          kind: "story",
          id: s.id,
          title: s.authorName || "Local story",
          sub: "Story",
          distanceKm: dist,
          hasCoords: true,
          lat: s.lat,
          lng: s.lng,
          photo: s.authorAvatar,
          tone: seen ? "story-seen" : "story-new",
          onOpen: () => onStoryClick(stories, i),
        });
      }
    }
    if (places.length > 0) {
      for (const pl of places) {
        if (!pl.lat || !pl.lng) continue;
        const dist = kmBetween(centerLat, centerLng, pl.lat, pl.lng);
        out.push({
          key: `pl:${pl.id}`,
          kind: "place",
          id: pl.id,
          title: pl.name,
          sub: pl.category.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase()),
          actionLabel: t("map_view_profile"),
          route: `/place/${pl.id}`,
          distanceKm: dist,
          hasCoords: true,
          lat: pl.lat,
          lng: pl.lng,
          photo: pl.coverImage,
          tone: "place",
          fallback: PLACE_CATEGORY_ICON[pl.category] ?? Mountains,
        });
      }
    }
    out.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
    return out;
  }, [searchContext, businesses, providers, requests, stories, places, centerLat, centerLng, viewedStories, onStoryClick, t]);

  function isColumnLayout(container: HTMLElement): boolean {
    return getComputedStyle(container).flexDirection.startsWith("column");
  }

  useEffect(() => {
    if (!selected) return;
    const key = `${CARD_KEY_PREFIX[selected.kind]}:${selected.id}`;
    if (key === lastSyncedKeyRef.current) return;
    const el = cardRefs.current.get(key);
    const container = containerRef.current;
    if (!el || !container) return;
    lastSyncedKeyRef.current = key;
    const column = isColumnLayout(container);
    el.scrollIntoView({
      behavior: "smooth",
      inline: column ? "nearest" : "start",
      block: column ? "start" : "nearest",
    });
  }, [selected]);

  useEffect(() => () => {
    if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
  }, []);

  function handleScroll() {
    if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
    settleTimerRef.current = window.setTimeout(() => {
      const container = containerRef.current;
      if (!container) return;
      const column = isColumnLayout(container);
      let nearest: Row | null = null;
      let nearestDist = Infinity;
      for (const r of rows) {
        const el = cardRefs.current.get(r.key);
        if (!el) continue;
        const dist = column
          ? Math.abs(el.offsetTop - container.scrollTop)
          : Math.abs(el.offsetLeft - container.scrollLeft);
        if (dist < nearestDist) { nearestDist = dist; nearest = r; }
      }
      if (nearest && nearest.key !== lastSyncedKeyRef.current) selectRow(nearest);
    }, SCROLL_SETTLE_MS);
  }

  if (rows.length === 0) {
    return (
      <div className={`map-carousel${isListView ? " is-list-view" : ""}`}>
        <div className="map-carousel__card map-carousel__card--empty map-glass-panel">
          <span style={{ fontSize: 22 }}>🗺️</span>
          <span className="tiny semi">
            {loading
              ? t("map_searching")
              : failed
                ? t("map_load_failed")
                : searchContext
                  ? tf("search_no_results", { query: searchContext.query })
                  : t("map_carousel_empty")}
          </span>
          {!loading && failed && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>{t("retry")}</button>
          )}
          {!loading && !failed && (
            <span className="tiny muted">{searchContext ? t("search_no_results_hint") : t("map_carousel_empty_hint")}</span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`map-carousel${isListView ? " is-list-view" : ""}`} ref={containerRef} onScroll={handleScroll}>
      {searchContext && searchContext.hasOrigin && !searchContext.isWorld && searchContext.partitioned.local.length === 0 && (
        <div className="map-carousel__card map-glass-panel" style={{ minWidth: 210, cursor: "default" }} role="status">
          <div className="col gap-4" style={{ alignItems: "flex-start", textAlign: "left" }}>
            <span className="tiny semi" style={{ color: "var(--ink-800)" }}>
              {tf("search_no_matches_within", { radius: searchContext.radiusLabel })}
            </span>
            {searchContext.partitioned.farther.length > 0 && (
              <span className="tiny muted">
                {tf("search_farther_away_count", { count: searchContext.partitioned.farther.length })}
              </span>
            )}
            {searchContext.onPanToNearestFarther && (
              <button
                type="button"
                className="btn btn-outline btn-xs"
                onClick={searchContext.onPanToNearestFarther}
              >
                {t("map_pan_to_nearest")}
              </button>
            )}
          </div>
        </div>
      )}
      {rows.map((r) => {
        const isSelected = !!selected && selected.kind === r.kind && selected.id === r.id;
        const showCta = (isSelected || isListView) && Boolean(r.route && r.actionLabel);
        return (
          <div
            key={r.key}
            className={`map-carousel__card map-glass-panel${isSelected ? " map-carousel__card--selected" : ""}`}
            ref={(el) => { if (el) cardRefs.current.set(r.key, el); else cardRefs.current.delete(r.key); }}
          >
            <button
              type="button"
              onClick={() => (r.kind === "story" ? r.onOpen?.() : selectRow(r))}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                width: "100%",
                minWidth: 0,
                background: "none",
                border: "none",
                padding: 0,
                cursor: "pointer",
                textAlign: "left",
              }}
            >
              <span className="map-carousel__row">
                {r.kind === "request" ? (
                  <span className="map-carousel__dot" style={{ background: pinColors.request }} />
                ) : (
                  <AvatarPin
                    photo={r.photo}
                    name={r.title}
                    tone={r.tone ?? "closed"}
                    fallback={r.fallback}
                    shape={r.shape}
                    size={46}
                  />
                )}
                <span className="map-carousel__info">
                  <span className="map-carousel__title">{r.title}</span>
                  <span className="map-carousel__sub ellipsis">
                    {[
                      r.statusLabel,
                      searchContext
                        ? (r.distanceKm != null
                            ? `${distanceLabel(r.distanceKm, t)}${r.bucket === "farther" ? ` · ${t("map_search_farther_badge")}` : ""}`
                            : distanceLabel(undefined, t))
                        : (r.distanceKm != null ? pedestrianDistanceLabel(r.distanceKm, t) : r.sub),
                    ].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </span>
            </button>

            {showCta && (
              <button
                type="button"
                className="btn btn-xs map-carousel__cta"
                onClick={(e) => {
                  e.stopPropagation();
                  if (r.route) nav(r.route);
                }}
              >
                <span>{r.actionLabel}</span>
                <ChevronRight size={12} />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
