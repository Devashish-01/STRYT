import type { CSSProperties } from "react";

/**
 * The STRYT app icon — the lamp lighting the S, the same image as the phone
 * launcher icon, browser favicon and PWA icon (all built from
 * archive/brand/stryt-icon-master.png by `npm run brand:assets`). This is the
 * app's square "app icon" identity (distinct from the horizontal lamp +
 * wordmark lockup in <BrandLockup/>): use it wherever a compact app badge
 * belongs — splash / sign-in, share cards, "this is the app" moments.
 */
const APP_ICON_SRC = "/icon-192.png";

export default function AppMark({
  size = 56,
  radius,
  shadow = true,
  onClick,
  style,
}: {
  size?: number;
  radius?: number;
  shadow?: boolean;
  onClick?: () => void;
  style?: CSSProperties;
}) {
  const r = radius ?? Math.round(size * 0.28);
  const wrap: CSSProperties = {
    width: size,
    height: size,
    borderRadius: r,
    overflow: "hidden",
    display: "inline-flex",
    flexShrink: 0,
    boxShadow: shadow ? "0 10px 26px rgba(74, 16, 104, 0.35)" : undefined,
    ...style,
  };
  const mark = (
    <img src={APP_ICON_SRC} width={size} height={size} alt="" draggable={false} style={{ display: "block", width: size, height: size }} />
  );
  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-label="STRYT" style={{ ...wrap, border: "none", padding: 0, cursor: "pointer", background: "none" }}>
        {mark}
      </button>
    );
  }
  return <span aria-hidden="true" style={wrap}>{mark}</span>;
}
