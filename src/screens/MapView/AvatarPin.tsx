import { useState } from "react";
import type { ComponentType } from "react";
import { RING_BACKGROUND, type RingTone } from "./pinTone";

// Re-exported so the pin's own module stays the one import for anything drawing a pin.
export type { RingTone };

/** Minimum comfortable touch target (iOS HIG / Material both land here). */
export const MIN_TAP_PX = 44;


/**
 * One circular-avatar pin renderer shared by businesses, providers, stories
 * AND the map carousel's cards (MAP_SNAPCHAT_STYLE_PLAN.md §2.3 — decision
 * D2: every pin is a circular photo, not a generic map-pin icon). Lives in
 * its own file, not MapMarkers.tsx, so MapCarousel.tsx can render the exact
 * same avatar without importing react-map-gl's <Marker>/<Popup>.
 *
 * Real JSX rather than an HTML string: interpolating a user-supplied photo
 * URL into `src`/`alt` inside dangerouslySetInnerHTML is both an escaping
 * risk (a name with a `"` could break out of the attribute) and what forces
 * `'unsafe-inline'` into the CSP. React escapes both, and `onError` is a
 * real listener.
 *
 * Already meets the 44pt minimum tap target at its default size.
 */
export function AvatarPin({ photo, name, tone, fallback: Fallback, size = MIN_TAP_PX, badge, shape = "circle", selected = false }: {
  photo?: string | null;
  name?: string | null;
  tone: RingTone;
  /** Shown inside the ring when there's no photo — a Store/Briefcase glyph, so a shop with no cover image reads as "a shop with no photo yet", not a blank tinted circle. */
  fallback?: ComponentType<{ size?: number | string; color?: string }>;
  size?: number;
  /** Optional status pill badge attached at the bottom of the pin (e.g. "🟢 Open • 2 in queue"). */
  badge?: string | null;
  /** "circle" (default) for every actual map <Marker> — MAP_SNAPCHAT_STYLE_PLAN.md
   *  §2.3 D2 fixed pins as circular photos, not touched here. "square" is for
   *  MapCarousel's business cards only, matching how the rest of the app
   *  already tells a business (rectangular cover photo) from a provider
   *  (circular avatar) apart — a shape signal that survives having a photo,
   *  unlike ring color alone. */
  shape?: "circle" | "square";
  selected?: boolean;
}) {
  const [broken, setBroken] = useState(false);
  const showPhoto = !!photo && !broken;
  const radius = shape === "square" ? size * 0.28 : "50%";
  return (
    <span style={{ cursor: "pointer", display: "block", position: "relative" }}>
      <div
        style={{
          width: size, height: size, borderRadius: radius, padding: 2.5,
          boxShadow: selected
            ? "0 0 0 3px #fff, 0 0 0 6px var(--brand-600), 0 6px 18px rgba(0,0,0,0.4)"
            : "0 2px 10px rgba(0,0,0,0.35)",
          transform: selected ? "scale(1.14)" : undefined,
          background: RING_BACKGROUND[tone],
          transition: "box-shadow 0.2s ease, transform 0.2s ease",
        }}
      >
        <div
          style={{
            width: "100%", height: "100%", borderRadius: radius,
            background: "var(--ink-100)", overflow: "hidden", border: "2px solid var(--white)",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}
        >
          {showPhoto ? (
            <img
              src={photo!}
              alt={name ?? ""}
              onError={() => setBroken(true)}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          ) : Fallback ? (
            <Fallback size={Math.round(size * 0.45)} color="var(--ink-400)" />
          ) : null}
        </div>
      </div>

      {badge ? (
        <span className="map-pin-badge">
          {badge}
        </span>
      ) : null}
    </span>
  );
}
