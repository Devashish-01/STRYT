import { type ReactNode } from "react";
import { ChevronDown, Heart } from "@/components/Icons";
import { useI18n } from "@/lib/i18n";
import { haptics } from "@/lib/haptics";

export function CardBookmarkButton({
  saved,
  onToggle,
}: {
  saved: boolean;
  onToggle: () => void;
}) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      className="icon-btn card-action-pill"
      style={{
        width: 30,
        height: 30,
        flexShrink: 0,
        background: saved ? "var(--red-50)" : "var(--ink-100)",
        border: saved ? "1px solid var(--red-100)" : "1px solid var(--ink-200)",
      }}
      onClick={(e) => {
        e.stopPropagation();
        haptics.selection();
        onToggle();
      }}
      aria-label={t("card_save_aria")}
      aria-pressed={saved}
    >
      <Heart size={14} weight={saved ? "fill" : "regular"} color={saved ? "var(--red-500)" : "var(--ink-600)"} />
    </button>
  );
}

export function CardExpandButton({
  expanded,
  controlsId,
  onToggle,
}: {
  expanded: boolean;
  controlsId: string;
  onToggle: () => void;
}) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      className={`icon-btn card-expand-btn ${expanded ? "is-open" : ""}`}
      aria-expanded={expanded}
      aria-controls={controlsId}
      aria-label={expanded ? t("card_collapse_aria") : t("card_expand_aria")}
      onClick={(e) => {
        e.stopPropagation();
        haptics.selection();
        onToggle();
      }}
    >
      <ChevronDown size={15} className="card-expand-chevron" />
    </button>
  );
}

export function CardExpandDrawer({
  id,
  expanded,
  children,
}: {
  id: string;
  expanded: boolean;
  children: ReactNode;
}) {
  return (
    <div
      ref={(el) => {
        if (el) el.inert = !expanded;
      }}
      id={id}
      className={`card-expand-drawer ${expanded ? "is-open" : ""}`}
      aria-hidden={!expanded}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="card-expand-inner">
        <div className="card-expand-body">{children}</div>
      </div>
    </div>
  );
}
