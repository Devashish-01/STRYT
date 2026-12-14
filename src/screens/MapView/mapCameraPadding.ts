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
