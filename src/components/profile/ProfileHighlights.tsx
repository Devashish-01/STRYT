import { useNavigate } from "react-router-dom";
import { Plus } from "@/components/Icons";
import { SafeImg } from "@/components/common";
import { useI18n } from "@/lib/i18n";
import type { Story } from "@/types";

interface ProfileHighlightsProps {
  highlights: Story[];
  onSelect: (index: number) => void;
  isDesktop?: boolean;
  canCreate?: boolean;
  heading?: string;
  onCreate?: () => void;
  emptyHint?: string;
}

export default function ProfileHighlights({
  highlights,
  onSelect,
  isDesktop = false,
  canCreate = true,
  heading,
  onCreate,
  emptyHint,
}: ProfileHighlightsProps) {
  const nav = useNavigate();
  const { t } = useI18n();

  if (!canCreate && highlights.length === 0) return null;

  return (
    <section className={isDesktop ? "card pf-highlights-card" : "pf-highlights-strip"}>
      {isDesktop && <div className="profile-eyebrow">{heading ?? t("prof_my_highlights")}</div>}
      <div className="hscroll pf-highlights-row">
        {canCreate && (
          <button
            type="button"
            className="pf-highlight"
            onClick={() => (onCreate ? onCreate() : nav("/story/new"))}
          >
            <span className="pf-highlight-add">
              <Plus size={20} color="var(--brand-600)" />
            </span>
            <span className="tiny semi ellipsis pf-highlight-label">{t("prof_ig_new_highlight")}</span>
          </button>
        )}

        {highlights.map((h, idx) => (
          <button
            key={h.id}
            type="button"
            className="pf-highlight"
            onClick={() => onSelect(idx)}
          >
            <div className="pf-highlight-ring">
              <SafeImg src={h.image} variant="photo" className="pf-highlight-img" />
            </div>
            <span className="tiny semi ellipsis pf-highlight-label">
              {h.caption || t("highlight_word")}
            </span>
          </button>
        ))}

        {canCreate && highlights.length === 0 && (
          <div className="pf-highlight-hint">
            <span className="tiny muted">{emptyHint ?? t("prof_ig_highlights_hint")}</span>
          </div>
        )}
      </div>
    </section>
  );
}
