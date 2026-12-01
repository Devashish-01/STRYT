import { useNavigate } from "react-router-dom";
import { Plus } from "@/components/Icons";
import { EmptyState } from "@/components/common";
import { REQUEST_STATUS_BADGE } from "@/lib/statusBadges";
import { useI18n } from "@/lib/i18n";
import type { PublicUser, RequestStatus } from "@/types";

export default function PublicAsksTab({
  profile: u,
  isSelf,
}: {
  profile: PublicUser;
  isSelf: boolean;
}) {
  const nav = useNavigate();
  const { t, tf } = useI18n();
  const requests = u.requests ?? [];
  const proposalsGiven = u.proposalsGiven ?? [];

  if (!isSelf && u.showAsksPublicly === false) {
    return (
      <div id="pub-panel-asks" role="tabpanel" aria-labelledby="pub-tab-asks" className="pf-tab-panel page-pad">
        <EmptyState emoji="🔒" title={t("requests_private_title")} text={t("requests_private_desc")} />
      </div>
    );
  }

  return (
    <div id="pub-panel-asks" role="tabpanel" aria-labelledby="pub-tab-asks" className="pf-tab-panel">
      <div className="page-pad col gap-10" style={{ paddingTop: 12 }}>
        {isSelf && requests.length > 0 && (
          <div className="row between center-v">
            <span className="tiny semi muted">
              {requests.length} {t("tab_asks_profile")}
            </span>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => nav(`/ask?returnTo=${encodeURIComponent(`/u/${u.id}?tab=asks`)}`)}
            >
              <Plus size={14} /> {t("ask")}
            </button>
          </div>
        )}

        {requests.length === 0 ? (
          <EmptyState
            compact
            emoji="📬"
            title={t("no_requests_posted")}
            text={t("no_requests_posted_desc")}
            action={
              isSelf ? (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => nav(`/ask?returnTo=${encodeURIComponent(`/u/${u.id}?tab=asks`)}`)}
                >
                  <Plus size={14} /> {t("create_request_title")}
                </button>
              ) : undefined
            }
          />
        ) : (
          requests.map((r) => (
            <button
              key={r.id}
              type="button"
              className="card col"
              style={{ padding: 14, borderRadius: 16, textAlign: "left", gap: 6 }}
              onClick={() => nav(`/request/${r.id}`)}
            >
              <div className="row between center-v" style={{ width: "100%", gap: 8 }}>
                <span className="semi small" style={{ color: "var(--brand-700)" }}>
                  {r.categoryName || t("help_needed_fallback")}
                </span>
                <span
                  className={`badge ${r.status === "OPEN" ? "badge-green" : REQUEST_STATUS_BADGE[r.status as RequestStatus]?.cls ?? "badge-gray"}`}
                  style={{ fontSize: 11 }}
                >
                  {r.status === "OPEN" ? t("open_word") : REQUEST_STATUS_BADGE[r.status as RequestStatus]?.label ?? r.status}
                </span>
              </div>
              <p className="small clamp-2" style={{ lineHeight: 1.45, color: "var(--ink-800)", margin: 0 }}>
                {r.description}
              </p>
              <div className="row between center-v" style={{ width: "100%", marginTop: 4, fontSize: 12 }}>
                <span className="bold" style={{ color: "var(--green-600)" }}>
                  {r.budget ? tf("budget_amount_label", { amount: r.budget }) : t("open_budget")}
                </span>
                <span className="tiny muted">{r.date}</span>
              </div>
            </button>
          ))
        )}

        {proposalsGiven.length > 0 && (
          <div className="col gap-8" style={{ marginTop: 8 }}>
            <div className="profile-eyebrow">{t("pub_ig_helped_offers")}</div>
            {proposalsGiven.slice(0, 5).map((p) => (
              <button
                key={p.id}
                type="button"
                className="card row between center-v gap-10"
                style={{ padding: 12, borderRadius: 14, textAlign: "left" }}
                onClick={() => { if (p.requestId) nav(`/request/${p.requestId}`); }}
              >
                <div className="col grow" style={{ minWidth: 0, gap: 2 }}>
                  <span className="semi small ellipsis">{p.requestTitle}</span>
                  {p.note && <span className="tiny muted ellipsis">{p.note}</span>}
                </div>
                <span className="badge badge-purple tabular-nums" style={{ flexShrink: 0 }}>
                  ₹{p.price}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
