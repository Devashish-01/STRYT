import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AppBar, EmptyState } from "@/components/common";
import { ListSkeleton, ErrorView } from "@/components/states";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Calendar } from "@/components/Icons";
import VisitPlanCard from "@/components/appointments/VisitPlanCard";
import RegularVisitSheet from "@/components/appointments/RegularVisitSheet";
import { useQueryWithRealtime } from "@/hooks/useApi";
import { useApp } from "@/store";
import { useI18n } from "@/lib/i18n";
import {
  visitPlanService,
  visitPlanErrorText,
  type VisitPlan,
  type VisitPlanAction,
} from "@/services/engagement/visitPlanService";

/** The customer's regular visits (ISSUE-050): pause, resume, change or end a plan. Single visits live in /appointments. */
export default function MyVisitPlans() {
  const nav = useNavigate();
  const { user, showToast } = useApp();
  const { t } = useI18n();
  const { data, loading, error, refetch } = useQueryWithRealtime<VisitPlan[]>(
    () => visitPlanService.listForCustomer(),
    "visit_plans",
    [user.id],
    user.id ? `customer_user_id=eq.${user.id}` : undefined,
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ plan: VisitPlan; action: VisitPlanAction } | null>(null);
  const [changing, setChanging] = useState<VisitPlan | null>(null);
  const [showPast, setShowPast] = useState(false);

  const { open, past } = useMemo(() => {
    const all = data ?? [];
    return {
      open: all.filter((p) => p.status === "PENDING" || p.status === "ACTIVE" || p.status === "PAUSED"),
      past: all.filter((p) => p.status === "DECLINED" || p.status === "CANCELLED" || p.status === "ENDED"),
    };
  }, [data]);

  async function setStatus(plan: VisitPlan, action: VisitPlanAction) {
    setBusyId(plan.id);
    try {
      const result = await visitPlanService.setStatus(plan.id, action);
      showToast(t(result.status === "PAUSED" && result.pausedBy === "SYSTEM"
        ? "rv_system_paused" : "rv_updated_toast"));
      refetch();
    } catch (e) {
      showToast(visitPlanErrorText(e));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="screen">
      <AppBar
        title={t("rv_title")}
        subtitle={t("rv_customer_subtitle")}
        right={
          <button type="button" className="icon-btn" onClick={() => nav("/appointments")} aria-label={t("rv_view_visits")} title={t("rv_view_visits")}>
            <Calendar size={20} />
          </button>
        }
      />
      <div className="screen-scroll page-pad col gap-10" style={{ paddingTop: 12, paddingBottom: 32 }}>
        {loading && <ListSkeleton count={2} />}
        {error && <ErrorView error={error} onRetry={refetch} />}
        {!loading && !error && open.length + past.length === 0 && (
          <EmptyState
            emoji="🔁"
            title={t("rv_empty_customer_title")}
            text={t("rv_empty_customer_text")}
            action={<button type="button" className="btn btn-green" onClick={() => nav("/explore")}>{t("rv_find_seller")}</button>}
          />
        )}

        {open.map((plan) => (
          <VisitPlanCard key={plan.id} plan={plan} viewer="CUSTOMER">
            {plan.status === "ACTIVE" && (
              <button type="button" className="btn btn-ghost btn-sm" disabled={busyId === plan.id} onClick={() => setConfirm({ plan, action: "PAUSE" })}>
                {t("rv_pause")}
              </button>
            )}
            {plan.status === "PAUSED" && plan.pausedBy === "CUSTOMER" && (
              <button type="button" className="btn btn-green btn-sm" disabled={busyId === plan.id} onClick={() => void setStatus(plan, "RESUME")}>
                {t("rv_resume")}
              </button>
            )}
            {plan.status === "PAUSED" && plan.pausedBy !== "CUSTOMER" && <span className="tiny muted">{t("rv_paused_by_seller")}</span>}
            <button type="button" className="btn btn-ghost btn-sm" disabled={busyId === plan.id} onClick={() => setChanging(plan)}>
              {t("rv_change")}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" style={{ color: "var(--red-600)" }} disabled={busyId === plan.id} onClick={() => setConfirm({ plan, action: "CANCEL" })}>
              {t("rv_cancel_plan")}
            </button>
          </VisitPlanCard>
        ))}

        {past.length > 0 && (
          <>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowPast((v) => !v)}>
              {t("rv_past")} ({past.length})
            </button>
            {showPast && past.map((plan) => <VisitPlanCard key={plan.id} plan={plan} viewer="CUSTOMER" />)}
          </>
        )}
      </div>

      <ConfirmDialog
        isOpen={confirm !== null}
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          if (!confirm) return;
          const { plan, action } = confirm;
          setConfirm(null);
          await setStatus(plan, action);
        }}
        title={confirm?.action === "PAUSE" ? t("rv_confirm_pause") : t("rv_confirm_end")}
        confirmLabel={confirm?.action === "PAUSE" ? t("rv_pause") : t("rv_cancel_plan")}
        cancelLabel={t("rv_keep")}
        destructive={confirm?.action === "CANCEL"}
      />

      {changing && (
        <RegularVisitSheet
          targetType={changing.targetType}
          targetId={changing.targetId}
          targetName={changing.targetName}
          plan={changing}
          onDone={() => { setChanging(null); refetch(); }}
          onClose={() => setChanging(null)}
        />
      )}
    </div>
  );
}
