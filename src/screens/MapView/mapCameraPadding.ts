export type MapCameraPadding = { top: number; right: number; bottom: number; left: number };

/**
 * Computes MapLibre camera padding that stays clear of the left-docked
 * desktop/tablet `.map-sheet` panel so pins and bounds center inside the
 * visible map canvas rather than underneath the sidebar card.
 */
export function mapCameraPadding(base = 48): MapCameraPadding {
  const pad: MapCameraPadding = { top: base, right: base, bottom: base, left: base };
  if (typeof document === "undefined" || typeof window === "undefined") return pad;
  const sheet = document.querySelector(".map-sheet");
  if (!sheet) return pad;
  const rect = sheet.getBoundingClientRect();
  // Docked desktop/tablet sidebar occupies full viewport height on the left.
  if (rect.width > 0 && rect.width < window.innerWidth * 0.6 && rect.height > window.innerHeight * 0.75) {
    pad.left = Math.max(base, Math.round(rect.right) + 24);
  }
  return pad;
}

/**
 * Computes padding for active map search results so fitted local pins clear the
 * top SearchBar + MapFilterStrip and bottom MapSheet/MapCarousel on mobile & tablet,
 * while never inverting bounds on compact 320x568 screens.
 */
export function mapSearchCameraPadding(base = 40): MapCameraPadding {
  const pad = mapCameraPadding(base);
  if (typeof document === "undefined" || typeof window === "undefined") {
    return { top: Math.max(base, 132), right: base, bottom: Math.max(base, 192), left: base };
  }
  const vh = window.innerHeight || 640;
  let topClearance = base;
  const searchEl = document.querySelector(".map-screen__search");
  if (searchEl) topClearance = Math.max(topClearance, Math.round(searchEl.getBoundingClientRect().bottom) + 14);
  const filterEl = document.querySelector(".map-control-bar");
  if (filterEl) topClearance = Math.max(topClearance, Math.round(filterEl.getBoundingClientRect().bottom) + 14);

  let bottomClearance = base;
  const sheetEl = document.querySelector(".map-sheet");
  if (sheetEl) {
    const r = sheetEl.getBoundingClientRect();
    // Ignore docked full-height desktop left panel (handled via pad.left above)
    const isBottomTray = r.width > window.innerWidth * 0.65 || r.height < vh * 0.7;
    if (isBottomTray && r.top < vh) {
      bottomClearance = Math.max(bottomClearance, Math.round(vh - r.top) + 16);
    }
  }

  // Clamp vertical padding so at least 28% of viewport height remains for bounds fitting
  const maxVert = Math.floor(vh * 0.72);
  if (topClearance + bottomClearance > maxVert) {
    const scale = maxVert / (topClearance + bottomClearance);
    topClearance = Math.max(base, Math.floor(topClearance * scale));
    bottomClearance = Math.max(base, Math.floor(bottomClearance * scale));
  }

  return {
    ...pad,
    top: topClearance,
    bottom: bottomClearance,
  };
}
