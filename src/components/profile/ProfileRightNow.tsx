import { useNavigate } from "react-router-dom";
import { Calendar, ChevronRight, Handshake, Home, Package, Users } from "@/components/Icons";
import type { ProfileLiveItem } from "@/lib/profileGrid";
import { useI18n } from "@/lib/i18n";

const TONE_MAP = {
  amber: { tint: "var(--amber-100)", accent: "var(--amber-600)", badge: "badge-amber" },
  green: { tint: "var(--green-100)", accent: "var(--green-600)", badge: "badge-green" },
  brand: { tint: "var(--brand-50)", accent: "var(--brand-600)", badge: "badge-purple" },
  delivery: { tint: "var(--delivery-50)", accent: "var(--delivery-600)", badge: "badge-blue" },
} as const;

function itemIcon(kind: ProfileLiveItem["kind"]) {
  if (kind === "queue") return <Users size={17} />;
  if (kind === "order") return <Package size={17} />;
  if (kind === "agreement") return <Handshake size={17} />;
  if (kind === "stay") return <Home size={17} />;
  return <Calendar size={17} />;
}

export default function ProfileRightNow({
  items,
  isDesktop = false,
}: {
  items: ProfileLiveItem[];
  isDesktop?: boolean;
}) {
  const nav = useNavigate();
  const { t } = useI18n();

  if (items.length === 0) return null;

  return (
    <section className={isDesktop ? "card pf-now-card" : "pf-now-wrap"}>
      <div className="profile-eyebrow" style={isDesktop ? undefined : { paddingInline: 16 }}>
        {t("prof_right_now")}
      </div>
      <div className={isDesktop ? "pf-now-grid" : "hscroll pf-now-rail"}>
        {items.map((item) => {
          const palette = TONE_MAP[item.chipTone];
          return (
            <button
              key={item.id}
              type="button"
              className="pf-live pf-now-pill"
              style={{ "--pf-tint": palette.tint, "--pf-accent": palette.accent } as React.CSSProperties}
              onClick={() => nav(item.to)}
            >
              <span className="pf-chip-icon" style={{ width: 34, height: 34 }}>
                {itemIcon(item.kind)}
              </span>
              <span className="col grow" style={{ gap: 2, minWidth: 0 }}>
                <span className="row gap-6 center-v" style={{ minWidth: 0 }}>
                  <span className="semi ellipsis" style={{ fontSize: 13 }}>{item.title}</span>
                  <span className={`badge ${palette.badge}`} style={{ fontSize: 9.5, flexShrink: 0 }}>
                    {item.chip}
                  </span>
                </span>
                <span className="tiny ellipsis" style={{ fontWeight: 500 }}>{item.sub}</span>
              </span>
              <ChevronRight size={16} color="var(--ink-300)" style={{ flexShrink: 0 }} />
            </button>
          );
        })}
      </div>
    </section>
  );
}
