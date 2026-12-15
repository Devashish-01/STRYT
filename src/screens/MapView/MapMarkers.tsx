import { useMemo, type ComponentType } from "react";
import { useNavigate } from "react-router-dom";
import { Marker, Popup } from "react-map-gl/maplibre";
import { Rating } from "@/components/common";
import { Store, Briefcase, Mountains, Trophy, Binoculars, MapPin as MapPinIcon } from "@/components/Icons";
import { useApp } from "@/store";
import { evaluateProviderAvailability } from "@/utils/availability";
import type { Story } from "@/types";
import type { Layer } from "./mapIcons";
import { pinColors, requestIconHtml } from "./mapIcons";
import { AvatarPin, MIN_TAP_PX, type RingTone } from "./AvatarPin";
import { RING_BACKGROUND } from "./pinTone";
import type { Business, Provider, Place, PlaceCategory } from "@/types";
import type { RequestPost } from "@/types";
import { displayName as safeName } from "@/lib/publicName";
import { inr, distanceLabel } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { deconflictMarkerPositions } from "./mapSearchHelpers";

// react-map-gl separates <Popup> from <Marker> (no nested-children-opens-
// on-click like react-leaflet) — one "which pin is selected" state drives a
// single conditionally-rendered Popup, positioned at that pin's coordinates.
//
// Selection is held as a REFERENCE (kind + id), not a snapshot of the object.
// It used to hold the row itself, which meant the popup outlived its pin: turn
// the layer off, narrow the radius, or let a query refetch, and the pin
// vanished while a popup full of stale data stayed floating over the map.
// Resolving it against the current lists on every render makes the popup
// strictly a view of something that is still on screen.
//
// Owned by MapView/index.tsx (Phase C, MAP_SNAPCHAT_STYLE_PLAN.md §2.1) —
// used to live as local state here, but the carousel needs to read and drive
// the same selection ("one state, two views of it"), so it's a controlled
// prop now instead.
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

/** AvatarPin wired into a map <Marker> — center-anchored, since a circle (unlike a teardrop) sits directly on its point rather than pointing down at it. */
function AvatarMarker({ lng, lat, label, onClick, badge, selected, ...avatar }: {
  lng: number; lat: number; label: string; onClick: () => void;
  photo?: string | null; name?: string | null; tone: RingTone;
  fallback?: ComponentType<{ size?: number | string; color?: string }>;
  badge?: string | null;
  selected?: boolean;
}) {
  return (
    <Marker longitude={lng} latitude={lat} anchor="center" style={{ zIndex: selected ? 12 : 1 }} onClick={onClick}>
      <span role="button" aria-label={label} aria-pressed={selected} style={{ display: "block" }}>
        <AvatarPin {...avatar} badge={badge} selected={selected} />
      </span>
    </Marker>
  );
}

/** The plain teardrop pin — kept for requests only. See mapIcons.ts's pinHtml comment for why. */
function PinMarker({ lng, lat, html, label, onClick }: {
  lng: number; lat: number; html: string; label: string; onClick: () => void;
}) {
  return (
    <Marker longitude={lng} latitude={lat} anchor="bottom" onClick={onClick}>
      <span style={{ cursor: "pointer", display: "block", position: "relative" }} role="button" aria-label={label}>
        <span style={{ display: "block" }} dangerouslySetInnerHTML={{ __html: html }} />
        {/* The pin art is 32×40 (mapIcons.ts) — under the 44pt minimum, which
            is why pins felt fiddly to hit on a phone. This transparent overlay
            widens the hit area without moving the pin or its anchor: it's
            absolutely positioned, so it contributes no layout. */}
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
  layers, filteredBusinesses, filteredProviders, nearbyRequests, mapStories, filteredPlaces, onStoryClick,
  selected, onSelect,
}: {
  layers: Record<Layer, boolean>;
  filteredBusinesses: Business[];
  filteredProviders: Provider[];
  nearbyRequests: RequestPost[];
  mapStories: Story[];
  filteredPlaces: Place[];
  onStoryClick: (stories: Story[], idx: number) => void;
  selected: Selected;
  onSelect: (s: Selected) => void;
}) {
  const nav = useNavigate();
  const { viewedStories } = useApp();
  const { t } = useI18n();

  // Resolve the selection against the CURRENT lists. If the pin is gone —
  // layer toggled off, radius narrowed, refetch dropped it — this is
  // undefined and no popup renders, instead of one hanging over empty map.
  const selectedBusiness = selected?.kind === "business"
    ? filteredBusinesses.find((b) => b.id === selected.id) : undefined;
  const selectedProvider = selected?.kind === "provider"
    ? filteredProviders.find((p) => p.id === selected.id) : undefined;
  const selectedRequest = selected?.kind === "request"
    ? nearbyRequests.find((r) => r.id === selected.id) : undefined;
  const selectedPlace = selected?.kind === "place"
    ? filteredPlaces.find((pl) => pl.id === selected.id) : undefined;
  const selectedPoint = selectedBusiness ?? selectedProvider ?? selectedRequest ?? selectedPlace;

  // Separate overlapping venue/provider markers into a deterministic micro-ring
  // so every listing at identical coordinates stays individually tappable.
  const pinCoords = useMemo(() => {
    const inputs: { kind: "business" | "provider"; id: string; lat: number; lng: number }[] = [];
    if (layers.business) {
      for (const b of filteredBusinesses) {
        inputs.push({ kind: "business", id: b.id, lat: b.lat, lng: b.lng });
      }
    }
    if (layers.provider) {
      for (const p of filteredProviders) {
        inputs.push({ kind: "provider", id: p.id, lat: p.lat, lng: p.lng });
      }
    }
    return deconflictMarkerPositions(inputs);
  }, [layers.business, layers.provider, filteredBusinesses, filteredProviders]);

  const popupCoords = useMemo(() => {
    if (!selectedPoint || !selected) return null;
    if (selected.kind === "business" || selected.kind === "provider") {
      return pinCoords.get(`${selected.kind}:${selected.id}`) ?? { lat: selectedPoint.lat as number, lng: selectedPoint.lng as number };
    }
    return { lat: selectedPoint.lat as number, lng: selectedPoint.lng as number };
  }, [selectedPoint, selected, pinCoords]);

  return (
    <>
      {/* Businesses — the shop's own cover photo in a ring, open now = brand,
          closed = grey. No photo yet: a Store glyph, not a blank circle. */}
      {layers.business && filteredBusinesses.map((b) => {
        const isBizOpen = evaluateProviderAvailability(b.hours, b.isAvailableNow, b.availableUntil).isOpenNow;
        const badgeText = isBizOpen ? "🟢 Open" : null;
        const pos = pinCoords.get(`business:${b.id}`);
        const isSelected = selected?.kind === "business" && selected.id === b.id;
        return (
          <AvatarMarker
            key={b.id}
            lng={pos?.lng ?? b.lng}
            lat={pos?.lat ?? b.lat}
            photo={b.coverImage}
            name={b.name}
            tone={isBizOpen ? "open" : "closed"}
            fallback={Store}
            label={b.name}
            badge={badgeText}
            selected={isSelected}
            onClick={() => onSelect({ kind: "business", id: b.id })}
          />
        );
      })}

      {/* Providers — same treatment, green ring while available. */}
      {layers.provider && filteredProviders.map((p) => {
        const isOpen = evaluateProviderAvailability(p.availabilityNote, p.isAvailableNow, p.availableUntil).isOpenNow;
        const badgeText = isOpen ? "⚡ Free" : null;
        const pos = pinCoords.get(`provider:${p.id}`);
        const isSelected = selected?.kind === "provider" && selected.id === p.id;
        return (
          <AvatarMarker
            key={p.id}
            lng={pos?.lng ?? p.lng}
            lat={pos?.lat ?? p.lat}
            photo={p.avatar}
            name={safeName(p.displayName, "Local provider")}
            tone={isOpen ? "available" : "unavailable"}
            fallback={Briefcase}
            label={safeName(p.displayName, "Local provider")}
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

      {/* Places — staff-curated/approved points of interest. Cover-photo ring
          like businesses/providers (they have real photos), one static tone
          since a place has no open/closed or available/unavailable state. */}
      {layers.place && filteredPlaces.map((pl) => (
        <AvatarMarker
          key={pl.id}
          lng={pl.lng as number}
          lat={pl.lat as number}
          photo={pl.coverImage}
          name={pl.name}
          tone="place"
          fallback={PLACE_CATEGORY_ICON[pl.category] ?? Mountains}
          label={pl.name}
          onClick={() => onSelect({ kind: "place", id: pl.id })}
        />
      ))}

      {/* Stories — avatar bubbles, tap opens the viewer directly (no popup).
          Same AvatarPin as businesses/providers now — gradient ring = unseen,
          grey = seen, unchanged from before this was generalized. */}
      {layers.story && mapStories.map((s, i) => {
        const seen = viewedStories.includes(s.id);
        return (
          <Marker key={s.id} longitude={s.lng!} latitude={s.lat!} anchor="center" onClick={() => onStoryClick(mapStories, i)}>
            <AvatarPin photo={s.authorAvatar} name={s.authorName} tone={seen ? "story-seen" : "story-new"} />
          </Marker>
        );
      })}

      {selectedPoint && popupCoords && (
        <Popup
          longitude={popupCoords.lng}
          latitude={popupCoords.lat}
          anchor="bottom"
          // 40 clears the OLD teardrop (anchor="bottom", 40px tall, so the geo
          // point sits at its tip and the popup needs the pin's full height of
          // clearance above it) — still correct for requests, which kept that
          // pin. Businesses/providers now render as a 44px circle centered ON
          // the point (anchor="center"), so only half its height plus a small
          // gap is needed, or the popup floats with an obvious empty gap above
          // the avatar.
          offset={selected?.kind === "request" ? 40 : 30}
          closeButton
          closeOnClick={false}
          onClose={() => onSelect(null)}
        >
          {selectedBusiness && (() => {
            const b = selectedBusiness;
            const isBizOpen = evaluateProviderAvailability(b.hours, b.isAvailableNow, b.availableUntil).isOpenNow;
            return (
              <div style={{ minWidth: 180 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong>{b.name}</strong>
                  <span style={{ fontSize: 10, padding: "1px 6px", borderRadius: 999, background: isBizOpen ? "var(--green-100)" : "var(--ink-100)", color: isBizOpen ? "var(--green-600)" : "var(--ink-600)", fontWeight: 700 }}>
                    {isBizOpen ? t("map_open") : t("map_closed")}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: "var(--ink-600)", marginTop: 2 }}>{b.subCategory}</div>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4 }}>
                  <Rating value={b.ratingAvg} size={11} />
                  {b.distanceKm != null && <span style={{ fontSize: 12, color: "var(--ink-500)" }}>{distanceLabel(b.distanceKm, t)}</span>}
                </div>
                <button
                  className="btn btn-sm btn-block"
                  onClick={() => nav(`/business/${b.id}`)}
                  style={{ marginTop: 8, background: isBizOpen ? RING_BACKGROUND.open : "var(--ink-500)", color: "var(--white)" }}
                >
                  {t("map_view_shop")}
                </button>
              </div>
            );
          })()}

          {selectedProvider && (() => {
            const p = selectedProvider;
            const isOpen = evaluateProviderAvailability(p.availabilityNote, p.isAvailableNow, p.availableUntil).isOpenNow;
            return (
              <div style={{ minWidth: 180 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong>{safeName(p.displayName, "Local provider")}</strong>
                  <span style={{ fontSize: 10, padding: "1px 6px", borderRadius: 999, background: isOpen ? "var(--green-100)" : "var(--ink-100)", color: isOpen ? "var(--green-600)" : "var(--ink-600)", fontWeight: 700 }}>
                    {isOpen ? t("map_available") : t("map_offline")}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: "var(--ink-600)", marginTop: 2 }}>{p.categoryName} · from {inr(p.startingPrice)}</div>
                <div style={{ marginTop: 4 }}><Rating value={p.ratingAvg} size={11} /></div>
                <button
                  className="btn btn-sm btn-block"
                  onClick={() => nav(`/provider/${p.id}`)}
                  style={{ marginTop: 8, background: isOpen ? RING_BACKGROUND.available : "var(--ink-500)", color: "var(--white)" }}
                >
                  {t("map_view_profile")}
                </button>
              </div>
            );
          })()}

          {selectedRequest && (() => {
            const r = selectedRequest;
            return (
              <div style={{ minWidth: 180 }}>
                <span style={{ fontSize: 11, background: "var(--brand-200)", color: "var(--brand-600)", padding: "2px 6px", borderRadius: 4 }}>{r.categoryName}</span>
                <div style={{ fontWeight: 700, marginTop: 4, fontSize: 14 }}>{r.title}</div>
                <div style={{ fontSize: 12, color: "var(--ink-500)", marginTop: 2 }}>
                  {r.budgetMin && r.budgetMax ? `${inr(r.budgetMin)}–${inr(r.budgetMax)}` : t("budget_open")}
                </div>
                <button
                  className="btn btn-sm btn-block"
                  onClick={() => nav(`/request/${r.id}`)}
                  style={{ marginTop: 8, background: pinColors.request, color: "var(--white)" }}
                >
                  {t("map_view_request")}
                </button>
              </div>
            );
          })()}

          {selectedPlace && (() => {
            const pl = selectedPlace;
            return (
              <div style={{ minWidth: 180 }}>
                <strong>{pl.name}</strong>
                <div style={{ fontSize: 12, color: "var(--ink-600)", marginTop: 2 }}>
                  {pl.category.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase())}
                </div>
                {pl.description && (
                  <div style={{ fontSize: 12, color: "var(--ink-500)", marginTop: 4, maxWidth: 220 }}>{pl.description}</div>
                )}
                <button
                  className="btn btn-sm btn-block"
                  onClick={() => nav(`/place/${pl.id}`)}
                  style={{ marginTop: 8, background: RING_BACKGROUND.place, color: "var(--white)" }}
                >
                  View place
                </button>
              </div>
            );
          })()}
        </Popup>
      )}
    </>
  );
}
