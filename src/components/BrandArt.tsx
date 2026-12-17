import type { CSSProperties } from "react";
import { useI18n } from "@/lib/i18n";

/** Lamp + STRYT lockup cut from the approved brand master (`npm run brand:assets`). */
export const BRAND_LOCKUP_SRC = "/brand/stryt-lockup.png";
/** Pixel size of BRAND_LOCKUP_SRC, so the browser reserves its box before it loads. */
const SRC_W = 1200;
const SRC_H = 685;

/**
 * STRYT brand art: the street lamp lighting the white STRYT wordmark, the same
 * artwork as the website, the splash screen and the link preview (owner,
 * 2026-12-17). Used on the sign-in screens, loaders and boot screen; the in-app
 * headers keep the live, ambient-lit SVG <BrandLockup/> (owner, 2026-12-17).
 *
 * The artwork has a white wordmark and a transparent background, so it sits on
 * the purple/dark headers as is. On a light surface pass `plate`, which puts it
 * on the brand purple it was made on.
 *
 * `glow` (0–1, from the ambient theme) only warms the halo around the lamp
 * head; the wordmark itself never glows. `size` keeps the old sizing contract:
 * the lockup is about 2.6 × size pixels tall.
 */
export default function BrandArt({
  glow = 0.5,
  onClick,
  size = 20,
  withTagline = false,
  plate = false,
  ariaLabel = "STRYT",
}: {
  glow?: number;
  onClick?: () => void;
  size?: number;
  /** Use on spacious brand moments, such as the sign-in screen. */
  withTagline?: boolean;
  /** Put the lockup on the brand purple, for light backgrounds. */
  plate?: boolean;
  ariaLabel?: string;
}) {
  const { t } = useI18n();
  const height = Math.round(size * 2.6);
  const width = Math.round((height * SRC_W) / SRC_H);
  const style = { "--lamp-glow": Math.max(0, Math.min(1, glow)) } as CSSProperties;

  return (
    <button
      type="button"
      className={`brand-art${plate ? " brand-art--plate" : ""}`}
      onClick={onClick}
      aria-label={ariaLabel}
      style={style}
    >
      <span className="brand-art-art" style={{ width, height }}>
        <span className="brand-art-halo" aria-hidden="true" />
        <img src={BRAND_LOCKUP_SRC} alt="" width={width} height={height} className="brand-art-img" draggable={false} />
      </span>
      {withTagline && (
        <span className="brand-art-tagline" style={{ fontSize: Math.max(10, Math.round(size * 0.36)) }}>
          {t("landing_hero_title")}
        </span>
      )}
    </button>
  );
}
