import type { ReactNode } from "react";
import { Repeat, Clock } from "@/components/Icons";
import { useI18n } from "@/lib/i18n";
import { inr } from "@/lib/format";
import { visitTimeLabel, type VisitPlan, type VisitPlanStatus } from "@/services/engagement/visitPlanService";
import { shortDate, useWeekdaysLabel } from "./visitPlanFormat";

const TONE: Record<VisitPlanStatus, { bg: string; fg: string }> = {
  PENDING: { bg: "var(--amber-50)", fg: "var(--amber-700)" },
  ACTIVE: { bg: "var(--green-50)", fg: "var(--green-700)" },
  PAUSED: { bg: "var(--ink-50)", fg: "var(--ink-600)" },
  DECLINED: { bg: "var(--ink-50)", fg: "var(--ink-500)" },
  CANCELLED: { bg: "var(--ink-50)", fg: "var(--ink-500)" },
  ENDED: { bg: "var(--ink-50)", fg: "var(--ink-500)" },
};

type Props = {
  plan: VisitPlan;
  /** Whose name and photo to show: the seller sees the customer, the customer sees the seller. */
  viewer: "SELLER" | "CUSTOMER";
  children?: ReactNode;
};

export default function VisitPlanCard({ plan, viewer, children }: Props) {
  const { t, tf } = useI18n();
  const daysLabel = useWeekdaysLabel();
  const name = viewer === "SELLER" ? plan.customerName : plan.targetName;
  const avatar = viewer === "SELLER" ? plan.customerAvatar : plan.targetAvatar;
  const tone = TONE[plan.status] ?? TONE.ENDED;

  return (
    <div className="card col gap-8" style={{ padding: 14 }} data-testid="visit-plan-card">
      <div className="row gap-10 center-v">
        {avatar ? (
          <img src={avatar} alt="" width={40} height={40} style={{ borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} />
        ) : (
          <span className="row center" style={{ width: 40, height: 40, borderRadius: "50%", background: "var(--brand-50)", flexShrink: 0 }}>
            <Repeat size={18} color="var(--brand-700)" />
          </span>
        )}
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="semi" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</div>
          {plan.serviceName && <div className="tiny muted">{plan.serviceName}</div>}
        </div>
        <span className="tiny semi" style={{ padding: "3px 8px", borderRadius: 999, background: tone.bg, color: tone.fg, flexShrink: 0 }}>
          {t(`rv_status_${plan.status}`)}
        </span>
      </div>

      <div className="row gap-6 center-v small">
        <Clock size={14} />
        <span className="semi">{daysLabel(plan.weekdays)}</span>
        <span className="muted">·</span>
        <span className="semi tabular-nums">{visitTimeLabel(plan.visitTime)}</span>
      </div>
      <div className="tiny muted">
        {tf("rv_from", { date: shortDate(plan.startDate) })}
        {plan.endDate ? ` · ${tf("rv_until", { date: shortDate(plan.endDate) })}` : ""}
        {plan.pricePerVisit != null ? ` · ${tf("rv_per_visit", { price: inr(plan.pricePerVisit) })}` : ""}
      </div>
      {plan.notes && <div className="small" style={{ whiteSpace: "pre-wrap" }}>{plan.notes}</div>}
      {plan.responseNote && (plan.status === "DECLINED" || plan.status === "CANCELLED") && (
        <div className="tiny muted" style={{ fontStyle: "italic" }}>{plan.responseNote}</div>
      )}
      {plan.status === "PAUSED" && plan.pausedBy === "SYSTEM" && <div className="tiny muted">{t("rv_paused_by_system")}</div>}
      {children && <div className="row gap-8" style={{ flexWrap: "wrap", marginTop: 4 }}>{children}</div>}
    </div>
  );
}
