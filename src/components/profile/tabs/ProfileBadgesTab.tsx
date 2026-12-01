import { useNavigate } from "react-router-dom";
import { Award, BadgeCheck, ChevronRight, Star } from "@/components/Icons";
import { EmptyState } from "@/components/common";
import { ListSkeleton } from "@/components/states";
import { useI18n } from "@/lib/i18n";
import type { Achievement, CurrentUser } from "@/types";

export default function ProfileBadgesTab({
  user,
  achievements,
  loading,
}: {
  user: CurrentUser;
  achievements: Achievement[];
  loading: boolean;
}) {
  const nav = useNavigate();
  const { t, tf } = useI18n();
  const unlocked = achievements.filter((a) => a.unlocked).length;

  return (
    <div id="pf-panel-badges" role="tabpanel" aria-labelledby="pf-tab-badges" className="pf-tab-panel">
      <div className="page-pad col gap-12" style={{ paddingTop: 12 }}>
        {/* Trust Summary */}
        <div className="card col gap-10" style={{ padding: 14 }}>
          <div className="row between center-v">
            <span className="semi small">{t("prof_ig_trust_summary")}</span>
            {(user.ratingCount ?? 0) > 0 ? (
              <span className="row gap-4 center-v semi small tabular-nums">
                <Star size={14} weight="fill" color="var(--amber-500)" />
                <span>{user.ratingAvg.toFixed(1)} ({user.ratingCount})</span>
              </span>
            ) : (
              <span className="badge badge-purple">{t("prof_ig_new_member")}</span>
            )}
          </div>
          <div className="row wrap gap-8">
            {Boolean(user.phone) && (
              <span className="badge badge-green row gap-4 center-v">
                <BadgeCheck size={12} /> {t("prof_ig_verified_phone")}
              </span>
            )}
            {achievements.length > 0 && (
              <span className="badge badge-amber row gap-4 center-v">
                <Award size={12} /> {tf("prof_ig_badges_progress", { unlocked, total: achievements.length })}
              </span>
            )}
          </div>
        </div>

        {loading && achievements.length === 0 ? (
          <ListSkeleton count={3} />
        ) : achievements.length === 0 ? (
          <EmptyState
            compact
            emoji="🏆"
            title={t("no_badges_earned")}
            text={t("no_badges_earned_desc")}
          />
        ) : (
          <div className="pf-badges-grid">
            {achievements.map((a) => (
              <div
                key={a.id}
                className="card col"
                style={{
                  padding: 14,
                  gap: 6,
                  alignItems: "center",
                  textAlign: "center",
                  opacity: a.unlocked ? 1 : 0.72,
                }}
              >
                <div
                  style={{
                    width: 50,
                    height: 50,
                    borderRadius: "50%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 24,
                    background: a.unlocked ? "var(--brand-50)" : "var(--ink-100)",
                    filter: a.unlocked ? "none" : "grayscale(1)",
                  }}
                >
                  {a.emoji}
                </div>
                <div className="semi small">{a.title}</div>
                <div className="tiny muted" style={{ lineHeight: 1.3 }}>{a.desc}</div>
                {a.unlocked ? (
                  <span className="badge badge-green">Unlocked</span>
                ) : (
                  <div style={{ width: "100%" }}>
                    <div style={{ height: 6, borderRadius: 6, background: "var(--ink-100)", overflow: "hidden" }}>
                      <div
                        style={{
                          width: `${Math.round((a.progress ?? 0) * 100)}%`,
                          height: "100%",
                          background: "var(--brand-500)",
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          className="btn btn-outline btn-sm btn-block row center gap-6"
          onClick={() => nav("/achievements")}
        >
          <span>{t("prof_ig_view_all_badges")}</span>
          <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}
