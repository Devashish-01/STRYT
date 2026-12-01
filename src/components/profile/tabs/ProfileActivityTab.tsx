import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Calendar, Clock, FileText, Handshake, Plus, Store } from "@/components/Icons";
import { EmptyState } from "@/components/common";
import { RequestCard } from "@/components/cards";
import { CompactOrderCard } from "@/components/appointments/CompactOrderCard";
import { ListSkeleton } from "@/components/states";
import { formatOrderDateTime } from "@/lib/format";
import { isOrderActivity, myDealsOrderUrl } from "@/lib/orderLists";
import { useI18n } from "@/lib/i18n";
import type { Agreement, AppointmentRecord, MyQueueEntry, RequestPost } from "@/types";

type ActivityFilter = "all" | "asks" | "deals" | "bookings" | "queues";

export default function ProfileActivityTab({
  currentUserId,
  requests,
  appointments,
  agreements,
  queues,
  loading,
}: {
  currentUserId: string;
  requests: RequestPost[];
  appointments: AppointmentRecord[];
  agreements: Agreement[];
  queues: MyQueueEntry[];
  loading: boolean;
}) {
  const nav = useNavigate();
  const { t, lang } = useI18n();
  const [filter, setFilter] = useState<ActivityFilter>("all");

  const orders = appointments.filter(isOrderActivity);
  const bookings = appointments.filter((a) => !isOrderActivity(a));
  const totalCount = requests.length + appointments.length + agreements.length + queues.length;

  const filters: { key: ActivityFilter; label: string }[] = [
    { key: "all", label: t("prof_ig_act_all") },
    { key: "asks", label: `${t("prof_ig_act_asks")} (${requests.length})` },
    { key: "deals", label: `${t("prof_ig_act_deals")} (${orders.length + agreements.length})` },
    { key: "bookings", label: `${t("prof_ig_act_bookings")} (${bookings.length})` },
    { key: "queues", label: `${t("prof_ig_act_queues")} (${queues.length})` },
  ];

  const showAsks = filter === "all" || filter === "asks";
  const showDeals = filter === "all" || filter === "deals";
  const showBookings = filter === "all" || filter === "bookings";
  const showQueues = filter === "all" || filter === "queues";

  const visibleCount =
    (showAsks ? requests.length : 0) +
    (showDeals ? orders.length + agreements.length : 0) +
    (showBookings ? bookings.length : 0) +
    (showQueues ? queues.length : 0);

  return (
    <div id="pf-panel-activity" role="tabpanel" aria-labelledby="pf-tab-activity" className="pf-tab-panel">
      <div className="pf-act-subbar">
        <div className="pf-act-filters">
          {filters.map((f) => (
            <button
              key={f.key}
              type="button"
              className={`chip ${filter === f.key ? "active" : ""}`}
              style={{ fontSize: 12, padding: "5px 11px", minHeight: 30, whiteSpace: "nowrap", flexShrink: 0 }}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="pf-act-actions">
          <button
            type="button"
            className="btn btn-primary btn-sm pf-act-action-btn row center gap-6"
            onClick={() => nav("/explore?tab=business")}
          >
            <Store size={14} /> {t("prof_ig_act_order")}
          </button>
          <button
            type="button"
            className="btn btn-sm pf-ig-action-btn pf-act-action-btn row center gap-6"
            onClick={() => nav("/ask?returnTo=/profile?tab=activity")}
          >
            <Plus size={14} /> {t("ask")}
          </button>
          <button
            type="button"
            className="btn btn-sm pf-ig-action-btn pf-act-action-btn row center gap-6"
            onClick={() => nav("/explore?tab=provider")}
          >
            <Calendar size={14} /> {t("prof_ig_act_book")}
          </button>
        </div>
      </div>

      <div className="col gap-10 page-pad" style={{ paddingTop: 10 }}>
        {loading && totalCount === 0 ? (
          <ListSkeleton count={3} />
        ) : visibleCount === 0 ? (
          <EmptyState
            compact
            emoji="📋"
            title={t("prof_ig_act_empty_title")}
            text={t("prof_ig_act_empty_text")}
            action={
              <div className="row wrap gap-8" style={{ justifyContent: "center" }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => nav("/explore?tab=business")}
                >
                  <Store size={14} /> {t("prof_ig_create_order")}
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => nav("/ask?returnTo=/profile?tab=activity")}
                >
                  <FileText size={14} /> {t("create_request_title")}
                </button>
              </div>
            }
          />
        ) : (
          <>
            {showQueues && queues.map((q) => (
              <button
                key={`q:${q.tokenId}`}
                type="button"
                className="card row between center-v"
                style={{ padding: 12, textAlign: "left" }}
                onClick={() => nav("/queues")}
              >
                <div className="row gap-10 center-v" style={{ minWidth: 0 }}>
                  <span className="pf-chip-icon" style={{ background: "var(--amber-100)", color: "var(--amber-700)", width: 36, height: 36 }}>
                    <Clock size={17} />
                  </span>
                  <div className="col" style={{ minWidth: 0 }}>
                    <span className="semi small ellipsis">{q.businessName}</span>
                    <span className="tiny muted">#{q.position} · {q.partySize}</span>
                  </div>
                </div>
                <span className={`badge ${q.status === "CALLED" ? "badge-green" : "badge-amber"}`}>
                  {q.status}
                </span>
              </button>
            ))}

            {showDeals && orders.map((order) => (
              <CompactOrderCard
                key={`ord:${order.id}`}
                apt={order}
                onRebook={(a) => nav(a.targetType === "PROVIDER" ? `/provider/${a.targetId}` : `/business/${a.targetId}`)}
                onViewInDeals={(a) => nav(myDealsOrderUrl(a))}
              />
            ))}

            {showDeals && agreements.map((ag) => (
              <button
                key={`ag:${ag.id}`}
                type="button"
                className="card row between center-v"
                style={{ padding: 12, textAlign: "left" }}
                onClick={() => nav(`/agreement/${ag.id}`)}
              >
                <div className="row gap-10 center-v" style={{ minWidth: 0 }}>
                  <span className="pf-chip-icon" style={{ background: "var(--green-100)", color: "var(--green-600)", width: 36, height: 36 }}>
                    <Handshake size={17} />
                  </span>
                  <div className="col" style={{ minWidth: 0 }}>
                    <span className="semi small ellipsis">{ag.requestTitle}</span>
                    <span className="tiny muted">
                      {ag.responderUserId === currentUserId ? ag.requesterName : ag.responderName}
                    </span>
                  </div>
                </div>
                <span className="badge badge-green">{ag.status}</span>
              </button>
            ))}

            {showBookings && bookings.map((apt) => (
              <button
                key={`apt:${apt.id}`}
                type="button"
                className="card row between center-v"
                style={{ padding: 12, textAlign: "left" }}
                onClick={() => nav("/appointments")}
              >
                <div className="row gap-10 center-v" style={{ minWidth: 0 }}>
                  <span className="pf-chip-icon" style={{ background: "var(--brand-50)", color: "var(--brand-600)", width: 36, height: 36 }}>
                    <Calendar size={17} />
                  </span>
                  <div className="col" style={{ minWidth: 0 }}>
                    <span className="semi small ellipsis">{apt.targetName || apt.packageName}</span>
                    <span className="tiny muted">
                      {formatOrderDateTime(apt.scheduledForISO || apt.createdAtISO, lang, t, {
                        dateLabel: apt.dateLabel,
                        timeLabel: apt.timeLabel,
                      })}
                    </span>
                  </div>
                </div>
                <span className="badge badge-purple">{apt.status}</span>
              </button>
            ))}

            {showAsks && requests.map((req) => (
              <RequestCard key={`req:${req.id}`} r={req} />
            ))}
          </>
        )}
      </div>
    </div>
  );
}
