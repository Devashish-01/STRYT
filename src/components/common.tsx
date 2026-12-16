import { useNavigate } from "react-router-dom";
import { ArrowLeft, Star, RefreshCw } from "@/components/Icons";
import { useState, useEffect, type ReactNode, type CSSProperties, type MouseEventHandler } from "react";
import { useApp } from "@/store";
import { useI18n } from "@/lib/i18n";
import { config } from "@/config";

/** Visual for `usePullToRefresh` — a self-sizing box that grows with the
 * pull gesture and naturally pushes the content below it down, so no
 * screen needs to transform its own content to make room. */
export function PullToRefreshIndicator({
  pullDistance,
  refreshing,
  threshold = 70,
}: {
  pullDistance: number;
  refreshing: boolean;
  threshold?: number;
}) {
  const height = refreshing ? 52 : pullDistance;
  if (height <= 0) return null;
  const ready = pullDistance >= threshold || refreshing;
  return (
    <div
      style={{
        height,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        transition: refreshing ? "height 0.15s ease" : pullDistance === 0 ? "height 0.25s cubic-bezier(0.34,1.56,0.64,1)" : "none",
      }}
    >
      <RefreshCw
        size={20}
        color={ready ? "var(--brand-600)" : "var(--ink-400)"}
        className={refreshing ? "spin" : undefined}
        style={refreshing ? undefined : { transform: `rotate(${Math.min(pullDistance / threshold, 1) * 180}deg)` }}
      />
    </div>
  );
}

/** Drop-in replacement for a button's label while a submit is `pending` —
 * 3 dots pulsing in sequence instead of a spinner ring. Inherits `currentColor`
 * so it works inside btn-primary/btn-pink/btn-green/btn-outline alike. */
export function ButtonSpinner() {
  return (
    <span className="btn-spinner" aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  );
}

export function AppBar({
  title,
  subtitle,
  right,
  onBack,
  transparent,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  onBack?: () => void;
  transparent?: boolean;
}) {
  const nav = useNavigate();
  return (
    <header
      className="appbar"
      style={transparent ? { background: "transparent", borderBottom: "none" } : undefined}
    >
      <button className="icon-btn" onClick={() => (onBack ? onBack() : nav(-1))} aria-label="Back">
        <ArrowLeft size={20} />
      </button>
      <div className="grow col" style={{ gap: 1, minWidth: 0 }}>
        {title && <div className="bold ellipsis" style={{ fontSize: 17 }}>{title}</div>}
        {subtitle && <div className="tiny muted ellipsis">{subtitle}</div>}
      </div>
      {right}
    </header>
  );
}

export function Rating({ value, size = 13 }: { value: number; size?: number }) {
  const { t } = useI18n();
  // A rating can never legitimately be 0 (the minimum is one star), so 0 means "nobody has rated this yet". Showing
  // that as a red "0.0" reads as a terrible score, which is exactly wrong for every new shop on its first day.
  if (!value || value <= 0) {
    return (
      <span
        className="stars"
        style={{
          background: "var(--brand-50)", color: "var(--brand-700)", border: "1px solid var(--brand-200)",
          padding: "2px 8px", borderRadius: 7, fontSize: size, lineHeight: 1, fontWeight: 700,
        }}
      >
        {t("rating_new")}
      </span>
    );
  }
  const color = value >= 4 ? "var(--green-600)" : value >= 3 ? "var(--amber-700)" : "var(--red-600)";
  return (
    <span
      className="stars"
      style={{
        background: color,
        color: "#fff",
        padding: "2px 7px",
        borderRadius: 7,
        fontSize: size,
        lineHeight: 1,
      }}
    >
      {value.toFixed(1)}
      <Star size={size - 2} weight="fill" />
    </span>
  );
}

export function StarRow({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <span className="row gap-4" style={{ color: "var(--amber-500)" }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          size={size}
          weight={i <= Math.round(value) ? "fill" : "regular"}
          color={i <= Math.round(value) ? "var(--amber-500)" : "var(--ink-300)"}
        />
      ))}
    </span>
  );
}

export function EmptyState({
  emoji,
  illustration,
  title,
  text,
  action,
  compact = false,
}: {
  emoji: string;
  /** Optional on-brand SVG illustration (see src/components/illustrations.tsx) — when
   *  present it replaces the emoji. Kept optional so the long tail of rare/low-traffic
   *  empty states can keep using emoji without every call site needing an update. */
  illustration?: ReactNode;
  title: string;
  text: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className="col center fade-up"
      style={{
        padding: compact ? "22px 20px 28px" : "56px 28px",
        textAlign: "center",
        gap: compact ? 8 : 10,
      }}
    >
      {illustration ?? <div style={{ fontSize: compact ? 40 : 54 }}>{emoji}</div>}
      <h3 className="h2">{title}</h3>
      <p className="muted small" style={{ maxWidth: 260, lineHeight: 1.5 }}>{text}</p>
      {action && <div style={{ marginTop: 8 }}>{action}</div>}
    </div>
  );
}

export function Section({
  title,
  action,
  onAction,
  children,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
  children: ReactNode;
}) {
  return (
    <section style={{ marginTop: 22 }}>
      <div className="section-head page-pad" style={{ paddingTop: 0, paddingBottom: 0 }}>
        <h3>{title}</h3>
        {action && (
          <button className="see-all" onClick={onAction}>
            {action}
          </button>
        )}
      </div>
      <div style={{ marginTop: 12 }}>{children}</div>
    </section>
  );
}

export function Pill({ children, tone = "gray" }: { children: ReactNode; tone?: string }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function VegDot({ veg }: { veg?: boolean }) {
  return (
    <span
      style={{
        display: "inline-flex",
        width: 16,
        height: 16,
        border: `2px solid ${veg ? "var(--green-500)" : "var(--red-600)"}`,
        borderRadius: 4,
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <span
        style={{
          width: 7,
          height: 7,
          borderRadius: "50%",
          background: veg ? "var(--green-500)" : "var(--red-600)",
        }}
      />
    </span>
  );
}

// Image with graceful fallback. Real data has missing/broken image URLs;
// this avoids broken-image icons across the app.
// The colours are rgb() on purpose: a "#" or "%23" inside an SVG that is then run through encodeURIComponent
// ends up double-encoded and the fill is silently invalid, which rendered every fallback as a BLACK box.
const FALLBACK_BG = "rgb(236,232,245)";
const FALLBACK_FG = "rgb(181,173,208)";
const svgDataUri = (inner: string) =>
  "data:image/svg+xml;utf8," +
  encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 120' width='120' height='120'><rect width='120' height='120' fill='${FALLBACK_BG}'/>${inner}</svg>`);

/** A storefront: awning, body, door. */
const FALLBACK_IMG = svgDataUri(
  `<path d='M28 54h64l-7-20H35z' fill='${FALLBACK_FG}'/><rect x='33' y='58' width='54' height='34' rx='3' fill='${FALLBACK_FG}'/><rect x='54' y='70' width='12' height='22' fill='${FALLBACK_BG}'/>`
);
/** A person: head and shoulders. */
const FALLBACK_AVATAR = svgDataUri(
  `<circle cx='60' cy='46' r='20' fill='${FALLBACK_FG}'/><path d='M20 120c0-26 18-42 40-42s40 16 40 42z' fill='${FALLBACK_FG}'/>`
);

/** 5→1 star distribution bars, computed from a loaded reviews array. */
export function RatingBars({ ratings }: { ratings: number[] }) {
  if (ratings.length === 0) return null;
  const counts = [5, 4, 3, 2, 1].map((s) => ratings.filter((r) => Math.round(r) === s).length);
  const max = Math.max(...counts, 1);
  return (
    <div className="col gap-4" style={{ margin: "10px 0" }}>
      {counts.map((c, i) => (
        <div key={i} className="row gap-8" style={{ alignItems: "center" }}>
          <span className="tiny muted" style={{ width: 22, textAlign: "right" }}>{5 - i}★</span>
          <div style={{ flex: 1, height: 6, background: "var(--ink-100)", borderRadius: 999, overflow: "hidden" }}>
            <div style={{ width: `${(c / max) * 100}%`, height: "100%", background: "var(--amber-500)", borderRadius: 999 }} />
          </div>
          <span className="tiny muted" style={{ width: 24 }}>{c}</span>
        </div>
      ))}
    </div>
  );
}

export function SafeImg({
  src,
  alt = "",
  className,
  style,
  variant = "photo",
  onClick,
}: {
  // null as well as undefined: several columns this renders are nullable, and the body already
  // falls back with `src || ""`, so a null was always fine — only the type disagreed.
  src?: string | null;
  alt?: string;
  className?: string;
  style?: CSSProperties;
  variant?: "photo" | "avatar";
  onClick?: MouseEventHandler<HTMLImageElement>;
}) {
  const fallback = variant === "avatar" ? FALLBACK_AVATAR : FALLBACK_IMG;
  const allowTransform = config.supabaseImageTransform;
  const [loadState, setLoadState] = useState<"optimized" | "original" | "fallback">(allowTransform ? "optimized" : "original");
  const { dataSaver } = useApp();

  useEffect(() => {
    setLoadState(allowTransform ? "optimized" : "original");
  }, [src, allowTransform]);

  let displaySrc = src || "";
  const isSupabase = /(\.supabase\.co|\/\/api\.stryt\.in)\/storage\/v1\/object\/public\//.test(displaySrc);

  if (allowTransform && isSupabase && loadState === "optimized") {
    const width = variant === "avatar" ? (dataSaver ? 80 : 120) : (dataSaver ? 300 : 600);
    const quality = dataSaver ? 60 : 80;
    displaySrc = displaySrc
      .replace("/storage/v1/object/public/", "/storage/v1/render/image/public/")
      + `?width=${width}&quality=${quality}&resize=contain`;
  } else if (!src || loadState === "fallback") {
    displaySrc = fallback;
  }

  const handleError = () => {
    if (allowTransform && loadState === "optimized" && isSupabase) {
      setLoadState("original");
    } else {
      setLoadState("fallback");
    }
  };

  return (
    <img
      src={displaySrc}
      alt={alt}
      // An avatar is round and cropped to fill — without this, the ~two dozen call sites that pass only a size
      // rendered a square, stretched person-shape.
      className={variant === "avatar" && !className?.split(" ").includes("avatar") ? `avatar${className ? ` ${className}` : ""}` : className}
      style={{
        ...style,
        // Global `img { max-width: 100% }` collapses fixed-size avatars inside
        // padded rings/buttons (content-box % resolves against a shrinking parent).
        ...(variant === "avatar" ? { maxWidth: "none" } : null),
      }}
      loading="lazy"
      onClick={onClick}
      onError={handleError}
    />
  );
}
