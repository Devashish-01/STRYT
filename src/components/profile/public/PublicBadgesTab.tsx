import { useNavigate } from "react-router-dom";
import { Award, BadgeCheck, ChevronRight, Shield, Star } from "@/components/Icons";
import { EmptyState } from "@/components/common";
import { useI18n } from "@/lib/i18n";
import type { PublicUser } from "@/types";

const verifyLabelKeys: Record<string, string> = {
  phone: "verify_label_phone",
  id: "verify_label_id",
  address: "verify_label_address",
  business: "verify_label_business",
};

export default function PublicBadgesTab({
  profile: u,
  isSelf,
}: {
  profile: PublicUser;
  isSelf: boolean;
}) {
  const nav = useNavigate();
  const { t, tf } = useI18n();
  const reviewsGiven = u.reviewsGiven ?? [];

  if (!isSelf && u.showBadgesPublicly === false) {
    return (
      <div id="pub-panel-badges" role="tabpanel" aria-labelledby="pub-tab-badges" className="pf-tab-panel page-pad">
        <EmptyState emoji="🔒" title={t("badges_private_title")} text={t("badges_private_desc")} />
      </div>
    );
  }

  return (
    <div id="pub-panel-badges" role="tabpanel" aria-labelledby="pub-tab-badges" className="pf-tab-panel">
      <div className="page-pad col gap-12" style={{ paddingTop: 12 }}>
        {/* Trust Summary Card matching ProfileBadgesTab */}
        <div className="card col gap-10" style={{ padding: 14 }}>
          <div className="row between center-v">
            <span className="semi small row gap-6 center-v">
              <Shield size={15} color="var(--green-600)" />
              {t("prof_ig_trust_summary")}
            </span>
            {(isSelf || u.showRatingPublicly !== false) && (
              u.ratingCount > 0 ? (
                <span className="row gap-4 center-v semi small tabular-nums">
                  <Star size={14} weight="fill" color="var(--amber-500)" />
                  <span>{u.ratingAvg.toFixed(1)} ({u.ratingCount})</span>
                </span>
              ) : (
                <span className="badge badge-purple">{t("prof_ig_new_member")}</span>
              )
            )}
          </div>

          {u.verifications.length > 0 && (
            <div className="row wrap gap-8">
              {u.verifications.map((v) => (
                <span key={v} className="badge badge-green row gap-4 center-v" style={{ padding: "5px 12px" }}>
                  <BadgeCheck size={12} />
                  {tf("label_verified", { label: t(verifyLabelKeys[v]) })}
                </span>
              ))}
            </div>
          )}
        </div>

        {u.badges.length === 0 && u.verifications.length === 0 ? (
          <EmptyState compact emoji="🏆" title={t("no_badges_earned")} text={t("no_badges_earned_desc")} />
        ) : u.badges.length > 0 ? (
          <div className="col gap-8">
            <div className="profile-eyebrow">{t("earned_community_badges")}</div>
            <div className="pf-badges-grid">
              {u.badges.map((badge) => (
                <div
                  key={badge}
                  className="card col"
                  style={{ padding: 14, gap: 6, alignItems: "center", textAlign: "center" }}
                >
                  <div
                    style={{
                      width: 46,
                      height: 46,
                      borderRadius: "50%",
                      display: "grid",
                      placeItems: "center",
                      background: "var(--brand-50)",
                    }}
                  >
                    <Award size={22} color="var(--brand-600)" />
                  </div>
                  <div className="semi small">{badge}</div>
                  <span className="badge badge-green">{t("verified_badge")}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {reviewsGiven.length > 0 && (
          <div className="col gap-8">
            <div className="profile-eyebrow">{t("pub_ig_recent_reviews")}</div>
            {reviewsGiven.slice(0, 5).map((r) => (
              <div key={r.id} className="card col" style={{ padding: 12, gap: 4 }}>
                <div className="row between center-v">
                  <span className="semi small ellipsis">{r.target}</span>
                  <span className="row gap-4 center-v tiny bold tabular-nums">
                    <Star size={11} weight="fill" color="var(--amber-500)" />
                    {r.rating}
                  </span>
                </div>
                {r.comment && <p className="tiny muted" style={{ margin: 0, lineHeight: 1.4 }}>{r.comment}</p>}
                <span className="tiny muted">{r.date}</span>
              </div>
            ))}
          </div>
        )}

        {isSelf && (
          <button
            type="button"
            className="btn btn-outline btn-sm btn-block row center gap-6"
            onClick={() => nav("/achievements")}
          >
            <span>{t("prof_ig_view_all_badges")}</span>
            <ChevronRight size={14} />
          </button>
        )}
      </div>
    </div>
  );
}
