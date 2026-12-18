import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AppBar, EmptyState } from "@/components/common";
import { ListSkeleton, ErrorView } from "@/components/states";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Repeat, Calendar } from "@/components/Icons";
import VisitPlanCard from "@/components/appointments/VisitPlanCard";
import ProviderManageNav from "@/screens/provider/manage/ProviderManageNav";
import ManageNav from "@/screens/business/manage/ManageNav";
import { useQuery, useQueryWithRealtime } from "@/hooks/useApi";
import { useApp } from "@/store";
import { useI18n } from "@/lib/i18n";
import {
  visitPlanService,
  visitPlanErrorText,
  type VisitPlan,
  type VisitPlanAction,
} from "@/services/engagement/visitPlanService";

type Kind = "provider" | "business";
type Pending = { plan: VisitPlan; action: "DECLINE" | VisitPlanAction };

/** The seller's regular-visit page: turn the offer on, answer requests, pause or end plans (ISSUE-050). */
export default function SellerVisitPlans({ kind }: { kind: Kind }) {
  const { id = "" } = useParams();
  const nav = useNavigate();
  const { showToast } = useApp();
  const { t } = useI18n();
  const targetType = kind === "provider" ? "PROVIDER" : "BUSINESS";
  const base = `/${kind}/${id}/manage`;

  const settingsQ = useQuery(() => visitPlanService.getSettings(targetType, id), [targetType, id], `visit-settings:${targetType}:${id}`);
  const plansQ = useQueryWithRealtime<VisitPlan[]>(
    () => visitPlanService.listForTarget(targetType, id),
    "visit_plans",
    [targetType, id],
    id ? `target_id=eq.${id}` : undefined,
  );

  const [enabled, setEnabled] = useState(false);
  const [note, setNote] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Pending | null>(null);
  const [showPast, setShowPast] = useState(false);

  useEffect(() => {
    if (!settingsQ.data) return;
    setEnabled(settingsQ.data.enabled);
    setNote(settingsQ.data.note ?? "");
  }, [settingsQ.data]);

  const { requests, current, past } = useMemo(() => {
    const all = plansQ.data ?? [];
    return {
      requests: all.filter((p) => p.status === "PENDING"),
      current: all.filter((p) => p.status === "ACTIVE" || p.status === "PAUSED"),
      past: all.filter((p) => p.status === "DECLINED" || p.status === "CANCELLED" || p.status === "ENDED"),
    };
  }, [plansQ.data]);

  async function saveSettings(nextEnabled: boolean) {
    setSavingSettings(true);
    try {
      const saved = await visitPlanService.saveSettings(targetType, id, nextEnabled, note);
      setEnabled(saved.enabled);
      settingsQ.refetch();
      showToast(t("rv_saved"));
    } catch (e) {
      showToast(visitPlanErrorText(e));
    } finally {
      setSavingSettings(false);
    }
  }

  async function run(plan: VisitPlan, work: () => Promise<VisitPlan>, done: string) {
    setBusyId(plan.id);
    try {
      const result = await work();
      showToast(result.status === "PAUSED" && result.pausedBy === "SYSTEM"
        ? t("rv_system_paused") : done);
      plansQ.refetch();
    } catch (e) {
      showToast(visitPlanErrorText(e));
    } finally {
      setBusyId(null);
    }
  }

  function accept(plan: VisitPlan) {
    const raw = (prices[plan.id] ?? (plan.pricePerVisit != null ? String(plan.pricePerVisit) : "")).trim();
    const price = raw === "" ? undefined : Number(raw);
    if (price !== undefined && (!Number.isFinite(price) || price < 0)) {
      showToast(t("rv_price_invalid"));
      return;
    }
    void run(plan, () => visitPlanService.respond(plan.id, true, price), t("rv_accepted_toast"));
  }

  async function confirmAction() {
    if (!confirm) return;
    const { plan, action } = confirm;
    setConfirm(null);
    if (action === "DECLINE") {
      await run(plan, () => visitPlanService.respond(plan.id, false), t("rv_declined_toast"));
    } else {
      await run(plan, () => visitPlanService.setStatus(plan.id, action), t("rv_updated_toast"));
    }
  }

  const loading = settingsQ.loading || plansQ.loading;

  return (
    <div className="screen with-nav">
      <AppBar
        title={t("rv_title")}
        right={
          <button type="button" className="icon-btn" onClick={() => nav(kind === "provider" ? `${base}/jobs` : `${base}/appointments`)} aria-label={t("rv_view_visits")} title={t("rv_view_visits")}>
            <Calendar size={20} />
          </button>
        }
      />
      <div className="screen-scroll page-pad col gap-14" style={{ paddingTop: 12, paddingBottom: 96 }}>
        {/* Offer switch */}
        <div className="card col gap-10" style={{ padding: 16 }}>
          <div className="row gap-12 center-v">
            <Repeat size={22} color="var(--brand-700)" />
            <div className="grow">
              <div className="semi">{t("rv_offer_title")}</div>
              <div className="tiny muted" style={{ lineHeight: 1.45 }}>{t("rv_offer_hint")}</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={enabled}
              aria-label={t("rv_offer_title")}
              disabled={savingSettings || settingsQ.loading}
              onClick={() => void saveSettings(!enabled)}
              style={{ width: 48, height: 28, borderRadius: 999, border: "none", padding: 0, position: "relative", flexShrink: 0, cursor: "pointer", background: enabled ? "var(--green-500)" : "var(--ink-200)" }}
            >
              <span style={{ position: "absolute", top: 3, left: enabled ? 23 : 3, width: 22, height: 22, borderRadius: "50%", background: "var(--white)", transition: "left 0.2s" }} />
            </button>
          </div>
          {enabled && (
            <div className="row gap-8 center-v">
              <label className="field small grow">
                {t("rv_note_label")}
                <input className="input" maxLength={300} placeholder={t("rv_note_placeholder")} value={note} onChange={(e) => setNote(e.target.value)} />
              </label>
              <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: "flex-end" }} disabled={savingSettings} onClick={() => void saveSettings(true)}>
                {t("rv_save")}
              </button>
            </div>
          )}
        </div>

        {loading && <ListSkeleton count={2} />}
        {plansQ.error && <ErrorView error={plansQ.error} onRetry={plansQ.refetch} />}

        {!loading && !plansQ.error && requests.length + current.length + past.length === 0 && (
          <EmptyState emoji="🔁" title={t("rv_empty_seller_title")} text={t("rv_empty_seller_text")} compact />
        )}

        {requests.length > 0 && (
          <section className="col gap-8" aria-label={t("rv_requests")}>
            <h2 className="semi small muted">{t("rv_requests")} ({requests.length})</h2>
            {requests.map((plan) => (
              <VisitPlanCard key={plan.id} plan={plan} viewer="SELLER">
                <label className="field small" style={{ width: 130 }}>
                  {t("rv_price_per_visit")}
                  <input
                    className="input"
                    inputMode="decimal"
                    value={prices[plan.id] ?? (plan.pricePerVisit != null ? String(plan.pricePerVisit) : "")}
                    onChange={(e) => setPrices((cur) => ({ ...cur, [plan.id]: e.target.value.replace(/[^\d.]/g, "") }))}
                  />
                </label>
                <button type="button" className="btn btn-green btn-sm" style={{ alignSelf: "flex-end" }} disabled={busyId === plan.id} onClick={() => accept(plan)}>
                  {t("rv_accept")}
                </button>
                <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: "flex-end" }} disabled={busyId === plan.id} onClick={() => setConfirm({ plan, action: "DECLINE" })}>
                  {t("rv_decline")}
                </button>
              </VisitPlanCard>
            ))}
          </section>
        )}

        {current.length > 0 && (
          <section className="col gap-8" aria-label={t("rv_active")}>
            <h2 className="semi small muted">{t("rv_active")} ({current.length})</h2>
            {current.map((plan) => (
              <VisitPlanCard key={plan.id} plan={plan} viewer="SELLER">
                {plan.status === "ACTIVE" && (
                  <button type="button" className="btn btn-ghost btn-sm" disabled={busyId === plan.id} onClick={() => setConfirm({ plan, action: "PAUSE" })}>
                    {t("rv_pause")}
                  </button>
                )}
                {plan.status === "PAUSED" && plan.pausedBy !== "CUSTOMER" && (
                  <button type="button" className="btn btn-green btn-sm" disabled={busyId === plan.id} onClick={() => void run(plan, () => visitPlanService.setStatus(plan.id, "RESUME"), t("rv_updated_toast"))}>
                    {t("rv_resume")}
                  </button>
                )}
                {plan.status === "PAUSED" && plan.pausedBy === "CUSTOMER" && <span className="tiny muted">{t("rv_paused_by_customer")}</span>}
                <button type="button" className="btn btn-ghost btn-sm" style={{ color: "var(--red-600)" }} disabled={busyId === plan.id} onClick={() => setConfirm({ plan, action: "CANCEL" })}>
                  {t("rv_cancel_plan")}
                </button>
              </VisitPlanCard>
            ))}
          </section>
        )}

        {past.length > 0 && (
          <section className="col gap-8" aria-label={t("rv_past")}>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowPast((v) => !v)}>
              {t("rv_past")} ({past.length})
            </button>
            {showPast && past.map((plan) => <VisitPlanCard key={plan.id} plan={plan} viewer="SELLER" />)}
          </section>
        )}
      </div>

      <ConfirmDialog
        isOpen={confirm !== null}
        onClose={() => setConfirm(null)}
        onConfirm={confirmAction}
        title={confirm?.action === "DECLINE" ? t("rv_confirm_decline") : confirm?.action === "PAUSE" ? t("rv_confirm_pause") : t("rv_confirm_end")}
        confirmLabel={confirm?.action === "DECLINE" ? t("rv_decline") : confirm?.action === "PAUSE" ? t("rv_pause") : t("rv_cancel_plan")}
        cancelLabel={t("rv_keep")}
        destructive={confirm?.action !== "PAUSE"}
      />

      {kind === "provider" ? <ProviderManageNav pid={id} /> : <ManageNav bizId={id} />}
    </div>
  );
}
