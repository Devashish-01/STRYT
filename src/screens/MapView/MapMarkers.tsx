import { useMemo, type ComponentType } from "react";
import { useNavigate } from "react-router-dom";
import { Marker, Popup } from "react-map-gl/maplibre";
import {
  Binoculars,
  Briefcase,
  ChevronRight,
  MapPin as MapPinIcon,
  Mountains,
  Store,
  Trophy,
  X,
} from "@/components/Icons";
import { useApp } from "@/store";
import { evaluateProviderAvailability } from "@/utils/availability";
import type { Story, Business, Provider, Place, PlaceCategory, RequestPost } from "@/types";
import type { Layer } from "./mapIcons";
import { pinColors, requestIconHtml } from "./mapIcons";
import { AvatarPin, MIN_TAP_PX, type RingTone } from "./AvatarPin";
import { clusterMapMarkers, deconflictMarkerPositions } from "./mapSearchHelpers";
import { displayName as safeName } from "@/lib/publicName";
import { distanceLabel } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

export type Selected =
  | { kind: "business"; id: string }
  | { kind: "provider"; id: string }
  | { kind: "request"; id: string }
  | { kind: "place"; id: string }
  | null;

const PLACE_CATEGORY_ICON: Record<PlaceCategory, ComponentType<{ size?: number | string; color?: string }>> = {
  MOUNTAIN: Mountains,
  TREK: Binoculars,
  SPORTS_VENUE: Trophy,
  TOURIST_SPOT: MapPinIcon,
  OTHER: Mountains,
};

/** AvatarPin wired into a map <Marker> — center-anchored so circles sit directly on their coordinates. */
function AvatarMarker({ lng, lat, label, onClick, badge, selected, size, ...avatar }: {
  lng: number; lat: number; label: string; onClick: () => void;
  photo?: string | null; name?: string | null; tone: RingTone;
  fallback?: ComponentType<{ size?: number | string; color?: string }>;
  badge?: string | null;
  selected?: boolean;
  size?: number;
}) {
  return (
    <Marker longitude={lng} latitude={lat} anchor="center" style={{ zIndex: selected ? 18 : 1 }} onClick={onClick}>
      <span role="button" aria-label={label} aria-pressed={selected} style={{ display: "block" }}>
        <AvatarPin {...avatar} size={size} badge={badge} selected={selected} />
      </span>
    </Marker>
  );
}

/** The plain teardrop pin — kept for requests only. */
function PinMarker({ lng, lat, html, label, onClick }: {
  lng: number; lat: number; html: string; label: string; onClick: () => void;
}) {
  return (
    <Marker longitude={lng} latitude={lat} anchor="bottom" style={{ zIndex: 2 }} onClick={onClick}>
      <span style={{ cursor: "pointer", display: "block", position: "relative" }} role="button" aria-label={label}>
        <span style={{ display: "block" }} dangerouslySetInnerHTML={{ __html: html }} />
        <span
          aria-hidden
          style={{
            position: "absolute", left: "50%", top: "50%",
            transform: "translate(-50%, -50%)",
            width: MIN_TAP_PX, height: MIN_TAP_PX,
          }}
        />
      </span>
    </Marker>
  );
}

export function MapMarkers({
  layers,
  zoom = 13,
  filteredBusinesses,
  filteredProviders,
  nearbyRequests,
  mapStories,
  filteredPlaces,
  onStoryClick,
  onZoomToCluster,
  selected,
  onSelect,
}: {
  layers: Record<Layer, boolean>;
  zoom?: number;
  filteredBusinesses: Business[];
  filteredProviders: Provider[];
  nearbyRequests: RequestPost[];
  mapStories: Story[];
  filteredPlaces: Place[];
  onStoryClick: (stories: Story[], idx: number) => void;
  onZoomToCluster?: (lat: number, lng: number, targetZoom: number) => void;
  selected: Selected;
  onSelect: (s: Selected) => void;
}) {
  const nav = useNavigate();
  const { viewedStories } = useApp();
  const { t, tf } = useI18n();

  const selectedBusiness = selected?.kind === "business" ? filteredBusinesses.find((b) => b.id === selected.id) : undefined;
  const selectedProvider = selected?.kind === "provider" ? filteredProviders.find((p) => p.id === selected.id) : undefined;
  const selectedRequest  = selected?.kind === "request"  ? nearbyRequests.find((r) => r.id === selected.id)     : undefined;
  const selectedPlace    = selected?.kind === "place"    ? filteredPlaces.find((pl) => pl.id === selected.id)    : undefined;
  const selectedPoint    = selectedBusiness ?? selectedProvider ?? selectedRequest ?? selectedPlace;

  // Separate overlapping coordinates cleanly at street zoom, and cluster crowded neighborhoods when zoomed out.
  const clusterInputs = useMemo(() => {
    const out: Array<
      | { kind: "business"; id: string; lat: number; lng: number; item: Business }
      | { kind: "provider"; id: string; lat: number; lng: number; item: Provider }
    > = [];
    if (layers.business) {
      for (const b of filteredBusinesses) {
        if (Number.isFinite(b.lat) && Number.isFinite(b.lng) && !(b.lat === 0 && b.lng === 0)) {
          out.push({ kind: "business", id: b.id, lat: b.lat, lng: b.lng, item: b });
        }
      }
    }
    if (layers.provider) {
      for (const p of filteredProviders) {
        if (Number.isFinite(p.lat) && Number.isFinite(p.lng) && !(p.lat === 0 && p.lng === 0)) {
          out.push({ kind: "provider", id: p.id, lat: p.lat, lng: p.lng, item: p });
        }
      }
    }
    return out;
  }, [layers.business, layers.provider, filteredBusinesses, filteredProviders]);

  const selectedKey = selected && (selected.kind === "business" || selected.kind === "provider")
    ? `${selected.kind}:${selected.id}`
    : null;

  const { clusters, singles } = useMemo(
    () => clusterMapMarkers(clusterInputs, zoom, { selectedKey }),
    [clusterInputs, zoom, selectedKey],
  );

  const pinCoords = useMemo(() => deconflictMarkerPositions(singles), [singles]);

  const popupCoords = useMemo(() => {
    if (!selectedPoint || !selected) return null;
    if (selected.kind === "business" || selected.kind === "provider") {
      return pinCoords.get(`${selected.kind}:${selected.id}`) ?? { lat: selectedPoint.lat as number, lng: selectedPoint.lng as number };
    }
    return { lat: selectedPoint.lat as number, lng: selectedPoint.lng as number };
  }, [selectedPoint, selected, pinCoords]);

  const showDetailBadgeOnUnselected = zoom >= 16;

  // Resolve compact callout summary (Option A: slim pin label above marker at zIndex 25; rich details + View profile live in the bottom card)
  const calloutMeta = useMemo(() => {
    if (selectedBusiness) {
      const open = evaluateProviderAvailability(selectedBusiness.hours, selectedBusiness.isAvailableNow, selectedBusiness.availableUntil).isOpenNow;
      return {
        title: selectedBusiness.name,
        dotColor: open ? "var(--green-500)" : "var(--ink-400)",
        sub: [
          open ? t("map_open") : t("map_closed"),
          selectedBusiness.distanceKm != null ? distanceLabel(selectedBusiness.distanceKm, t) : "",
        ].filter(Boolean).join(" · "),
        route: `/business/${selectedBusiness.id}`,
      };
    }
    if (selectedProvider) {
      const open = evaluateProviderAvailability(selectedProvider.availabilityNote, selectedProvider.isAvailableNow, selectedProvider.availableUntil).isOpenNow;
      return {
        title: safeName(selectedProvider.displayName, "Local provider"),
        dotColor: open ? "var(--green-500)" : "var(--ink-400)",
        sub: [
          open ? t("map_available") : t("map_offline"),
          selectedProvider.distanceKm != null ? distanceLabel(selectedProvider.distanceKm, t) : "",
        ].filter(Boolean).join(" · "),
        route: `/provider/${selectedProvider.id}`,
      };
    }
    if (selectedRequest) {
      return {
        title: selectedRequest.title,
        dotColor: pinColors.request,
        sub: selectedRequest.categoryName,
        route: `/request/${selectedRequest.id}`,
      };
    }
    if (selectedPlace) {
      return {
        title: selectedPlace.name,
        dotColor: "var(--amber-700)",
        sub: selectedPlace.category.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase()),
        route: `/place/${selectedPlace.id}`,
      };
    }
    return null;
  }, [selectedBusiness, selectedProvider, selectedRequest, selectedPlace, t]);

  return (
    <>
      {/* Zoom-aware clusters */}
      {clusters.map((cluster) => (
        <Marker key={cluster.id} longitude={cluster.lng} latitude={cluster.lat} anchor="center" style={{ zIndex: 5 }}>
          <button
            type="button"
            className="map-cluster-pin"
            aria-label={tf("map_cluster_zoom_hint", { count: cluster.count })}
            onClick={(e) => {
              e.stopPropagation();
              onZoomToCluster?.(cluster.lat, cluster.lng, cluster.targetZoom);
            }}
          >
            {cluster.count}
          </button>
        </Marker>
      ))}

      {/* Unclustered single Businesses & Providers */}
      {singles.map((entry) => {
        if (entry.kind === "business") {
          const b = entry.item;
          const isBizOpen = evaluateProviderAvailability(b.hours, b.isAvailableNow, b.availableUntil).isOpenNow;
          const pos = pinCoords.get(`business:${b.id}`);
          const isSelected = selected?.kind === "business" && selected.id === b.id;
          const badgeText = isBizOpen && (isSelected || showDetailBadgeOnUnselected) ? "🟢 Open" : null;
          return (
            <AvatarMarker
              key={`b:${b.id}`}
              lng={pos?.lng ?? b.lng}
              lat={pos?.lat ?? b.lat}
              photo={b.coverImage}
              name={b.name}
              tone={isBizOpen ? "open" : "closed"}
              fallback={Store}
              label={b.name}
              size={isSelected ? 46 : 38}
              badge={badgeText}
              selected={isSelected}
              onClick={() => onSelect({ kind: "business", id: b.id })}
            />
          );
        }

        const p = entry.item;
        const isOpen = evaluateProviderAvailability(p.availabilityNote, p.isAvailableNow, p.availableUntil).isOpenNow;
        const pos = pinCoords.get(`provider:${p.id}`);
        const isSelected = selected?.kind === "provider" && selected.id === p.id;
        const badgeText = isOpen && (isSelected || showDetailBadgeOnUnselected) ? "⚡ Free" : null;
        return (
          <AvatarMarker
            key={`p:${p.id}`}
            lng={pos?.lng ?? p.lng}
            lat={pos?.lat ?? p.lat}
            photo={p.avatar}
            name={safeName(p.displayName, "Local provider")}
            tone={isOpen ? "available" : "unavailable"}
            fallback={Briefcase}
            label={safeName(p.displayName, "Local provider")}
            size={isSelected ? 46 : 38}
            badge={badgeText}
            selected={isSelected}
            onClick={() => onSelect({ kind: "provider", id: p.id })}
          />
        );
      })}

      {/* Requests */}
      {layers.request && nearbyRequests.map((r) => (
        <PinMarker
          key={r.id}
          lng={r.lng as number}
          lat={r.lat as number}
          html={requestIconHtml}
          label={r.title}
          onClick={() => onSelect({ kind: "request", id: r.id })}
        />
      ))}

      {/* Places */}
      {layers.place && filteredPlaces.map((pl) => (
        <AvatarMarker
          key={pl.id}
          lng={pl.lng as number}
          lat={pl.lat as number}
          photo={pl.coverImage}
          name={pl.name}
          tone="place"
          size={36}
          fallback={PLACE_CATEGORY_ICON[pl.category] ?? Mountains}
          label={pl.name}
          onClick={() => onSelect({ kind: "place", id: pl.id })}
        />
      ))}

      {/* Stories */}
      {layers.story && mapStories.map((s, i) => {
        const seen = viewedStories.includes(s.id);
        return (
          <Marker key={s.id} longitude={s.lng!} latitude={s.lat!} anchor="center" style={{ zIndex: 2 }} onClick={() => onStoryClick(mapStories, i)}>
            <AvatarPin photo={s.authorAvatar} name={s.authorName} size={36} tone={seen ? "story-seen" : "story-new"} />
          </Marker>
        );
      })}

      {/* Compact non-blocking pin callout (zIndex: 25 sits guaranteed above all map markers) */}
      {selectedPoint && popupCoords && calloutMeta && (
        <Popup
          longitude={popupCoords.lng}
          latitude={popupCoords.lat}
          anchor="bottom"
          offset={selected?.kind === "request" ? 40 : 30}
          closeButton={false}
          closeOnClick={false}
          className="map-callout-popup"
          style={{ zIndex: 25 }}
          onClose={() => onSelect(null)}
        >
          <div className="map-callout-pill">
            <button
              type="button"
              onClick={() => nav(calloutMeta.route)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 7,
                minWidth: 0,
                background: "none",
                border: "none",
                padding: 0,
                cursor: "pointer",
                textAlign: "left",
                color: "inherit",
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: "50%",
                  background: calloutMeta.dotColor,
                  flexShrink: 0,
                }}
              />
              <span style={{ minWidth: 0, display: "flex", flexDirection: "column" }}>
                <span className="bold ellipsis" style={{ fontSize: 12.5, lineHeight: 1.2, maxWidth: 155 }}>
                  {calloutMeta.title}
                </span>
                {calloutMeta.sub && (
                  <span className="tiny muted ellipsis" style={{ fontSize: 10.5, lineHeight: 1.15, maxWidth: 155 }}>
                    {calloutMeta.sub}
                  </span>
                )}
              </span>
              <ChevronRight size={13} color="var(--brand-600)" style={{ flexShrink: 0 }} />
            </button>
            <button
              type="button"
              className="map-callout-pill__close"
              aria-label={t("map_close_callout")}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(null);
              }}
            >
              <X size={12} />
            </button>
          </div>
        </Popup>
      )}
    </>
  );
}
